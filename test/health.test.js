import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp, rm, readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createHealthWatcher} from '../lib/health.js'

async function watch(t, options = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'local-mcp-health-'))
  t.after(() => rm(dir, {recursive: true, force: true}))
  const calls = {connect: [], disable: []}
  let summary = {...(options.summary ?? {})}
  const flags = {active: true}
  const watcher = createHealthWatcher({
    dataDir: dir,
    isActive: () => flags.active,
    servers: () => [{id: 'alpha', enabled: true}, {id: 'beta', enabled: false}],
    project: spec => ({[spec.serverId]: summary[spec.serverId] ?? {status: 'disconnected'}}),
    connect: id => { calls.connect.push(id) },
    onDisable: id => { calls.disable.push(id) },
  })
  await watcher.ready()
  return {dir, watcher, calls, summary, flags,
    set: async patch => watcher.apply({enabled: true, intervalMinutes: 5, ...options.defaults, ...patch})}
}

test('health watcher is off by default and reports sanitized status', async t => {
  const f = await watch(t)
  const status = await f.set({enabled: false})
  assert.equal(status.enabled, false)
  assert.equal(status.intervalMinutes, 5)
  assert.deepEqual(status.log, [])
  const raw = JSON.parse(await readFile(join(f.dir, 'health.json'), 'utf8'))
  assert.equal(raw.version, 1)
})

test('faulted servers reconnect and recover, transitions are recorded and persisted', async t => {
  const f = await watch(t)
  f.summary.alpha = {status: 'error', error: {code: 'auth-rejected', message: 'x'}}
  await f.set({enabled: true})
  await f.watcher.tick()
  assert.deepEqual(f.calls.connect, ['alpha'])
  const afterFault = await f.set({})
  assert.equal(afterFault.perServer.alpha.lastKind, 'fault')
  assert.equal(afterFault.perServer.alpha.faults, 1)
  assert.match(afterFault.log[0].kind, /fault/)
  // Recovery: connected view flips the ring to recovered and resets faults.
  f.summary.alpha = {status: 'connected'}
  await f.watcher.tick()
  const afterRecovery = await f.set({})
  assert.deepEqual(f.calls.connect, ['alpha'])
  assert.equal(afterRecovery.perServer.alpha.lastKind, 'recovered')
  assert.equal(afterRecovery.perServer.alpha.faults, 0)
  const raw = JSON.parse(await readFile(join(f.dir, 'health.json'), 'utf8'))
  assert.equal(raw.log.some(row => row.kind === 'recovered'), true)
})

test('connecting servers are skipped and disabled servers never checked', async t => {
  const f = await watch(t)
  f.summary.alpha = {status: 'connecting'}
  await f.set({enabled: true})
  await f.watcher.tick()
  assert.deepEqual(f.calls.connect, [])
})

test('auto-disable fires through the callback after the fault threshold', async t => {
  const f = await watch(t, {defaults: {autoDisableAfterFaults: 2}, summary: {alpha: {status: 'error'}}})
  await f.set({enabled: true})
  await f.watcher.tick()
  assert.deepEqual(f.calls.disable, [])
  await f.watcher.tick()
  assert.deepEqual(f.calls.disable, ['alpha'])
  const status = await f.set({})
  assert.equal(status.perServer.alpha.lastKind, 'auto-disabled')
  assert.equal(status.perServer.alpha.faults, 2)
})

test('inactive runtime and disposed watcher are inert', async t => {
  const f = await watch(t)
  f.flags.active = false
  await f.set({enabled: true})
  await f.watcher.tick()
  assert.deepEqual(f.calls.connect, [])
  f.flags.active = true
  f.watcher.dispose()
  await f.watcher.tick()
  assert.deepEqual(f.calls.connect, [])
})

test('apply clamps interval and threshold bounds', async t => {
  const f = await watch(t)
  const status = await f.set({intervalMinutes: 0, autoDisableAfterFaults: 99})
  assert.equal(status.intervalMinutes, 1)
  assert.equal(status.autoDisableAfterFaults, 10)
})
