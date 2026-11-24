import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp, rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {randomUUID} from 'node:crypto'
import {z} from 'zod'
import {createContract} from '../src/workbench/contract.js'
import {createController} from '../lib/controller.js'
import {createRuntime, publicToolName} from '../lib/runtime.js'
import {formatToolResult} from '../lib/tool-preview.js'
import {createStatsLedger} from '../lib/stats.js'
import {createRegistryClient} from '../lib/registry.js'
import {StateStore, normalizeServer} from '../lib/store.js'

const credential = 'offline-fixture-credential-value'
const ref = 'OFFLINE_FIXTURE_REFERENCE'
const fixtureUrl = 'https://fixture.example:8443/private-route'
const base = {id: 'alpha', name: 'Fixture Alpha', transport: 'streamable-http', url: fixtureUrl,
  enabled: true, requireApproval: true, timeoutMs: 5000,
  headers: [{name: 'x-fixture-key', credentialRef: 'OFFLINE_FIXTURE_REFERENCE'}], env: []}
const makeTool = (name, inputSchema = {type: 'object', properties: {}}) => ({name, description: `fixture ${name}`, inputSchema})

async function ops(t) {
  const dir = await mkdtemp(join(tmpdir(), 'local-mcp-ops-'))
  t.after(() => rm(dir, {recursive: true, force: true}))
  const store = new StateStore(join(dir, 'servers.json'))
  await store.load()
  await store.update(0, state => {
    state.servers.push(normalizeServer({...base}))
    state.servers.push(normalizeServer({...base, id: 'gamma', name: 'Fixture Gamma'}))
  })
  const registrationStamps = new WeakMap()
  const stampOf = registration => {
    let value = registrationStamps.get(registration)
    if (!value) { value = randomUUID(); registrationStamps.set(registration, value) }
    return value
  }
  const calls = {execute: 0, vaultWrites: 0, handlers: new Map()}
  const flags = {active: true, autoConnect: true, extended: false, tools: [makeTool('read')]}
  const ctx = {
    tools: {guard: () => () => {}, register() { return () => {} }},
    get: () => undefined, on: () => () => {},
  }
  const runtime = createRuntime(ctx, {
    getState: () => {
      const state = store.snapshot()
      if (!flags.autoConnect) for (const server of state.servers) server.enabled = false
      return state
    },
    resolveSecret: async id => id === ref ? credential : undefined,
    fetchImpl: async () => { throw new Error('offline fixture') },
    createClient() {
      return {
        async connect(transport) { this.transport = transport },
        async close() { this.onclose() },
        getServerCapabilities: () => flags.extended ? {tools: {}, resources: {subscribe: true}, prompts: {}, logging: {}} : {tools: {}},
        getServerVersion: () => ({name: 'Fixture runtime', version: '1'}),
        async listTools() { return {tools: flags.tools} },
        async listResources() { return {resources: [{name: 'Manual', uri: 'fixture://manual', mimeType: 'text/plain'}]} },
        async listResourceTemplates() { return {resourceTemplates: [{uriTemplate: 'fixture://manual/{id}{?view}', name: 'Manual version'}]} },
        async subscribeResource({uri}) { calls.subscribed = uri },
        async unsubscribeResource({uri}) { calls.unsubscribed = uri },
        async listPrompts() { return {prompts: [{name: 'Review', description: 'Review a document',
          arguments: [{name: 'document', description: 'Document id', required: true}]}]} },
        async readResource({uri}) {
          if (uri !== 'fixture://manual' && !uri.startsWith('fixture://manual/')) throw new Error('not found')
          return {contents: [{uri, mimeType: 'text/plain', text: `fixture resource body ${credential}`}]}
        },
        async getPrompt({name, arguments: args}) {
          if (name !== 'Review') throw new Error('not found')
          const doc = typeof args?.document === 'string' ? args.document : 'default-doc'
          return {description: 'Fixture prompt', messages: [{role: 'user', content: {type: 'text', text: `Review ${doc}`}}]}
        },
        setNotificationHandler(method, handler) {
          calls.handlers.set(method, handler)
          if (method === 'notifications/message') calls.notify = handler
        },
        async setLoggingLevel({level}) { calls.level = level },
        async callTool({arguments: args}) {
          calls.execute++
          if (args?.boom) throw new Error('fixture tool failure')
          return {content: [{type: 'text', text: `fixture result ${JSON.stringify(args)}`}],
            ...(args?.displayObject ? {structuredContent: {title: credential, ok: true}} : {})}
        },
      }
    },
  })
  // Mirror the runtime facade methods added in lib/index.js for the fleet ops.
  const liveCatalog = id => {
    const slot = runtime.slots.get(id), generation = slot?.generation
    return generation && !generation.connecting && !slot.view.refreshing && runtime.live(generation) ? generation : undefined
  }
  const facade = {
    project: spec => runtime.project(spec),
    snapshot: () => assert.fail('facade used full runtime snapshot'),
    reconcile: () => runtime.reconcile(),
    hasDiscoveredTool(id, name) {
      const item = runtime.owned.get(publicToolName(id, name))
      return !!(item && item.rawName === name && item.generation.slot.id === id
        && !item.generation.connecting && runtime.live(item.generation))
    },
    toolAccess: (id, name) => runtime.toolAccess(id, name),
    reviewTool: (id, name, check) => runtime.reviewTool(id, name, check),
    currentToolStamp(id, rawName) {
      const current = liveCatalog(id)?.registrations.get(publicToolName(id, rawName))
      return current?.rawName === rawName ? stampOf(current) : undefined
    },
    discoveredToolStamps(id) {
      const generation = liveCatalog(id)
      return new Map(generation && [...generation.registrations.values()].map(item => [item.rawName, stampOf(item)]))
    },
    discoveredToolNames(id) {
      const generation = liveCatalog(id)
      return new Set(generation && [...generation.registrations.values()].map(item => item.rawName))
    },
    aggregate() {
      const servers = store.snapshot().servers
      const rows = [], toolCalls = new Map(), conflictIds = new Map()
      for (const server of servers) {
        const slot = runtime.slots.get(server.id)
        const generation = liveCatalog(server.id)
        const rawNames = generation ? [...generation.registrations.values()].map(item => item.rawName) : []
        if (server.enabled) for (const rawName of rawNames) {
          const ids = conflictIds.get(rawName) ?? new Set(); ids.add(server.id); conflictIds.set(rawName, ids)
        }
        const history = slot?.history ?? [], stats = slot?.stats ?? {calls: 0, failures: 0, active: 0}
        for (const row of history) {
          const item = toolCalls.get(row.tool) ?? {tool: row.tool, calls: 0, failures: 0, lastAt: 0, lastDurationMs: null}
          item.calls++; if (!row.ok) item.failures++
          if (row.at > item.lastAt) { item.lastAt = row.at; item.lastDurationMs = row.durationMs ?? null }
          toolCalls.set(row.tool, item)
        }
        rows.push({id: server.id, calls: stats.calls, failures: stats.failures, active: stats.active, tools: rawNames.length})
      }
      return {runtimeReady: true, generatedAt: Date.now(), configPath: store.path, servers: rows,
        byTool: [...toolCalls.values()].sort((a, b) => b.calls - a.calls).slice(0, 24),
        conflicts: [...conflictIds].filter(([, ids]) => ids.size > 1).map(([tool, ids]) => ({tool, servers: [...ids]}))}
    },
    async invokeTool(id, rawName, args, timeoutMs) {
      const name = publicToolName(id, rawName)
      const item = runtime.owned.get(name)
      if (!(item && item.rawName === rawName && item.generation.slot.id === id
        && !item.generation.connecting && runtime.live(item.generation))) throw Error('工具当前不可调用：服务器未连接或工具目录已更新')
      const registration = item.generation.registrations.get(name)
      const execute = registration?.definition?.execute
      if (typeof execute !== 'function') throw Error('工具当前不可调用：注册已失效，请刷新工具列表')
      const started = Date.now()
      try {
        const result = await execute(args ?? {}, {signal: AbortSignal.timeout(Math.min(180000, Math.max(1000, timeoutMs || 60000)))})
        return {durationMs: Date.now() - started, isError: false, ...formatToolResult(result, value => runtime.safe(value))}
      } catch (error) {
        return {durationMs: Date.now() - started, isError: true, code: error?.code ?? 'tool-failed',
          text: String(error?.message ?? '调用失败').slice(0, 8000), truncated: false}
      }
    },
    connect: id => runtime.connect(id),
    readResource: (id, uri) => runtime.readResource(id, uri),
    resourceWatches: id => runtime.resourceWatches(id),
    setResourceWatch: (id, uri, enabled) => runtime.setResourceWatch(id, uri, enabled),
    getPrompt: (id, name, args) => runtime.getPrompt(id, name, args),
    setLogLevel: (id, level) => runtime.setLogLevel(id, level),
    logTail: id => runtime.logTail(id),
  }
  const healthState = {enabled: false, intervalMinutes: 10, autoDisableAfterFaults: 0, lastTickAt: null, log: [], perServer: {}}
  const health = {
    status: () => ({...healthState, log: [...healthState.log], perServer: {...healthState.perServer}}),
    apply: async patch => { Object.assign(healthState, patch); return {...healthState, log: [...healthState.log]} },
  }
  const stats = createStatsLedger({dataDir: dir})
  const registry = createRegistryClient({fetchImpl: async url => {
    if (new URL(url).searchParams.get('search') === 'failsearch') throw new Error('fixture registry outage')
    return {ok: true, status: 200, json: async () => ({servers: [
      {server: {name: 'acme/remote-tool', description: 'Remote MCP over HTTP', version: '1.0.0', websiteUrl: 'https://acme.example',
        remotes: [{type: 'streamable-http', url: 'https://mcp.acme.example/mcp', headers: [{name: 'x-api-key'}]}]},
        _meta: {'io.modelcontextprotocol.registry/official': {status: 'active'}}},
      {server: {name: 'acme/local-tool', description: 'Local stdio MCP',
        packages: [{registryType: 'npm', identifier: '@acme/mcp-server', version: '2.1.0', transport: {type: 'stdio'}, environmentVariables: [{name: 'ACME_TOKEN'}]}]},
        _meta: {'io.modelcontextprotocol.registry/official': {status: 'active'}}},
    ]})}
  }})
  const controller = createController(store, facade, {isActive: () => flags.active, autoConnect: () => flags.autoConnect,
    resolveSecret: async refName => refName === ref ? credential : undefined,
    vault: {put: async () => { calls.vaultWrites++; return `MCP_MANAGER_${randomUUID().replaceAll('-', '').toUpperCase()}` },
      drop: async () => {}},
    isVaultReady: () => true, health, stats, registry})
  t.after(async () => { controller.dispose(); await stats.dispose(); await runtime.dispose() })
  await runtime.reconcile()
  assert.equal(runtime.project({serverId: 'alpha'}).alpha.status, 'connected')
  return {store, runtime, controller, web: controller.web, flags, calls, stats, registry}
}

const reply = data => ({ok: true, data})

test('aggregate reports slot stats, recent per-tool ranking and duplicate tool conflicts', async t => {
  const f = await ops(t)
  const endpoint = createContract(z).client.descriptors.find(d => d.method === 'aggregate')
  const data = endpoint.result.encode(reply(f.web.aggregate())).data
  assert.equal(data.runtimeReady, true)
  assert.equal(data.servers.length, 2)
  for (const row of data.servers) {
    assert.deepEqual(Object.keys(row).sort(), ['active', 'calls', 'failures', 'id', 'tools'])
    assert.equal(row.tools, 1)
  }
  assert.deepEqual(data.conflicts, [{tool: 'read', servers: ['alpha', 'gamma']}])
  assert.doesNotMatch(JSON.stringify(data), /fixture\.example/)
})

test('invokeTool requires a one-shot confirmation for approval-required tools and executes with it', async t => {
  const f = await ops(t)
  const endpoint = createContract(z).client.descriptors.find(d => d.method === 'invokeTool')
  const stamp = f.web.discoveredToolStamps ? undefined : undefined // stamps resolved via handler below
  const directory = f.web.directory()
  // Resolve the live stamp through the tools section, as the client does.
  const tools = f.web.getServer({id: 'alpha', section: 'tools'})
  const liveStamp = tools.detail.rows[0].stamp
  assert.ok(typeof liveStamp === 'string' && liveStamp.length > 8)
  const argsJson = JSON.stringify({query: 'hello'})
  const first = endpoint.result.encode(reply(await f.web.invokeTool({
    id: 'alpha', name: 'read', stamp: liveStamp, argsJson}))).data
  assert.equal(first.approvalRequired, true)
  assert.ok(first.confirmToken.length >= 8)
  // The token is single-use and bound to the exact argument body.
  const second = endpoint.result.encode(reply(await f.web.invokeTool({
    id: 'alpha', name: 'read', stamp: liveStamp, argsJson, confirmToken: first.confirmToken}))).data
  assert.equal(second.approvalRequired, false)
  assert.equal(second.isError, false)
  assert.match(second.text, /fixture result/)
  assert.equal(f.calls.execute, 1)
  await assert.rejects(() => f.web.invokeTool({id: 'alpha', name: 'read', stamp: liveStamp, argsJson, confirmToken: first.confirmToken}),
    error => error.code === 'CONFIRM_INVALID')
  // A different argument body invalidates the reviewed binding.
  const third = endpoint.result.encode(reply(await f.web.invokeTool({
    id: 'alpha', name: 'read', stamp: liveStamp, argsJson}))).data
  assert.equal(third.approvalRequired, true)
  await assert.rejects(() => f.web.invokeTool({
    id: 'alpha', name: 'read', stamp: liveStamp, argsJson: JSON.stringify({query: 'changed'}), confirmToken: third.confirmToken}),
    error => error.code === 'CONFIRM_INVALID')
})

test('invokeTool rejects stale stamps, malformed args and non-live tools', async t => {
  const f = await ops(t)
  const tools = f.web.getServer({id: 'alpha', section: 'tools'})
  const liveStamp = tools.detail.rows[0].stamp
  await assert.rejects(() => f.web.invokeTool({id: 'alpha', name: 'read', stamp: 'stale-stamp-value', argsJson: '{}'}),
    error => error.code === 'TOOL_CHANGED')
  await assert.rejects(() => f.web.invokeTool({id: 'alpha', name: 'read', stamp: liveStamp, argsJson: 'not-json'}),
    error => error.code === 'INVALID_INPUT')
  await assert.rejects(() => f.web.invokeTool({id: 'alpha', name: 'read', stamp: liveStamp, argsJson: '[1,2]'}),
    error => error.code === 'INVALID_INPUT')
  await assert.rejects(() => f.web.invokeTool({id: 'alpha', name: 'missing', stamp: liveStamp, argsJson: '{}'}),
    error => error.code === 'TOOL_NOT_FOUND')
})

test('invokeTool records failures in activity stats without leaking raw errors', async t => {
  const f = await ops(t)
  const tools = f.web.getServer({id: 'alpha', section: 'tools'})
  const liveStamp = tools.detail.rows[0].stamp
  const first = await f.web.invokeTool({id: 'alpha', name: 'read', stamp: liveStamp, argsJson: JSON.stringify({boom: true})})
  assert.equal(first.approvalRequired, true)
  const result = await f.web.invokeTool({id: 'alpha', name: 'read', stamp: liveStamp,
    argsJson: JSON.stringify({boom: true}), confirmToken: first.confirmToken})
  assert.equal(result.isError, true)
  const activity = f.web.getServer({id: 'alpha', section: 'activity'})
  assert.equal(activity.detail.stats.failures >= 1, true)
  assert.equal(activity.detail.stats.calls >= 1, true)
})

test('testServer saves, connects and reports the observed result', async t => {
  const f = await ops(t)
  const state = f.store.snapshot()
  const endpoint = createContract(z).client.descriptors.find(d => d.method === 'testServer')
  const server = {id: 'delta', name: 'Fixture Delta', transport: 'streamable-http', url: fixtureUrl,
    enabled: true, requireApproval: true, timeoutMs: 5000, headers: [], env: [], tags: ['test']}
  const revision = state.revision
  const result = endpoint.result.encode(reply(await f.web.testServer({revision, mode: 'create', server}))).data
  assert.equal(result.id, 'delta')
  assert.ok(result.durationMs >= 0)
  assert.equal(typeof result.revision, 'number')
  assert.ok(['connected', 'disconnected', 'error'].includes(result.status), `unexpected status ${result.status}`)
  assert.deepEqual(f.store.snapshot().servers.find(row => row.id === 'delta').tags, ['test'])
  // Disabled drafts skip the connection attempt entirely.
  const second = await f.web.testServer({revision: f.store.snapshot().revision, mode: 'create', server: {
    ...server, id: 'epsilon', enabled: false}})
  assert.equal(second.status, 'disabled')
})

test('exportConfig redacted keeps credential refs; full mode resolves values', async t => {
  const f = await ops(t)
  await f.store.update(f.store.snapshot().revision, state => {
    state.servers[0].headers.push({name: 'Authorization', credentialRef: ref, prefix: 'Bearer '})
    state.servers[0].env.push({name: 'REGION', value: 'fixture-zone'})
  })
  const redacted = await f.web.exportConfig({mode: 'redacted'})
  assert.equal(redacted.redacted, true)
  assert.match(redacted.filename, /^mcp-servers-\d{4}-\d{2}-\d{2}\.json$/)
  assert.doesNotMatch(redacted.contentJson, /offline-fixture-credential-value/)
  assert.match(redacted.contentJson, /OFFLINE_FIXTURE_REFERENCE/)
  assert.match(redacted.contentJson, /fixture-zone/)
  const full = await f.web.exportConfig({mode: 'full'})
  assert.equal(full.redacted, false)
  assert.match(full.contentJson, /offline-fixture-credential-value/)
  assert.doesNotMatch(full.contentJson, /OFFLINE_FIXTURE_REFERENCE/)
  const parsed = JSON.parse(full.contentJson)
  assert.equal(parsed.version, 1)
  assert.equal(parsed.servers.length, 2)
  assert.equal(parsed.servers[0].headers.find(row => row.name === 'Authorization').prefix, 'Bearer ')
})

test('importConfig merge updates and adds; replace swaps; values are vaulted', async t => {
  const f = await ops(t)
  const exported = await f.web.exportConfig({mode: 'full'})
  const payload = JSON.parse(exported.contentJson)
  payload.servers = payload.servers.map(server => ({...server, id: server.id === 'alpha' ? 'alpha' : 'zeta', name: `${server.name} v2`}))
  payload.servers.push({id: 'eta', name: 'Imported Eta', transport: 'streamable-http', url: fixtureUrl,
    enabled: false, requireApproval: true, timeoutMs: 60000, headers: [{name: 'Authorization', value: credential}], env: [], tags: ['imported']})
  const before = f.store.snapshot().revision
  const merged = await f.web.importConfig({revision: before, contentJson: JSON.stringify({version: 1, servers: payload.servers}), mode: 'merge'})
  assert.equal(merged.updated, 1)
  assert.equal(merged.added, 2)
  const alpha = f.store.snapshot().servers.find(row => row.id === 'alpha')
  assert.equal(alpha.name, 'Fixture Alpha v2')
  // Imported plain values become vault references, never inline secrets.
  const eta = f.store.snapshot().servers.find(row => row.id === 'eta')
  assert.equal(eta.headers[0].credentialRef.startsWith('MCP_MANAGER_') || Boolean(eta.headers[0].credentialRef), true)
  assert.equal(eta.headers[0].value, undefined)
  assert.doesNotMatch(JSON.stringify(f.store.snapshot()), /offline-fixture-credential-value/)
  const replacement = [{id: 'solo', name: 'Solo', transport: 'streamable-http', url: fixtureUrl,
    enabled: false, requireApproval: true, timeoutMs: 60000, headers: [], env: []}]
  const replaced = await f.web.importConfig({revision: f.store.snapshot().revision, contentJson: JSON.stringify({version: 1, servers: replacement, replaceAll: true}), mode: 'replace'})
  assert.equal(replaced.replaced, true)
  assert.deepEqual(f.store.snapshot().servers.map(row => row.id), ['solo'])
  await assert.rejects(() => f.web.importConfig({revision: f.store.snapshot().revision, contentJson: 'not-json', mode: 'merge'}),
    error => error.code === 'INVALID_INPUT')
})

test('third-party imports stay disabled and merge without touching same-name running servers', async t => {
  const f = await ops(t)
  const before = f.store.snapshot()
  const cwd = String.raw`C:\Projects\example`
  const mock = {mcpServers: {
    alpha: {command: 'example', args: ['--fixture'], cwd, env: {EXAMPLE_TOKEN: 'offline-fixture-import-only'}, enabled: true},
    'SSE demo': {type: 'sse', url: 'https://example.invalid/sse', headers: {'X-Key': 'offline-fixture-import-only'}},
  }}
  const res = await f.web.importConfig({revision: before.revision, mode: 'merge', contentJson: '\uFEFF' + JSON.stringify(mock)})
  assert.deepEqual([res.added, res.updated, res.replaced], [2, 0, false])
  const saved = f.store.snapshot().servers
  assert.deepEqual(saved.find(row => row.id === 'alpha'), before.servers[0])
  const local = saved.find(row => row.id === 'alpha-2'), remote = saved.find(row => row.name === 'SSE demo')
  assert.equal(local.cwd, cwd)
  assert.equal(local.enabled, false)
  assert.equal(local.requireApproval, true)
  assert.ok(local.env[0].credentialRef)
  assert.equal(remote.transport, 'sse')
  assert.equal(remote.enabled, false)
  assert.ok(remote.headers[0].credentialRef)
  assert.doesNotMatch(JSON.stringify(saved), /offline-fixture-import-only/)
  assert.equal(f.calls.vaultWrites, 2)
})

test('import accepts VS Code servers and validates the entire file before writing credentials', async t => {
  const f = await ops(t)
  const revision = f.store.snapshot().revision
  const initial = f.store.snapshot()
  const okay = {type: 'http', url: 'https://example.invalid/mcp', headers: {'X-Key': 'fixture'}}
  for (const rows of [
    {okay, broken: {command: 'example', cwd: 'C:relative'}},
    {okay, broken: {command: 'example', env: {NODE_OPTIONS: 'not-allowed'}}},
    {okay, broken: {command: 'example', env: {TOKEN: '${input:token}'}}},
    {okay, broken: {command: 'example', args: ['arg'], url: 'https://example.invalid/mcp'}},
  ]) {
    await assert.rejects(() => f.web.importConfig({revision, mode: 'replace', contentJson: JSON.stringify({servers: rows})}),
      error => error.code === 'INVALID_INPUT')
    assert.deepEqual(f.store.snapshot(), initial)
    assert.equal(f.calls.vaultWrites, 0)
  }
  const result = await f.web.importConfig({revision, mode: 'replace', contentJson: JSON.stringify({servers: {okay}})})
  assert.equal(result.replaced, true)
  assert.equal(f.store.snapshot().servers[0].transport, 'streamable-http')
  assert.equal(f.store.snapshot().servers[0].enabled, false)
})

test('backup refs stay attached only to their existing connection identity', async t => {
  const f = await ops(t)
  const revision = f.store.snapshot().revision
  const allowed = {...base, name: 'Renamed alpha'}
  const moved = {...base, id: 'gamma', url: 'https://another-fixture.invalid/mcp'}
  await f.web.importConfig({revision, mode: 'merge', contentJson: JSON.stringify({version: 1, servers: [allowed, moved]})})
  const [alpha, gamma] = f.store.snapshot().servers
  assert.equal(alpha.enabled, true)
  assert.equal(alpha.headers[0].credentialRef, ref)
  assert.equal(gamma.enabled, false)
  assert.deepEqual(gamma.headers, [{name: 'x-fixture-key', value: ''}])
  assert.equal(f.calls.vaultWrites, 0)
})

test('health watcher surfaces through the web adapter with validation', async t => {
  const f = await ops(t)
  const off = f.web.healthStatus()
  assert.equal(off.enabled, false)
  assert.equal(off.intervalMinutes, 10)
  const status = await f.web.healthConfig({enabled: true, intervalMinutes: 15, autoDisableAfterFaults: 3})
  assert.equal(status.enabled, true)
  assert.equal(status.intervalMinutes, 15)
  assert.equal(status.autoDisableAfterFaults, 3)
  await assert.rejects(() => f.web.healthConfig({enabled: true, intervalMinutes: 0, autoDisableAfterFaults: 0}),
    error => error.code === 'INVALID_INPUT')
  await assert.rejects(() => f.web.healthConfig({enabled: true, intervalMinutes: 15, autoDisableAfterFaults: 11}),
    error => error.code === 'INVALID_INPUT')
  const after = f.web.healthStatus()
  assert.equal(after.enabled, true)
})

test('setServerTags updates tags with validation and directory visibility', async t => {
  const f = await ops(t)
  const revision = f.store.snapshot().revision
  await f.web.setServerTags({id: 'alpha', revision, tags: ['生产', 'Core']})
  const directory = f.web.directory()
  assert.deepEqual(directory.servers.find(row => row.id === 'alpha').tags, ['生产', 'Core'])
  await assert.rejects(() => f.web.setServerTags({id: 'alpha', revision: f.store.snapshot().revision,
    tags: Array.from({length: 9}, (_, i) => `tag-${i}`)}), error => error.code === 'INVALID_INPUT')
  await assert.rejects(() => f.web.setServerTags({id: 'missing', revision: f.store.snapshot().revision, tags: ['x']}),
    error => error.code === 'SERVER_NOT_FOUND')
})

test('registry search returns sanitized candidates and reports an unreachable registry', async t => {
  const f = await ops(t)
  const ok = await f.web.registrySearch({query: 'acme'})
  assert.equal(ok.unreachable, false)
  assert.deepEqual(ok.servers, [
    {name: 'acme/remote-tool', description: 'Remote MCP over HTTP', version: '1.0.0', websiteUrl: 'https://acme.example',
      status: 'active', transport: 'streamable-http', url: 'https://mcp.acme.example/mcp', command: null, args: [],
      headerNames: ['x-api-key'], envNames: []},
    {name: 'acme/local-tool', description: 'Local stdio MCP', version: '', websiteUrl: null, status: 'active',
      transport: 'stdio', url: null, command: 'npx', args: ['-y', '@acme/mcp-server@2.1.0'], registryType: 'npm', packageRef: '@acme/mcp-server@2.1.0', headerNames: [], envNames: ['ACME_TOKEN']},
  ])
  const down = await f.web.registrySearch({query: 'failsearch'})
  assert.equal(down.unreachable, true)
  assert.deepEqual(down.servers, [])
  await assert.rejects(() => f.web.registrySearch({query: '  '}), error => error.code === 'INVALID_INPUT')
})

test('resources and prompts read through the workbench with capability guards', async t => {
  const f = await ops(t)
  await assert.rejects(() => f.web.readResource({id: 'alpha', uri: 'fixture://manual'}),
    error => error.code === 'UNSUPPORTED')
  f.flags.extended = true
  await f.runtime.retire(f.runtime.slots.get('alpha'))
  await f.runtime.reconcile()
  assert.equal(f.runtime.project({serverId: 'alpha'}).alpha.status, 'connected')
  const read = await f.web.readResource({id: 'alpha', uri: 'fixture://manual'})
  assert.equal(read.uri, 'fixture://manual')
  assert.equal(read.mimeType, 'text/plain')
  assert.match(read.text, /已隐藏/)
  assert.doesNotMatch(read.text, /offline-fixture-credential-value/)
  const rendered = await f.web.getPrompt({id: 'alpha', name: 'Review', args: [{name: 'document', value: 'spec.md'}]})
  assert.deepEqual(rendered.messages, [{role: 'user', text: 'Review spec.md'}])
  const conn = f.web.getServer({id: 'alpha', section: 'connection'})
  assert.deepEqual(conn.detail.resourceRows,
    [{uri: 'fixture://manual', name: 'Manual', description: '', mimeType: 'text/plain'}])
  assert.deepEqual(conn.detail.promptRows[0].arguments, [{name: 'document', description: 'Document id', required: true}])
})

test('resource templates read over MCP and an explicit watch tracks only that URI', async t => {
  const f = await ops(t)
  f.flags.extended = true
  await f.runtime.connect('alpha')
  const conn = f.web.getServer({id: 'alpha', section: 'connection'})
  assert.equal(conn.detail.canWatchResources, true)
  const {uriTemplate, variables} = conn.detail.resourceTemplates[0]
  assert.deepEqual(variables, ['id', 'view'])
  await assert.rejects(() => f.web.readResource({id: 'alpha', uriTemplate: 'fixture://unknown/{name}'}), {code: 'RESOURCE_TEMPLATE_INVALID'})
  await assert.rejects(() => f.web.setResourceWatch({id: 'alpha', uri: 'fixture://unread', enabled: true}), {code: 'RESOURCE_TEMPLATE_INVALID'})
  const args = [{name: 'id', value: 'hello world'}, {name: 'view', value: 'one'}]
  const result = await f.web.readResource({id: 'alpha', uriTemplate, args})
  assert.equal(result.uri, 'fixture://manual/hello%20world?view=one')
  assert.match(result.text, /已隐藏/)
  const subscribed = await f.web.setResourceWatch({id: 'alpha', uri: result.uri, enabled: true})
  assert.equal(f.calls.subscribed, result.uri)
  assert.equal(subscribed.rows[0].changedAt, null)
  const notify = f.calls.handlers.get('notifications/resources/updated')
  notify({params: {uri: 'fixture://unrelated'}})
  assert.deepEqual(f.web.resourceWatches({id: 'alpha'}), subscribed)
  notify({params: {uri: result.uri}})
  const changed = f.web.resourceWatches({id: 'alpha'})
  assert.ok(changed.rows[0].changedAt > 0)
  assert.notEqual(changed.rows[0].token, subscribed.rows[0].token)
  const endpoint = createContract(z).client.descriptors.find(d => d.method === 'resourceWatches')
  assert.deepEqual(endpoint.result.encode(reply(changed)), reply(changed))
  assert.deepEqual((await f.web.setResourceWatch({id: 'alpha', uri: result.uri, enabled: false})).rows, [])
  assert.equal(f.calls.unsubscribed, result.uri)
})

test('the workbench blocks pending tools and cannot reuse a confirmation across definitions', async t => {
  const f = await ops(t)
  const row = () => f.web.getServer({id: 'alpha', section: 'tools'}).detail.rows[0]
  const withStamp = stamp => ({id: 'alpha', name: 'read', stamp, argsJson: '{"displayObject":true}'})
  const old = withStamp(row().stamp)
  const {confirmToken} = await f.web.invokeTool(old)
  f.flags.tools = [{...makeTool('read'), description: 'Updated fixture definition', annotations: {destructiveHint: true}}]
  await f.runtime.refresh('alpha')
  const current = withStamp(row().stamp)
  assert.equal(row().pending, true)
  assert.equal(row().hint, 'destructive')
  assert.equal(row().writable, false)
  await assert.rejects(() => f.web.invokeTool(current), {code: 'TOOL_REVIEW_REQUIRED'})
  const revision = f.store.snapshot().revision
  await assert.rejects(() => f.web.reviewTool({id: old.id, name: old.name, stamp: old.stamp, revision}), {code: 'TOOL_CHANGED'})
  assert.deepEqual(await f.web.reviewTool({id: current.id, name: current.name, stamp: current.stamp, revision}), {revision})
  await assert.rejects(() => f.web.invokeTool({...current, confirmToken}), {code: 'CONFIRM_INVALID'})
  await assert.rejects(() => f.web.setToolPolicy({id: current.id, name: current.name, stamp: current.stamp, revision,
    enabled: true, requireApproval: false}), {code: 'INVALID_INPUT'})
  const fresh = await f.web.invokeTool(current)
  const result = await f.web.invokeTool({...current, confirmToken: fresh.confirmToken})
  assert.equal(result.structured, true)
  assert.deepEqual(JSON.parse(result.text), {title: '[已隐藏]', ok: true})
})

test('log level configures through to the client and tail reports the ring', async t => {
  const f = await ops(t)
  await assert.rejects(() => f.web.logConfig({id: 'alpha', level: 'debug'}), error => error.code === 'UNSUPPORTED')
  assert.deepEqual(f.web.logTail({id: 'alpha'}), {level: null, lines: []})
  f.flags.extended = true
  await f.runtime.retire(f.runtime.slots.get('alpha'))
  await f.runtime.reconcile()
  const applied = await f.web.logConfig({id: 'alpha', level: 'debug'})
  assert.equal(applied.level, 'debug')
  assert.equal(f.calls.level, 'debug')
  assert.equal(f.web.logTail({id: 'alpha'}).level, 'debug')
  f.calls.notify({params: {level: 'info', data: credential}})
  const tail = f.web.logTail({id: 'alpha'})
  assert.equal(tail.lines[0].logger, null)
  assert.match(tail.lines[0].data, /已隐藏/)
  const endpoint = createContract(z).client.descriptors.find(d => d.method === 'logTail')
  assert.deepEqual(endpoint.result.encode(reply(tail)), reply(tail))
  await assert.rejects(() => f.web.logConfig({id: 'alpha', level: 'loud'}), error => error.code === 'INVALID_INPUT')
})

test('statsOverview aggregates persisted ledger events', async t => {
  const f = await ops(t)
  const now = Date.now()
  f.stats.record({serverId: 'alpha', tool: 'read', at: now, durationMs: 120, ok: true})
  f.stats.record({serverId: 'alpha', tool: 'read', at: now, durationMs: 3000, ok: false, code: 'timeout'})
  f.stats.record({serverId: 'alpha', tool: 'search', at: now, durationMs: 50, ok: true})
  const view = await f.web.statsOverview({days: 14})
  assert.deepEqual(view.totals, {calls: 3, failures: 1, durationMs: 3170})
  assert.equal(view.failureRate, Math.round(1 / 3 * 1000) / 1000)
  assert.equal(view.top[0].tool, 'read')
  assert.equal(view.top[0].avgMs, 1560)
  assert.equal(view.slow[0].durationMs, 3000)
  assert.equal(view.slow[0].ok, false)
  assert.deepEqual(view.days[0].failures, 1)
  assert.deepEqual(view.servers, [{id: 'alpha', recent: [{at: now, ok: true}, {at: now, ok: false}, {at: now, ok: true}]}], 'per-server heartbeat rides along')
  await assert.rejects(() => f.web.statsOverview({days: 0}), error => error.code === 'INVALID_INPUT')
  await assert.rejects(async () => f.web.logTail({id: 'missing'}), error => error.code === 'SERVER_NOT_FOUND')
})
