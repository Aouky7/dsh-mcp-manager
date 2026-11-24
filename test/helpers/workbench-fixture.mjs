// Starts an isolated instance of the real Harness Web host. Its MCP endpoints,
// settings, startup credential and storage are all disposable test fixtures.
// No fixture step uses the current profile, session authentication or servers.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { mkdtemp, mkdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

const packageName = 'local-mcp-manager'
const namespace = 'mcpManagerWorkbench'
const redact = text => text.replace(/([?&]token=)[^\s&]+/g, '$1<fixture credential omitted>')
const tool = { name: 'search_fixture', description: 'Search an isolated test index.', inputSchema: {
  type: 'object', properties: { query: { type: 'string' } }, required: ['query'], additionalProperties: false,
} }
const defaultPackage = fileURLToPath(new URL('../../', import.meta.url))

async function listenForTools() {
  let changedTool = false, resourceEdition = 1
  const server = createServer(async (req, res) => {
    if (req.url === '/denied') { res.writeHead(401); res.end(); return }
    if (req.method !== 'POST' || req.url !== '/mcp') { res.writeHead(405); res.end(); return }
    try {
      let body = ''
      for await (const chunk of req) {
        body += chunk
        if (body.length > 65_536) { res.writeHead(413); res.end(); return }
      }
      const message = JSON.parse(body)
      if (message.id === undefined) { res.writeHead(202); res.end(); return }
      if (message.method === 'resources/subscribe') {
        res.writeHead(200, { 'content-type': 'text/event-stream' })
        const frame = value => `data: ${JSON.stringify({jsonrpc: '2.0', ...value})}\n\n`
        res.write(frame({id: message.id, result: {}}))
        const timer = setTimeout(() => {
          resourceEdition++
          res.end(frame({method: 'notifications/resources/updated', params: {uri: message.params.uri}}))
        }, 180)
        res.on('close', () => clearTimeout(timer))
        return
      }
      const result = message.method === 'initialize' ? {
        protocolVersion: message.params.protocolVersion, capabilities: { tools: {}, resources: { subscribe: true }, prompts: {}, logging: {} },
        serverInfo: { name: 'Workbench test index', version: '1.0.0' },
      } : message.method === 'tools/list' ? { tools: [changedTool ? {...tool, description: 'Updated browser fixture definition.', annotations: {destructiveHint: true}} : tool] }
        : message.method === 'resources/list' ? { resources: [{ uri: 'test://index/readme', name: 'Test index notes', mimeType: 'text/plain' }] }
        : message.method === 'resources/templates/list' ? {resourceTemplates: [{name: 'Fixture index item', uriTemplate: 'test://index/items/{item}'}]}
        : message.method === 'prompts/list' ? { prompts: [{ name: 'describe_test_index', description: 'Describe the test index.',
            arguments: [{ name: 'topic', description: 'Topic to describe', required: true }] }] }
        : message.method === 'resources/read' ? { contents: [{ uri: message.params?.uri ?? 'test://index/readme',
            mimeType: 'text/plain', text: `Fixture resource body for the workbench gate. Edition ${resourceEdition}.` }] }
        : message.method === 'prompts/get' ? { description: 'Describe the test index.',
            messages: [{ role: 'user', content: { type: 'text', text: `Describe ${message.params?.arguments?.topic ?? 'the index'}.` } }] }
        : message.method === 'logging/setLevel' ? {}
        : message.method === 'tools/call' ? { content: [{ type: 'text', text: 'Fixture result' }], structuredContent: {result: 'Fixture structured result'} } : {}
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ jsonrpc: '2.0', id: message.id, result }))
    } catch {
      if (!res.headersSent) res.writeHead(400)
      res.end()
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  server.changeTool = () => { changedTool = true }
  return server
}

function readyUrl(child, capture) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(Error('Isolated DSH did not start within 30 seconds.')), 30_000)
    const finish = (error, value) => {
      clearTimeout(timer)
      child.off('error', errorFromChild)
      child.off('exit', exitedEarly)
      child.stdout.off('data', read)
      child.stderr.off('data', read)
      if (error) reject(error)
      else resolve(value)
    }
    const errorFromChild = error => finish(error)
    const exitedEarly = (code, signal) => finish(Error(`Isolated DSH exited (${code ?? signal}).`))
    const read = () => {
      const line = /dsh web: (http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/[^\s]*)\r?\n/.exec(capture())
      if (line) finish(null, new URL(line[1]))
    }
    child.once('error', errorFromChild)
    child.once('exit', exitedEarly)
    child.stdout.on('data', read)
    child.stderr.on('data', read)
    read()
  })
}

export async function startWorkbenchFixture({ engine = process.env.TEST_DSH_BIN, packageRoot = defaultPackage, seed = true } = {}) {
  if (!engine || !isAbsolute(engine)) throw Error('Set TEST_DSH_BIN to the absolute path of an installed DSH lib/bin.js.')
  packageRoot = await realpath(packageRoot)
  const bundle = JSON.parse(await readFile(join(packageRoot, 'package.json'), 'utf8'))
  assert.equal(bundle.name, packageName)
  assert.ok(bundle.exports?.['./client'])
  const home = await mkdtemp(join(tmpdir(), 'mcp-workbench-dsh-'))
  const dataDir = join(home, 'dsh-go', 'plugin-data', packageName)
  let child, upstream, output = '', closing
  const close = () => closing ??= (async () => {
    if (child?.pid && child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit')
      child.kill('SIGTERM')
      const reap = setTimeout(() => child.kill('SIGKILL'), 4_000)
      try { await exited } finally { clearTimeout(reap) }
    }
    if (upstream?.listening) await new Promise(resolve => {
      upstream.close(resolve)
      upstream.closeAllConnections()
    })
    await rm(home, { recursive: true, force: true })
  })()
  try {
    const profile = join(home, 'profiles', 'web')
    const modules = join(profile, 'node_modules')
    await mkdir(modules, { recursive: true })
    await symlink(packageRoot, join(modules, packageName), 'junction')
    await writeFile(join(profile, 'package.json'), JSON.stringify({ name: 'mcp-workbench-test-profile', private: true,
      dependencies: { [packageName]: `link:${packageRoot}` },
      dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', packageName] } },
    }), { mode: 0o600 })
    if (seed) {
      upstream = await listenForTools()
      const port = upstream.address().port
      const row = (id, name, path, enabled) => ({ id, name, enabled, transport: 'streamable-http',
        url: `http://127.0.0.1:${port}/${path}`, command: '', args: [], cwd: '', headers: [], env: [],
        requireApproval: true, timeoutMs: 5000, tools: {},
      })
      await mkdir(dataDir, { recursive: true })
      await writeFile(join(dataDir, 'servers.json'), JSON.stringify({ version: 1, revision: 0, servers: [
        row('search-fixture', 'Search fixture', 'mcp', true),
        row('offline-fixture', 'Offline fixture', 'mcp', false),
        row('fault-fixture', 'Fault fixture', 'denied', true),
      ] }), { mode: 0o600 })
    }
    child = spawn(process.execPath, [engine, 'web', '--host', '127.0.0.1', '--port', '0', '--no-open'], {
      cwd: home,
      env: { HOME: process.env.HOME, PATH: process.env.PATH, LANG: 'C.UTF-8', DSH_HOME: home,
        DSH_TELEMETRY_DISABLED: 'true', NO_COLOR: '1', CI: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => { output = (output + chunk).slice(-48_000) })
    const login = await readyUrl(child, () => output)
    const cookies = new Map()
    const headers = () => ({ cookie: [...cookies].map(([key, value]) => `${key}=${value}`).join('; ') })
    const get = async path => {
      let url = new URL(path, login)
      for (let step = 0; step < 4; step++) {
        assert.equal(url.origin, login.origin, 'requests must stay on the fixture')
        const response = await fetch(url, { redirect: 'manual', headers: headers(), signal: AbortSignal.timeout(8000) })
        for (const raw of response.headers.getSetCookie()) {
          const entry = raw.split(';', 1)[0]
          const separator = entry.indexOf('=')
          if (separator > 0) cookies.set(entry.slice(0, separator), entry.slice(separator + 1))
        }
        const next = response.headers.get('location')
        if (!next || response.status < 300 || response.status >= 400) return response
        await response.body?.cancel()
        url = new URL(next, url)
      }
      throw Error('Unexpected redirects from the isolated DSH fixture.')
    }
    let document
    const browserDocument = () => document ??= (async () => {
      const response = await get(login.href)
      assert.equal(response.status, 200, 'disposable owner login must load the Web shell')
      return response.text()
    })()
    let rpcIndex = 0
    const rpc = async (method, input) => {
      await browserDocument()
      const endpoint = `${namespace}/${method}`
      const rpcId = `workbench-${++rpcIndex}`
      const response = await fetch(new URL(`/api/${endpoint}`, login), {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
        headers: { ...headers(), origin: login.origin, 'content-type': 'application/json' },
        body: JSON.stringify({ type: 'client-request', rpcId, method: endpoint, payload: { args: input === undefined ? {} : { input } } }),
      })
      assert.equal(response.status, 200, 'disposable owner RPC reached Gateway')
      const envelope = await response.json()
      assert.equal(envelope.rpcId, rpcId)
      assert.equal(envelope.result?.ok, true, `Gateway ${method}: ${envelope.result?.error?.code ?? ''}`)
      return envelope.result.value
    }
    const waitFor = async (predicate, timeout = 12_000) => {
      const deadline = Date.now() + timeout
      do {
        const result = await rpc('overview')
        if (result.ok && predicate(result.data)) return result.data
        await delay(200)
      } while (Date.now() < deadline)
      throw Error('Fixture workbench overview did not reach the expected state.')
    }
    return { loginUrl: login.href, origin: login.origin, rpc, waitFor, close, browserDocument, get, dataDir,
      changeTool: () => upstream?.changeTool(),
      diagnostics: () => redact(output), profile,
    }
  } catch (error) {
    await close()
    if (output) process.stderr.write(redact(output))
    throw error
  }
}
