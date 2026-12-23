import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp, readFile, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {apply} from '../lib/index.js'
import {createController} from '../lib/controller.js'
import {createVault} from '../lib/credentials.js'
import {StateStore} from '../lib/store.js'

const server = (changes = {}) => ({
  id: 'sample', name: 'Sample', transport: 'streamable-http', url: 'https://example.test/mcp',
  enabled: true, requireApproval: true, timeoutMs: 60000, headers: [], env: [], ...changes,
})
const save = (revision, mode, changes) => ({revision, mode, server: server(changes)})
const expectError = (operation, code) => assert.rejects(operation, {name: 'McpWebError', code})

async function temporary(t) {
  const dir = await mkdtemp(join(tmpdir(), 'local-mcp-web-'))
  t.after(() => rm(dir, {recursive: true, force: true}))
  return dir
}

async function fixture(t) {
  const store = new StateStore(join(await temporary(t), 'servers.json'))
  await store.load()
  const secrets = new Map(), events = [], discovered = new Set()
  const controls = {active: true, autoConnect: true, tools: []}
  const vault = createVault(() => ({
    async set(ref, value) {
      events.push({kind: 'put', ref})
      if (controls.failValue === value) throw Error('fake provider details')
      secrets.set(ref, value)
    },
    async unset(ref) {
      events.push({kind: 'drop', ref})
      await controls.beforeDrop?.(ref)
      secrets.delete(ref)
    },
  }))
  const runtime = {
    project: () => Object.fromEntries(store.snapshot().servers.map(row => [row.id, {
      status: 'connected', tools: controls.tools,
    }])),
    hasDiscoveredTool: (id, name) => discovered.has(`${id}/${name}`),
    reconcile: () => events.push({kind: 'reconcile', state: store.snapshot()}),
    connect: id => { events.push({kind: 'connect', id}); return controls.connection },
    refresh: id => { events.push({kind: 'refresh', id}); return controls.connection },
  }
  const controller = createController(store, runtime, {
    vault, isActive: () => controls.active, autoConnect: () => controls.autoConnect,
  })
  t.after(() => controller.dispose())
  return {controller, web: controller.web, store, secrets, events, controls, discovered}
}

const reconcileStates = fixture => fixture.events.filter(event => event.kind === 'reconcile').map(event => event.state)

test('Web persistence reconciles immediately and notifies native views from the same store', async t => {
  const f = await fixture(t)
  const scope = {sessionId: 'fixture'}
  const native = Promise.withResolvers()
  const timer = setTimeout(() => native.reject(new Error('native panel update timed out')), 2500)
  t.after(() => clearTimeout(timer))
  t.after(f.controller.panel.data(scope, value => {
    if (JSON.stringify(value).includes('Sample')) native.resolve(value)
  }))
  assert.equal(f.web.apiVersion, 1)
  assert.equal(Object.getOwnPropertyDescriptor(f.web, 'apiVersion').writable, false)
  assert.deepEqual(await f.web.saveServer(save(0, 'create')), {revision: 1})
  const onDisk = JSON.parse(await readFile(f.store.path, 'utf8'))
  assert.deepEqual(reconcileStates(f), [onDisk])
  assert.equal(onDisk.servers[0].enabled, true)
  assert.match(JSON.stringify(await native.promise), /Sample/)

  assert.deepEqual(await f.web.setServerEnabled({id: 'sample', revision: 1, enabled: false}), {revision: 2})
  assert.equal(reconcileStates(f).at(-1).servers[0].enabled, false)
  assert.equal(f.web.overview().servers[0].view.status, 'disabled')
  assert.deepEqual(await f.web.removeServer({id: 'sample', revision: 2}), {revision: 3})
  assert.deepEqual(reconcileStates(f).at(-1), {version: 1, revision: 3, servers: []})
  assert.deepEqual(f.web.overview(), {revision: 3, autoConnect: true, active: true, servers: []})
})

test('connect/refresh acknowledge accepted work, but report unavailable branches without dispatch', async t => {
  const f = await fixture(t)
  await f.web.saveServer(save(0, 'create'))
  f.controls.autoConnect = false
  assert.equal(f.web.overview().autoConnect, false)
  assert.equal(f.web.overview().servers[0].view.status, 'disabled')
  await expectError(f.web.connect({id: 'sample'}), 'AUTO_CONNECT_DISABLED')
  await expectError(f.web.refresh({id: 'sample'}), 'AUTO_CONNECT_DISABLED')
  f.controls.autoConnect = true
  f.controls.active = false
  assert.equal(f.web.overview().active, false)
  await expectError(f.web.connect({id: 'sample'}), 'RUNTIME_NOT_READY')
  await expectError(f.web.refresh({id: 'sample'}), 'RUNTIME_NOT_READY')
  f.controls.active = true
  await f.web.setServerEnabled({id: 'sample', revision: 1, enabled: false})
  await expectError(f.web.connect({id: 'sample'}), 'SERVER_DISABLED')
  await expectError(f.web.refresh({id: 'sample'}), 'SERVER_DISABLED')
  assert.ok(f.events.every(event => event.kind === 'reconcile'))
  await f.web.setServerEnabled({id: 'sample', revision: 2, enabled: true})
  const inFlight = Promise.withResolvers()
  f.controls.connection = inFlight.promise
  assert.deepEqual(await f.web.connect({id: 'sample'}), {revision: 3, accepted: true})
  assert.deepEqual(await f.web.refresh({id: 'sample'}), {revision: 3, accepted: true})
  assert.deepEqual(f.events.slice(-2), [{kind: 'connect', id: 'sample'}, {kind: 'refresh', id: 'sample'}])
  inFlight.resolve()
})

test('creates and edits are distinct; CAS conflict does not write a second credential', async t => {
  const f = await fixture(t)
  await expectError(f.web.saveServer(save(0, 'edit')), 'SERVER_NOT_FOUND')
  const results = await Promise.allSettled([
    f.web.saveServer(save(0, 'create', {headers: [{name: 'x-api-key', value: 'fixture-one'}]})),
    f.web.saveServer(save(0, 'create', {id: 'another', headers: [{name: 'x-api-key', value: 'fixture-two'}]})),
  ])
  assert.deepEqual(results[0], {status: 'fulfilled', value: {revision: 1}})
  assert.equal(results[1].status, 'rejected')
  assert.equal(results[1].reason.name, 'McpWebError')
  assert.equal(results[1].reason.code, 'REVISION_CONFLICT')
  assert.equal(f.events.filter(event => event.kind === 'put').length, 1)
  assert.equal(reconcileStates(f).length, 1)
  await expectError(f.web.saveServer(save(1, 'create')), 'SERVER_EXISTS')
  await expectError(f.web.setServerEnabled({id: 'sample', revision: 0, enabled: false}), 'REVISION_CONFLICT')
})

test('revision reply comes from the exact commit even if later writes finish during cleanup', {timeout: 4000}, async t => {
  const f = await fixture(t)
  await f.web.saveServer(save(0, 'create', {headers: [{name: 'x-api-key', value: 'fixture-first'}]}))
  const cleanup = Promise.withResolvers(), release = Promise.withResolvers()
  f.controls.beforeDrop = ref => { cleanup.resolve(ref); return release.promise }
  const first = f.web.saveServer(save(1, 'edit', {}))
  try {
    assert.equal(await cleanup.promise, [...f.secrets.keys()][0])
    assert.deepEqual(await f.web.setServerEnabled({id: 'sample', revision: 2, enabled: false}), {revision: 3})
  } finally { release.resolve() }
  assert.deepEqual(await first, {revision: 2})
})

test('keep preserves legacy values and prefixes; explicit replacements vault and clear values', async t => {
  const f = await fixture(t)
  await f.store.update(0, state => state.servers.push(server({headers: [
    {name: 'Authorization', credentialRef: 'FAMILY_KEY', prefix: 'FixturePrefix '},
    {name: 'x-region', value: 'old-region-fixture'},
  ]})))
  const fresh = 'full fixture replacement'
  const overview = f.web.overview().servers[0]
  assert.deepEqual(overview.headers, [{name: 'Authorization', hasValue: true}, {name: 'x-region', hasValue: true}])
  assert.doesNotMatch(JSON.stringify(overview), /credentialRef|FAMILY_KEY|FixturePrefix|old-region-fixture/)
  await expectError(f.web.saveServer(save(1, 'edit', {headers: [{name: 'X-Unknown', keep: true}]})), 'PAIR_NOT_FOUND')
  await f.web.saveServer(save(1, 'edit', {headers: [{name: 'Authorization', keep: true}, {name: 'x-region', keep: true}]}))
  assert.deepEqual(f.store.snapshot().servers[0].headers, [
    {name: 'Authorization', credentialRef: 'FAMILY_KEY', prefix: 'FixturePrefix '},
    {name: 'x-region', value: 'old-region-fixture'},
  ])
  assert.equal(f.secrets.size, 0, 'keeping existing values does not create a new reference')
  await f.web.saveServer(save(2, 'edit', {headers: [{name: 'Authorization', value: fresh}, {name: 'x-region', value: ''}],
    env: [{name: 'FIXTURE_REGION', value: 'fixture-zone'}]}))
  const config = f.store.snapshot().servers[0], ref = config.headers[0].credentialRef
  assert.deepEqual(config.headers, [{name: 'Authorization', credentialRef: ref}, {name: 'x-region', value: ''}])
  assert.equal(f.secrets.get(ref), fresh)
  const envRef = config.env[0].credentialRef
  assert.equal(f.secrets.get(envRef), 'fixture-zone')
  assert.deepEqual(f.web.overview().servers[0].headers, [{name: 'Authorization', hasValue: true}, {name: 'x-region', hasValue: false}])
  assert.deepEqual(f.web.overview().servers[0].env, [{name: 'FIXTURE_REGION', hasValue: true}])
  assert.doesNotMatch(await readFile(f.store.path, 'utf8'), /full fixture replacement|fixture-zone/)
  await f.web.saveServer(save(3, 'edit', {headers: [{name: 'Authorization', value: 'next-fixture'}]}))
  assert.equal(f.secrets.has(ref), false)
  assert.equal(f.secrets.has(envRef), false)
  assert.deepEqual(f.events.slice(-3).map(event => event.kind), ['reconcile', 'drop', 'drop'])
  assert.equal(f.events.some(event => event.kind === 'drop' && event.ref === 'FAMILY_KEY'), false)
})

test('removing a server drops only managed credentials with no surviving references', async t => {
  const f = await fixture(t)
  await f.web.saveServer(save(0, 'create', {headers: [{name: 'x-api-key', value: 'shared-fixture'}]}))
  const headers = f.store.snapshot().servers[0].headers, ref = headers[0].credentialRef
  await f.store.update(1, state => state.servers.push(server({id: 'second', headers})))
  await f.web.removeServer({id: 'sample', revision: 2})
  assert.equal(f.secrets.get(ref), 'shared-fixture')
  await f.web.setServerEnabled({id: 'second', revision: 3, enabled: false})
  assert.equal(f.secrets.get(ref), 'shared-fixture')
  await f.web.removeServer({id: 'second', revision: 4})
  assert.equal(f.secrets.has(ref), false)
  assert.deepEqual(f.events.slice(-2).map(event => event.kind), ['reconcile', 'drop'])
})

test('invalid form shapes are rejected before any credential or runtime work', async t => {
  const f = await fixture(t)
  for (const input of [
    save(0, 'create', {enabled: 'true'}),
    save(0, 'create', {timeoutMs: '60000'}),
    save(0, 'create', {args: '[]'}),
    save(0, 'create', {argsText: '[]'}),
    save(0, 'create', {headersText: '[]'}),
    save(0, 'create', {envText: '[]'}),
    save(0, 'create', {headers: [{name: 'x-api-key', credentialRef: 'OLD_FIXTURE'}]}),
    save(0, 'create', {headers: [{name: 'x-api-key', prefix: 'Fixture ', value: 'new-fixture'}]}),
    save(0, 'create', {headers: [{name: 'x-api-key', keep: true, value: ''}]}),
    save(0, 'create', {headers: [{name: 'x-api-key', keep: false}]}),
    save(0, 'create', {headers: [{name: 'x-api-key', value: 'one'}, {name: 'X-API-KEY', value: 'two'}]}),
    save(0, 'create', {env: [{name: 'FIXTURE_OPTION', value: false}]}),
    {...save(0, 'create'), extraField: true},
  ]) await expectError(f.web.saveServer(input), 'INVALID_INPUT')
  assert.deepEqual(f.events, [])
  assert.equal(f.store.snapshot().revision, 0)
})

test('target edits refuse old kept values and reset tool policy, but timeout and equivalent URL do not', async t => {
  const f = await fixture(t)
  const keep = [{name: 'x-api-key', keep: true}], tools = {read: {enabled: false, requireApproval: false}}
  await f.store.update(0, state => state.servers.push(server({url: 'https://EXAMPLE.test:443/mcp',
    requireApproval: false, headers: [{name: 'x-api-key', credentialRef: 'FAMILY_KEY'}], tools})))
  await f.web.saveServer(save(1, 'edit', {name: 'Edited', headers: keep, timeoutMs: 2000, requireApproval: false}))
  const old = f.store.snapshot().servers[0]
  assert.equal(old.requireApproval, false)
  assert.deepEqual(old.tools, tools)
  for (const change of [{url: 'https://example.test/other'}, {transport: 'sse'}]) {
    await expectError(f.web.saveServer(save(2, 'edit', {...change, headers: keep})), 'TARGET_CHANGED_WITH_CREDENTIALS')
    assert.equal(f.store.snapshot().revision, 2)
  }
  const url = 'https://example.test/replacement'
  await f.web.saveServer(save(2, 'edit', {url, requireApproval: false, headers: [{name: 'x-api-key', value: 'fresh-fixture'}]}))
  const current = f.store.snapshot().servers[0]
  assert.equal(current.url, url)
  assert.equal(current.requireApproval, true)
  assert.deepEqual(current.tools, {})
  assert.equal(f.secrets.get(current.headers[0].credentialRef), 'fresh-fixture')
})

test('stdio command, arguments, and cwd are target identity for existing environment values', async t => {
  const f = await fixture(t)
  const stdio = {transport: 'stdio', command: 'helper', args: ['alpha', 'beta'], cwd: '/example',
    env: [{name: 'REGION', value: 'fixture-zone'}]}
  await f.store.update(0, state => state.servers.push(server(stdio)))
  for (const change of [{command: 'other-helper'}, {args: ['beta', 'alpha']}, {cwd: '/other'}]) {
    const draft = {...stdio, ...change, env: [{name: 'REGION', keep: true}]}
    await expectError(f.web.saveServer(save(1, 'edit', draft)), 'TARGET_CHANGED_WITH_CREDENTIALS')
  }
  await f.web.saveServer(save(1, 'edit', {...stdio, cwd: '/other', env: [{name: 'REGION', value: ''}]}))
  assert.deepEqual(f.store.snapshot().servers[0].env, [{name: 'REGION', value: ''}])
})

test('only tools discovered on the current connection accept strict Boolean policies', async t => {
  const f = await fixture(t)
  await f.web.saveServer(save(0, 'create'))
  const policy = {id: 'sample', revision: 1, name: 'read', enabled: false, requireApproval: false}
  f.controls.tools = [{name: 'read', description: 'Read a fixture', inputSchema: {type: 'object'}}]
  assert.deepEqual(f.web.overview().servers[0].view.tools, [{name: 'read', description: 'Read a fixture'}])
  await expectError(f.web.setToolPolicy(policy), 'TOOL_NOT_FOUND', 'stale view without a live discovery')
  f.discovered.add('sample/read')
  await expectError(f.web.setToolPolicy({...policy, name: 'missing'}), 'TOOL_NOT_FOUND')
  await expectError(f.web.setToolPolicy({...policy, enabled: 0}), 'INVALID_INPUT')
  await expectError(f.web.setToolPolicy({...policy, requireApproval: 'false'}), 'INVALID_INPUT')
  await expectError(f.web.setServerEnabled({id: 'sample', revision: 1, enabled: 0}), 'INVALID_INPUT')
  assert.deepEqual(await f.web.setToolPolicy(policy), {revision: 2})
  assert.deepEqual(reconcileStates(f).at(-1).servers[0].tools.read, {enabled: false, requireApproval: false})
  assert.deepEqual(await f.web.setToolPolicy({...policy, revision: 2, enabled: true}), {revision: 3})
})

test('staged credential writes roll back on vault and non-ambiguous persistence failures', async t => {
  const f = await fixture(t)
  await f.web.saveServer(save(0, 'create', {headers: [{name: 'x-api-key', value: 'surviving-fixture'}]}))
  const original = f.store.snapshot()
  f.controls.failValue = 'rejected-fixture'
  await expectError(f.web.saveServer(save(1, 'edit', {headers: [{name: 'x-api-key', value: 'staged-fixture'}],
    env: [{name: 'REGION', value: 'rejected-fixture'}]})), 'CREDENTIAL_WRITE_FAILED')
  assert.deepEqual(f.store.snapshot(), original)
  assert.deepEqual([...f.secrets.values()], ['surviving-fixture'])
  const update = f.store.update.bind(f.store), failure = Object.assign(Error('fixture write failure'), {code: 'EIO'})
  f.store.update = (rev, mutate) => update(rev, async state => { await mutate(state); throw failure })
  await assert.rejects(f.web.saveServer(save(1, 'edit', {headers: [{name: 'x-api-key', value: 'staged-again'}]})), error => error === failure)
  assert.deepEqual(f.store.snapshot(), original)
  assert.deepEqual([...f.secrets.values()], ['surviving-fixture'])
  assert.equal(reconcileStates(f).length, 1)
})

test('Cordis entry exports one service over native state and follows runtime readiness', async t => {
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = await temporary(t)
  const children = [], disposers = [], services = new Map()
  const on = (event, cb) => { if (event === 'dispose') disposers.push(cb); return () => {} }
  const ctx = {
    on, get: id => services.get(id),
    provide(id, service) { assert.equal(services.has(id), false); services.set(id, service) },
    inject(deps, callback) { children.push({deps, callback}) },
  }
  t.after(async () => {
    for (const dispose of disposers) await dispose()
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
  })
  await apply(ctx, {autoConnect: false})
  assert.equal(services.has('mcpManager'), false, 'DSH 0.3+ owns the mcpManager service key')
  const web = services.get('localMcpManager')
  assert.equal(web.apiVersion, 1)
  assert.equal(web.overview().active, false)
  await expectError(web.saveServer(save(0, 'create', {headers: [{name: 'x-api-key', value: 'fixture-only'}]})), 'VAULT_UNAVAILABLE')
  assert.equal(web.overview().revision, 0)
  await web.saveServer(save(0, 'create'))
  let panel
  children.find(row => row.deps.includes('dshGo')).callback({dshGo: {panel: (_, value) => { panel = value }}})
  const scope = {sessionId: 'native'}
  await panel.actions.viewSettings(scope, {value: {serverId: 'sample'}})
  await panel.actions.toggleServer(scope, {value: {serverId: 'sample', revision: 1}})
  assert.equal(web.overview().revision, 2)
  assert.equal(web.overview().servers[0].enabled, false)
  children.find(row => row.deps.includes('tools')).callback({
    on, get: ctx.get, tools: {guard: () => () => {}, register: () => assert.fail('total switch disabled')},
  })
  assert.equal(web.overview().active, true)
  assert.equal(services.get('localMcpManager'), web)
  await expectError(web.connect({id: 'sample'}), 'AUTO_CONNECT_DISABLED')
})
