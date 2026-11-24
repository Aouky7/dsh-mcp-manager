// Opt-in release gate. A packed install in an empty npm project is loaded by
// a real DSH profile with exactly one contributed package and no dsh-go bridge.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { startWorkbenchFixture } from './helpers/workbench-fixture.mjs'

const engine = process.env.TEST_DSH_BIN
if (!engine) throw Error('Set TEST_DSH_BIN to the installed DSH lib/bin.js.')
const source = fileURLToPath(new URL('../', import.meta.url))
const temporary = await mkdtemp(join(tmpdir(), 'mcp-workbench-pack-'))
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const run = promisify(execFile)
let fixture
try {
  let packageRoot = source
  if (!process.argv.includes('--source')) {
    const env = { ...process.env, npm_config_fund: 'false', npm_config_audit: 'false' }
    const { stdout } = await run(npm, ['pack', '--json', '--ignore-scripts', '--pack-destination', temporary], {
      cwd: source, env, timeout: 20_000,
    })
    const [pack] = JSON.parse(stdout)
    assert.equal(pack.name, 'local-mcp-manager')
    const files = new Set(pack.files.map(row => row.path))
    for (const path of ['lib/index.js', 'lib/workbench-host.js', 'src/workbench/contract.js', 'dist/workbench.js',
      'assets/mcp-manager.svg', 'locale/zh.json', 'locale/en.json', 'cordis.patch.yml', 'package.json']) assert.ok(files.has(path), path)
    assert.ok(![...files].some(path => /^(web\/|node_modules\/|test\/)|servers\.json|\.env$/.test(path)), 'only the original plugin and its runtime assets should be packed')
    await writeFile(join(temporary, 'package.json'), '{"name":"workbench-install-fixture","version":"0.0.0","private":true}\n')
    await run(npm, ['install', join(temporary, pack.filename), '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund',
      '--fetch-retries=1', '--fetch-timeout=15000'], { cwd: temporary, env, timeout: 65_000 })
    packageRoot = join(temporary, 'node_modules', 'local-mcp-manager')
    const installed = JSON.parse(await readFile(join(temporary, 'package.json'), 'utf8'))
    assert.deepEqual(Object.keys(installed.dependencies), ['local-mcp-manager'])
    console.log(`Clean production npm install: PASS (${pack.name}@${pack.version}, ${files.size} files)`)
  }
  fixture = await startWorkbenchFixture({ engine, packageRoot, seed: true })
  const html = await fixture.browserDocument()
  assert.ok(html.includes('__DSH_BOOT__'))
  assert.ok(!html.includes('@local/mcp-manager-web'), 'the legacy Web package must not be a boot dependency')
  const artifactUrl = /\/?plugins\/\?\?local-mcp-manager\/client\.js(?:&|&amp;)rev=[A-Za-z0-9_.-]+/.exec(html)?.[0]
  assert.ok(artifactUrl, 'actual host boot graph advertises the root package Web asset')
  const asset = await fixture.get(artifactUrl.replace('&amp;', '&'))
  assert.equal(asset.status, 200)
  assert.ok((await asset.text()).includes('return createClientPlugin'))
  const live = await fixture.waitFor(view => view.active && view.servers.some(row => row.id === 'search-fixture' && row.status === 'connected')
    && view.servers.some(row => row.id === 'fault-fixture' && row.status === 'error'))
  assert.equal(live.servers.find(row => row.id === 'offline-fixture').status, 'disabled')
  assert.equal(live.servers.find(row => row.id === 'fault-fixture').error?.code, 'auth-rejected')
  for (const row of live.servers) for (const field of ['url', 'args', 'headers', 'env', 'tools']) assert.ok(!Object.hasOwn(row, field))
  const id = 'search-fixture'
  const detail = async section => {
    const result = await fixture.rpc('getServer', { id, section })
    assert.equal(result.ok, true, section)
    assert.equal(result.data.server.id, id)
    assert.equal(result.data.section, section)
    return result.data.detail
  }
  const connection = await detail('connection')
  assert.match(connection.target, /^127\.0\.0\.1:\d+$/)
  assert.equal(connection.resources, 1)
  assert.equal(connection.prompts, 1)
  const tools = await detail('tools')
  assert.deepEqual(tools.rows.map(row => [row.name, row.enabled, row.requireApproval, row.writable]), [['search_fixture', true, true, true]])
  const stamp = tools.rows[0].stamp
  assert.match(stamp, /^[a-f0-9-]{36}$/)
  const schema = (await fixture.rpc('getToolSchema', { id, name: 'search_fixture', stamp })).data
  assert.equal(schema.truncated, false)
  assert.equal((await fixture.rpc('getToolSchema', { id, name: 'search_fixture', stamp: 'old-test-registration' })).code, 'TOOL_CHANGED')
  assert.equal((await fixture.rpc('setToolPolicy', { id, revision: live.revision, name: 'search_fixture',
    enabled: true, requireApproval: false, stamp: 'old-test-registration' })).code, 'TOOL_CHANGED')
  assert.equal((await fixture.rpc('connect', { id, revision: live.revision + 1 })).code, 'REVISION_CONFLICT')
  assert.equal(JSON.parse(schema.schemaJson).properties.query.type, 'string')
  assert.deepEqual(await detail('activity'), { stats: { calls: 0, failures: 0, active: 0 }, history: [] })
  assert.match((await detail('config')).url, /^http:\/\/127\.0\.0\.1:\d+\/mcp$/)
  const dummy = 'fixture-only-credential-do-not-expose'
  const row = { id: 'save-fixture', name: 'New disabled fixture', transport: 'streamable-http', url: 'https://example.invalid/mcp',
    enabled: false, requireApproval: true, timeoutMs: 60000, headers: [{ name: 'Authorization', value: dummy }], env: [],
  }
  const { revision } = live
  assert.deepEqual(await fixture.rpc('saveServer', { revision, mode: 'create', server: row }), { ok: true, data: { revision: revision + 1 } })
  const changed = await fixture.rpc('getServer', { id: row.id, section: 'config' })
  assert.deepEqual(changed.data?.detail.headers, [{ name: 'Authorization', hasValue: true }])
  assert.ok(!JSON.stringify(changed).includes(dummy))
  const config = await readFile(join(fixture.dataDir, 'servers.json'), 'utf8')
  assert.ok(!config.includes(dummy))
  assert.match(JSON.parse(config).servers.find(item => item.id === row.id).headers[0].credentialRef, /^MCP_MANAGER_[A-F0-9]{32}$/)
  assert.equal((await fixture.rpc('removeServer', { id: row.id, revision })).code, 'REVISION_CONFLICT')
  assert.deepEqual(await fixture.rpc('removeServer', { id: row.id, revision: revision + 1 }), { ok: true, data: { revision: revision + 2 } })
  assert.ok(!(await fixture.rpc('overview')).data.servers.some(item => item.id === row.id))
  assert.doesNotMatch(fixture.diagnostics(), /failed to import|did not activate|Host RPC registration unavailable/i)
  console.log('Single-plugin DSH cold start, versioned Web artifact, authenticated sections, schema and config CAS: PASS')
} catch (error) {
  if (fixture) process.stderr.write(fixture.diagnostics())
  if (error.stdout || error.stderr) process.stderr.write(`${error.stdout ?? ''}\n${error.stderr ?? ''}`)
  throw error
} finally {
  try { await fixture?.close() } finally { await rm(temporary, { recursive: true, force: true }) }
}
