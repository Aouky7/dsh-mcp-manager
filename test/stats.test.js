import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp, readFile, rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createStatsLedger} from '../lib/stats.js'
import {createRegistryClient} from '../lib/registry.js'

const event = over => ({serverId: 'alpha', tool: 'read', at: Date.now() - (over ?? 0), durationMs: 100, ok: true})

test('ledger aggregates per day, drops malformed events and orders slow calls', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'local-mcp-stats-'))
  t.after(() => rm(dir, {recursive: true, force: true}))
  const ledger = createStatsLedger({dataDir: dir, flushMs: 10})
  await ledger.loaded
  ledger.record(event())
  ledger.record({...event(), durationMs: 2500, ok: false, code: 'timeout'})
  ledger.record({...event(), tool: 'search'})
  ledger.record({...event(), durationMs: -5})
  ledger.record({...event(), tool: ''})
  ledger.record({...event(), ok: 'yes', code: 'x'})
  const view = ledger.overview({days: 14})
  assert.deepEqual(view.totals, {calls: 3, failures: 1, durationMs: 2700})
  assert.equal(view.days.length, 1)
  assert.deepEqual(view.days[0], {date: view.days[0].date, calls: 3, failures: 1})
  assert.equal(view.top.length, 2)
  assert.equal(view.top[0].tool, 'read')
  assert.equal(view.top[0].avgMs, 1300)
  assert.equal(view.top[0].maxMs, 2500)
  assert.equal(view.slow[0].durationMs, 2500)
  assert.equal(view.slow[0].ok, false)
  assert.equal(view.failureRate, Math.round(1 / 3 * 1000) / 1000)
  // Heartbeat material: the newest outcomes per server, oldest first, outcome only.
  assert.equal(view.servers.length, 1)
  assert.equal(view.servers[0].id, 'alpha')
  assert.deepEqual(view.servers[0].recent.map(row => row.ok), [true, false, true], 'oldest first: ok, timeout, ok')
  assert.ok(view.servers[0].recent.every(row => Object.keys(row).length === 2), 'beats carry time and result only')
  assert.ok(view.servers[0].recent.every((row, index, rows) => index === 0 || row.at >= rows[index - 1].at), 'beats are ordered oldest to newest')
  await ledger.dispose()
})

test('ledger queues events that arrive before load, persists and reloads', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'local-mcp-stats2-'))
  t.after(() => rm(dir, {recursive: true, force: true}))
  const first = createStatsLedger({dataDir: dir, flushMs: 10})
  first.record(event())
  await first.loaded
  first.record({...event(), ok: false, code: 'timeout'})
  await first.dispose()
  const raw = await readFile(join(dir, 'stats.json'), 'utf8')
  assert.match(raw, /"raw"/)
  assert.doesNotMatch(raw, /argument|content|body/)
  const second = createStatsLedger({dataDir: dir})
  await second.loaded
  assert.deepEqual(second.overview({days: 14}).totals, {calls: 2, failures: 1, durationMs: 200})
  assert.equal(second.overview({days: 1}).days.length, 1)
  await second.dispose()
})

test('ledger overview respects the requested range', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'local-mcp-stats3-'))
  t.after(() => rm(dir, {recursive: true, force: true}))
  const ledger = createStatsLedger({dataDir: dir, flushMs: 10})
  await ledger.loaded
  ledger.record(event())
  ledger.record({...event(), tool: 'search'})
  assert.deepEqual(ledger.overview({days: 30}).totals, {calls: 2, failures: 0, durationMs: 200})
  assert.deepEqual(ledger.overview({days: 400}).totals, {calls: 2, failures: 0, durationMs: 200})
  await ledger.dispose()
})

test('registry client parses remotes and packages, and reports outages', async t => {
  const payload = {servers: [
    {server: {name: 'acme/remote', description: 'Remote', version: '2.0', websiteUrl: 'https://acme.example',
      remotes: [{type: 'sse', url: 'https://mcp.acme.example/sse'}]},
      _meta: {'io.modelcontextprotocol.registry/official': {status: 'active'}}},
    {server: {name: 'acme/local', description: 'Local',
      packages: [{registryType: 'pypi', identifier: 'acme-mcp', version: '1.4.0', transport: {type: 'stdio'},
         environmentVariables: [{name: 'ACME_KEY'}, {name: ''}]}]},
      _meta: {}},
    {server: {name: 'acme/docker', description: 'Docker only',
      packages: [{registryType: 'docker', identifier: 'acme:latest'}]}},
  ]}
  const client = createRegistryClient({fetchImpl: async url => {
    if (new URL(url).searchParams.get('search') === 'fail') throw new Error('boom')
    return {ok: true, status: 200, json: async () => payload}
  }})
  const ok = await client.search('acme')
  assert.equal(ok.unreachable, false)
  assert.deepEqual(ok.servers, [
    {name: 'acme/remote', description: 'Remote', version: '2.0', status: 'active', websiteUrl: 'https://acme.example',
      transport: 'sse', url: 'https://mcp.acme.example/sse', command: null, args: [], headerNames: [], envNames: []},
    {name: 'acme/local', description: 'Local', version: '', status: 'unknown', websiteUrl: null,
      transport: 'stdio', url: null, command: 'uvx', args: ['acme-mcp@1.4.0'], headerNames: [], envNames: ['ACME_KEY'],
      registryType: 'pypi', packageRef: 'acme-mcp==1.4.0'},
  ])
  const down = await client.search('fail')
  assert.equal(down.unreachable, true)
  assert.deepEqual(down.servers, [])
  const blank = await client.search('   ')
  assert.deepEqual(blank, {servers: [], source: ok.source, unreachable: false})
  const dead = createRegistryClient({fetchImpl: null})
  assert.equal((await dead.search('x')).unreachable, true)
})
