import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp, rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {z} from 'zod'
import {createContract} from '../src/workbench/contract.js'
import {createController} from '../lib/controller.js'
import {createRuntime, publicToolName} from '../lib/runtime.js'
import {StateStore, normalizeServer} from '../lib/store.js'

const credential = 'offline-fixture-credential-value'
const ref = 'OFFLINE_FIXTURE_REFERENCE'
const legacyValue = 'legacy-region-value'
const fixtureUrl = 'https://fixture.example:8443/private-route?region=test-zone'
const localCommand = '/fixture/private/bin/fixture-runner'
const base = {id: 'alpha', name: 'Fixture Alpha', transport: 'streamable-http', url: fixtureUrl,
  enabled: true, requireApproval: true, timeoutMs: 5000, headers: [], env: []}
const makeTool = (name, description, inputSchema = {type: 'object', properties: {}}) => ({name, description, inputSchema})
const wbError = code => ({name: 'McpWebError', code})

async function workbench(t) {
  const dir = await mkdtemp(join(tmpdir(), 'local-mcp-workbench-'))
  t.after(() => rm(dir, {recursive: true, force: true}))
  const store = new StateStore(join(dir, 'servers.json'))
  await store.load()
  await store.update(0, state => {
    state.servers.push(normalizeServer({...base, headers: [
      {name: 'Authorization', credentialRef: ref, prefix: 'FixturePrefix '},
      {name: 'x-region', value: legacyValue}, {name: 'x-empty', value: ''},
    ]}))
    state.servers.push(normalizeServer({...base, id: 'beta', name: 'Fixture Beta', enabled: false,
      transport: 'stdio', command: localCommand, args: ['--region', 'fixture-arg'], cwd: '/fixture/private',
      env: [{name: 'REGION', value: legacyValue}]}))
  })
  const registry = new Map(), projections = []
  const calls = {start: 0, list: 0, execute: 0, lookup: 0, bulk: 0, network: 0, reconcile: 0}
  const flags = {active: true, autoConnect: true, beforeClose: undefined,
    catalog: [makeTool('read', `Read via ${credential}`, {type: 'object', properties: {}, description: 'Read the fixture'})]}
  const ctx = {
    tools: {guard: () => () => {}, register(definition) {
      registry.set(definition.name, definition)
      return () => registry.delete(definition.name)
    }},
    get: () => undefined, on: () => () => {},
  }
  const runtime = createRuntime(ctx, {
    getState: () => {
      const state = store.snapshot()
      if (!flags.autoConnect) for (const server of state.servers) server.enabled = false
      return state
    },
    resolveSecret: async id => id === ref ? credential : undefined,
    fetchImpl: async () => { calls.network++; throw new Error('offline fixture') },
    createClient() {
      return {
        async connect(transport) { calls.start++; this.transport = transport },
        async close() { await flags.beforeClose?.(); this.onclose() },
        getServerCapabilities: () => ({tools: {}, resources: {}, prompts: {}}),
        getServerVersion: () => ({name: 'Fixture runtime', version: '1'}),
        async listTools() { calls.list++; return {tools: flags.catalog} },
        async listResources() { return {resources: [{name: 'Manual', uri: 'fixture://private-manual'}]} },
        async listPrompts() { return {prompts: [{name: 'hidden-prompt', arguments: [{name: 'fixture'}]}]} },
        async callTool({arguments: {fail}}) {
          calls.execute++
          if (fail) throw new Error('private runtime error')
          return {content: [{type: 'text', text: 'private tool result'}]}
        },
      }
    },
  })
  const facade = {
    project: spec => { projections.push(spec); return runtime.project(spec) },
    snapshot: () => assert.fail('facade used full runtime snapshot'),
    reconcile: () => { calls.reconcile++; return runtime.reconcile() },
    hasDiscoveredTool(id, name) {
      calls.lookup++
      const item = runtime.owned.get(publicToolName(id, name))
      return !!(item && item.rawName === name && item.generation.slot.id === id
        && !item.generation.connecting && runtime.live(item.generation))
    },
    discoveredToolNames(id) {
      calls.bulk++
      const generation = runtime.slots.get(id)?.generation
      return new Set(generation && !generation.connecting && runtime.live(generation)
        ? [...generation.registrations.values()].map(row => row.rawName) : [])
    },
  }
  const controller = createController(store, facade, {isActive: () => flags.active, autoConnect: () => flags.autoConnect})
  t.after(async () => { controller.dispose(); await runtime.dispose() })
  await runtime.reconcile()
  assert.equal(runtime.project({serverId: 'alpha'}).alpha.status, 'connected')
  return {store, runtime, controller, web: controller.web, registry, projections, flags, calls}
}

function expectProjection(fixture, spec, run) {
  fixture.projections.length = 0
  const result = run()
  assert.deepEqual(fixture.projections, [spec])
  return result
}

function keysOf(row, fields) { assert.deepEqual(Object.keys(row).sort(), fields.split(' ').sort()) }

const summaryKeys = 'id name transport enabled tags status error lastCheck counts refreshing'
const forbidden = /credentialRef|OFFLINE_FIXTURE_REFERENCE|FixturePrefix|offline-fixture-credential-value|legacy-region-value|inputSchema|private tool result|private runtime error/

test('directory and connection/config details are exact allowlists over one summary projection', async t => {
  const f = await workbench(t), slot = f.runtime.slots.get('alpha')
  const listedTool = slot.view.tools[0]
  const blockedSchema = () => assert.fail('a summary requested a schema')
  Object.defineProperty(listedTool, 'inputSchema', {get: blockedSchema})
  slot.view.refreshing = true
  slot.retries = 2
  slot.nextRetryAt = 124
  slot.view.error = {code: `code-${'c'.repeat(160)}`, message: `Failed ${credential} ${'m'.repeat(430)}`, extra: 'only source'}
  slot.view.lastCheck = {at: 123, durationMs: 19, ok: false, extra: 'only source'}

  const directory = expectProjection(f, {detail: 'summary'}, () => f.web.directory())
  assert.equal(directory.revision, 1)
  assert.equal(directory.active, true)
  assert.equal(directory.autoConnect, true)
  keysOf(directory, 'revision active autoConnect servers')
  assert.deepEqual(directory.servers.map(row => row.status), ['connected', 'disabled'])
  const summary = directory.servers[0]
  keysOf(summary, summaryKeys)
  assert.equal(summary.error.code.length, 96)
  assert.equal(summary.error.message.length, 360)
  assert.match(summary.error.message, /已隐藏/)
  keysOf(summary.error, 'code message')
  assert.deepEqual(summary.lastCheck, {at: 123, durationMs: 19, ok: false})
  assert.deepEqual(summary.counts, {tools: 1, enabledTools: 1})
  assert.equal(summary.refreshing, true)
  assert.doesNotMatch(JSON.stringify(directory), /fixture\.example|private-route|fixture-arg|private\/bin|only source/)
  assert.doesNotMatch(JSON.stringify(directory), forbidden)

  f.projections.length = 0
  const conn = f.web.getServer({id: 'alpha', section: 'connection'})
  assert.deepEqual(f.projections, [{serverId: 'alpha', detail: 'summary'}, {serverId: 'alpha', detail: 'catalog'}])
  keysOf(conn, 'revision server section detail')
  assert.deepEqual(conn.server, {...summary, requireApproval: true})
  assert.deepEqual(conn.detail, {target: 'fixture.example:8443', serverInfo: {name: 'Fixture runtime', version: '1'}, retries: 2,
    nextRetryAt: 124, resources: 1, prompts: 1, logging: false,
    resourceRows: [{uri: 'fixture://private-manual', name: 'Manual', description: '', mimeType: ''}],
    promptRows: [{name: 'hidden-prompt', description: '', arguments: [{name: 'fixture', description: '', required: false}]}]})
  assert.doesNotMatch(JSON.stringify(conn), /private-route|test-zone|credentialRef|inputSchema|contents/)
  assert.equal(f.web.getServer({id: 'beta', section: 'connection'}).detail.target, 'fixture-runner')

  const config = expectProjection(f, {serverId: 'alpha', detail: 'summary'}, () => f.web.getServer({id: 'alpha', section: 'config'}))
  assert.deepEqual(config.detail, {url: fixtureUrl, command: '', args: [], cwd: '', timeoutMs: 5000, headers: [
    {name: 'Authorization', hasValue: true}, {name: 'x-region', hasValue: true}, {name: 'x-empty', hasValue: false},
  ], env: []})
  assert.doesNotMatch(JSON.stringify(config), forbidden)
  const local = f.web.getServer({id: 'beta', section: 'config'})
  assert.deepEqual(local.detail, {url: '', command: localCommand, args: ['--region', 'fixture-arg'], cwd: '/fixture/private', timeoutMs: 5000,
    headers: [], env: [{name: 'REGION', hasValue: true}]})
  assert.doesNotMatch(JSON.stringify(local.detail), forbidden)
  assert.equal(f.web.apiVersion, 1)
  assert.equal(f.web.overview().servers[0].url, fixtureUrl, 'old read model remains available during migration')
  assert.equal(f.calls.reconcile, 0)
  assert.equal(f.calls.network, 0)
})

test('tool list projects one selected catalog, caps rows and descriptions, and marks latest writable names', async t => {
  const f = await workbench(t), unreasonableName = 'long_' + 'n'.repeat(252)
  f.flags.catalog = [f.flags.catalog[0], makeTool(unreasonableName, 'Long name'),
    ...Array.from({length: 498}, (_, i) => makeTool(`tool_${i}`, 'a'.repeat(719) + '😀more'))]
  await f.runtime.refresh('alpha')
  await f.runtime.reviewTool('alpha', 'tool_1')
  const slot = f.runtime.slots.get('alpha')
  for (const tool of slot.view.tools) Object.defineProperty(tool, 'inputSchema', {get: () => assert.fail('tools loaded a schema')})
  // A cached row need not have a current registration. Counts still describe the catalog.
  slot.view.tools.push({name: 'cached_last', description: 'Cached'})
  const staleName = publicToolName('alpha', 'tool_0')
  slot.generation.registrations.get(staleName).dispose()
  f.runtime.owned.delete(staleName)
  slot.generation.registrations.delete(staleName)
  const details = expectProjection(f, {serverId: 'alpha', detail: 'tools'}, () => f.web.getServer({id: 'alpha', section: 'tools'}))
  assert.equal(details.detail.total, 501)
  assert.equal(details.detail.rows.length, 500)
  assert.equal(details.detail.rows.at(-1).name, 'tool_497')
  assert.equal(details.detail.rows[2].description.length, 719)
  assert.deepEqual(details.detail.rows[0], {name: 'read', description: 'Read via [已隐藏]', enabled: true, requireApproval: true, writable: true, stamp: null})
  assert.equal(details.detail.rows[1].writable, false)
  assert.equal(details.detail.rows[2].writable, false)
  assert.equal(details.detail.rows[3].writable, true)
  assert.equal(f.calls.bulk, 1)
  assert.equal(f.calls.lookup, 0)
  assert.doesNotMatch(JSON.stringify(details), forbidden)
  assert.equal(f.calls.network, 0)
})

test('single schema query redacts runtime output and truncates at a complete UTF-16 surrogate pair', async t => {
  const f = await workbench(t), slot = f.runtime.slots.get('alpha')
  const expected = {type: 'object', properties: {}, description: 'Read the fixture'}
  assert.deepEqual(expectProjection(f, {serverId: 'alpha', detail: 'tool', toolName: 'read'},
    () => f.web.getToolSchema({id: 'alpha', name: 'read'})), {name: 'read', schemaJson: JSON.stringify(expected, null, 2), truncated: false})
  // Synthetic runtime catalog fields let the fixture test projection redaction
  // independently of the existing discovery-time reflection guard.
  slot.view.tools[0].inputSchema.description = `Preview of ${credential}`
  const safe = f.web.getToolSchema({id: 'alpha', name: 'read'})
  assert.match(JSON.parse(safe.schemaJson).description, /已隐藏/)
  assert.doesNotMatch(safe.schemaJson, forbidden)

  const prefix = '{\n  "type": "object",\n  "description": "'
  slot.view.tools[0].inputSchema = {type: 'object', description: 'x'.repeat(15999 - prefix.length) + '😀then-more'}
  slot.view.tools.push({name: 'unrelated', get inputSchema() { assert.fail('read an unrelated schema') }})
  const big = f.web.getToolSchema({id: 'alpha', name: 'read'})
  assert.equal(big.truncated, true)
  assert.equal(big.schemaJson.length, 15999)
  assert.ok(big.schemaJson.startsWith(prefix))
  assert.match(big.schemaJson, /x$/)
  assert.equal(f.calls.list, 1)
  assert.equal(f.calls.execute, 0)
  assert.equal(f.calls.network, 0)
  assert.throws(() => f.web.getToolSchema({id: 'alpha', name: 'missing'}), wbError('TOOL_NOT_FOUND'))
  assert.throws(() => f.web.getToolSchema({id: 'alpha', name: ''}), wbError('TOOL_NOT_FOUND'))
  assert.throws(() => f.web.getToolSchema({id: 'alpha', name: 'read', detail: 'all'}), wbError('INVALID_INPUT'))
  assert.throws(() => f.web.getServer({id: 'removed', section: 'tools'}), wbError('SERVER_NOT_FOUND'))
  assert.throws(() => f.web.getServer({id: 'alpha', section: 'unsupported'}), wbError('INVALID_INPUT'))
})

test('activity comes from runtime attempts and returns at most 20 summary records with no bodies', async t => {
  const f = await workbench(t), name = publicToolName('alpha', 'read')
  assert.deepEqual(f.web.getServer({id: 'alpha', section: 'activity'}).detail,
    {stats: {calls: 0, failures: 0, active: 0}, history: []})
  const execute = fail => f.registry.get(name).execute({fail}, {name, callId: 'fixture', signal: new AbortController().signal})
  for (let i = 0; i < 21; i++) await execute(false)
  await assert.rejects(execute(true), error => error.code === 'tool-failed')
  const actual = f.runtime.project({serverId: 'alpha', detail: 'overview'}).alpha
  const activity = expectProjection(f, {serverId: 'alpha', detail: 'overview'}, () => f.web.getServer({id: 'alpha', section: 'activity'}))
  assert.deepEqual(activity.detail.stats, {calls: 22, failures: 1, active: 0})
  assert.deepEqual(activity.detail.history, actual.history)
  assert.equal(activity.detail.history.length, 20)
  keysOf(activity.detail.history[0], 'tool at durationMs ok code message')
  keysOf(activity.detail.history[1], 'tool at durationMs ok')
  assert.doesNotMatch(JSON.stringify(activity), forbidden)
  assert.equal(f.calls.execute, 22)
  assert.equal(f.calls.network, 0)

  await f.web.setServerEnabled({id: 'alpha', revision: 1, enabled: false})
  const disabled = f.web.getServer({id: 'alpha', section: 'activity'})
  assert.equal(disabled.server.status, 'disabled')
  assert.deepEqual(disabled.detail, activity.detail, 'historic attempts survive server disable')
  assert.deepEqual(f.web.getServer({id: 'alpha', section: 'tools'}).detail, {rows: [], total: 0})
  assert.throws(() => f.web.getToolSchema({id: 'alpha', name: 'read'}), wbError('TOOL_NOT_FOUND'))
})

test('real read responses round-trip through the same strict data contract used by Host', async t => {
  const f = await workbench(t)
  const operations = new Map(createContract(z).client.descriptors.map(descriptor => [descriptor.method, descriptor.result]))
  const outputs = [
    ['overview', f.web.directory()],
    ...['connection', 'tools', 'activity', 'config'].flatMap(section => ['alpha', 'beta']
      .map(id => ['getServer', f.web.getServer({id, section})])),
    ['getToolSchema', f.web.getToolSchema({id: 'alpha', name: 'read'})],
  ]
  for (const [method, data] of outputs) {
    const codec = operations.get(method), reply = {ok: true, data}
    assert.deepEqual(codec.decode(JSON.parse(JSON.stringify(codec.encode(reply)))), reply)
  }
})

test('target rotation suppresses retired schema and policy edits; CAS and original native controls remain shared', async t => {
  const f = await workbench(t)
  const scope = {sessionId: 'native-fixture'}
  const before = f.web.getServer({id: 'alpha', section: 'tools'})
  assert.equal(before.detail.rows[0].writable, true)
  const native = await f.controller.actions.viewSettings(scope, {value: {serverId: 'alpha'}})
  assert.match(JSON.stringify(native.patch), /调用策略/)

  const release = Promise.withResolvers()
  f.flags.beforeClose = () => release.promise
  try {
    assert.deepEqual(await f.web.saveServer({revision: before.revision, mode: 'edit',
      server: {...base, url: 'https://fixture.example/replacement'}}), {revision: 2})
    assert.equal(f.web.getServer({id: 'alpha', section: 'connection'}).revision, 2)
    assert.throws(() => f.web.getToolSchema({id: 'alpha', name: 'read'}), wbError('TOOL_NOT_FOUND'))
    assert.ok(f.web.getServer({id: 'alpha', section: 'tools'}).detail.rows.every(tool => !tool.writable))
    await assert.rejects(f.web.setToolPolicy({id: 'alpha', revision: 2, name: 'read', enabled: false, requireApproval: true}), wbError('TOOL_NOT_FOUND'))
    await assert.rejects(f.web.setServerEnabled({id: 'alpha', revision: before.revision, enabled: false}), wbError('REVISION_CONFLICT'))
  } finally { release.resolve() }
  await f.runtime.reconcile()
  assert.equal(f.web.getServer({id: 'alpha', section: 'tools'}).detail.rows[0].writable, true)
  await f.web.setToolPolicy({id: 'alpha', revision: 2, name: 'read', enabled: false, requireApproval: false})
  const tool = f.web.getServer({id: 'alpha', section: 'tools'}).detail.rows[0]
  assert.deepEqual(tool, {name: 'read', description: 'Read via [已隐藏]', enabled: false, requireApproval: false, writable: true, stamp: null})
  assert.equal(f.web.getToolSchema({id: 'alpha', name: 'read'}).name, 'read', 'tool policy does not remove a discovered schema')

  const reloaded = await f.controller.actions.viewSettings(scope, {value: {serverId: 'alpha'}})
  assert.match(JSON.stringify(reloaded.patch), /停用服务器/)
  await f.controller.actions.toggleServer(scope, {value: {serverId: 'alpha', revision: 3}})
  assert.equal(f.web.directory().revision, 4)
  assert.equal(f.web.directory().servers[0].status, 'disabled')
  assert.throws(() => f.web.getToolSchema({id: 'alpha', name: 'read'}), wbError('TOOL_NOT_FOUND'))
  f.flags.active = false
  f.projections.length = 0
  assert.equal(f.web.directory().active, false)
  assert.deepEqual(f.projections, [])
  f.flags.active = true
  f.flags.autoConnect = false
  assert.equal(f.web.directory().autoConnect, false)
  assert.deepEqual(f.web.getServer({id: 'alpha', section: 'tools'}).detail, {rows: [], total: 0})
  assert.equal(f.calls.network, 0)
})
