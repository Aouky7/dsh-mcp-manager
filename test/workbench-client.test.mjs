import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import React from 'react'
import { z } from 'zod'
import { PACKAGE, NAMESPACE, PANEL_ID } from '../src/workbench/contract.js'

const engine = process.env.TEST_DSH_BIN
const runWithEngine = { skip: !engine && 'Set TEST_DSH_BIN to the real DSH lib/bin.js.', timeout: 10_000 }
const data = { revision: 4, active: true, autoConnect: true, servers: [] }

async function start(options = {}) {
  const resolve = createRequire(engine)
  const load = name => import(pathToFileURL(resolve.resolve(name)).href)
  const { Context } = await load('@deepseek-ai/cordis')
  const typert = await load('@deepseek-ai/dsh-typert-registry/client')
  const gateway = await load('@deepseek-ai/dsh-api-gateway/client')
  const ctx = new Context()
  const calls = [], disposers = [], seats = new Map(), dict = new Map()
  const dispose = async () => { for (const fn of disposers.splice(0).reverse()) await fn() }
  try {
    disposers.push(ctx.provide('connection', { interactions: 'none', isLoopback: true, rpc: {
      open() {},
      async call(path, endpoint, wire) {
        const input = JSON.parse(JSON.stringify(wire))
        calls.push([path, endpoint, input])
        const method = endpoint.split('/')[1]
        if (method === 'overview') return { ok: true, value: { ok: true, data } }
        if (method === 'setServerEnabled') return { ok: true, value: { ok: true, data: { revision: 5 } } }
        if (method === 'removeServer') return { ok: true, value: { ok: false, code: 'REVISION_CONFLICT', message: '配置已更新' } }
        return { ok: false, error: { code: 'remote-access/denied', message: 'Fixture rejection' } }
      },
    } }))
    disposers.push(ctx.provide('slots', {
      inject: (_name, register) => register(),
      register(options, component) {
        seats.set(options.name, { options, component })
        return () => { seats.delete(options.name) }
      },
    }))
    disposers.push(ctx.provide('locale', {
      register(name, languages) { dict.set(name, languages); return () => dict.delete(name) },
      bind: name => key => dict.get(name)?.zh[key] ?? key,
    }))
    disposers.push(ctx.provide('layout', { selectPanel(id) { calls.push(['selectPanel', id]) } }))
    disposers.push(ctx.provide('remoteAccess', {
      whenAccess(action, callback) {
        assert.equal(action, `${NAMESPACE}/overview`)
        if (options.owner !== false) return ctx.effect(callback)
        return () => {}
      },
    }))
    for (const runtime of [typert, gateway]) {
      const fiber = ctx.plugin(runtime)
      disposers.push(fiber.dispose)
      await fiber
    }
    assert.equal(ctx.get(`remote.${NAMESPACE}`), undefined)
    let definition
    vm.runInNewContext(await readFile(new URL('../dist/workbench.js', import.meta.url), 'utf8'), {
      window: { __ModuleLoader__: { load(value) { definition = value } } }, URL, Intl, setTimeout, clearTimeout,
    })
    assert.equal(definition?.id, PACKAGE)
    const module = definition.factory(name => {
      if (name === 'react') return React
      if (name === 'zod' && !options.noCodec) return { z }
      throw Error('Test module dependency unavailable')
    })
    assert.deepEqual([...module.inject], ['slots', 'locale', 'remote'])
    const fiber = ctx.plugin(module)
    disposers.push(fiber.dispose)
    await fiber
    return { ctx, fiber, seats, calls, dispose }
  } catch (error) { await dispose(); throw error }
}

test('the generated module in the original package self-mounts and uses the actual DSH client proxy', runWithEngine, async () => {
  const f = await start()
  try {
    assert.equal(typeof f.ctx.get(`remote.${NAMESPACE}`)?.getServer, 'function')
    assert.deepEqual([...f.seats.keys()], ['sidebar.panellist', 'main', 'plugins.detail.actions'])
    assert.equal(f.seats.get('main').options.key, PANEL_ID)
    const open = f.seats.get('plugins.detail.actions').component
    assert.equal(open({ subject: { kind: 'bundle', pkg: { name: '@local/mcp-manager-web' } } }), null)
    const button = open({ subject: { kind: 'bundle', pkg: { name: PACKAGE } } })
    assert.equal(button.props.children, '打开管理面板')
    button.props.onClick()
    assert.deepEqual(f.calls.pop(), ['selectPanel', PANEL_ID])
    const api = f.seats.get('main').options.inject().api
    assert.deepEqual(await api.call('overview'), data)
    assert.deepEqual(f.calls[0], ['/api', `${NAMESPACE}/overview`, { args: {} }])
    const input = { id: 'fixture', revision: 4, enabled: false }
    assert.deepEqual(await api.call('setServerEnabled', input), { revision: 5 })
    assert.deepEqual(f.calls[1], ['/api', `${NAMESPACE}/setServerEnabled`, { args: { input } }])
    await assert.rejects(api.call('removeServer', { id: 'fixture', revision: 4 }), { code: 'REVISION_CONFLICT' })
    await assert.rejects(api.call('getToolSchema', { id: 'fixture', name: 'test' }), { code: 'FORBIDDEN' })
    await f.fiber.dispose()
    assert.equal(f.ctx.get(`remote.${NAMESPACE}`), undefined)
    assert.equal(f.seats.size, 0)
  } finally { await f.dispose() }
})

test('the optional client contribution does not park boot when it cannot mount', runWithEngine, async () => {
  const f = await start({ noCodec: true })
  try {
    assert.equal(f.ctx.get(`remote.${NAMESPACE}`), undefined)
    await assert.rejects(f.seats.get('main').options.inject().api.call('overview'), { code: 'UNAVAILABLE' })
    assert.deepEqual(f.calls, [])
  } finally { await f.dispose() }
})

test('unauthorized Web peers do not see management entries', runWithEngine, async () => {
  const f = await start({ owner: false })
  try { assert.equal(f.seats.size, 0); assert.deepEqual(f.calls, []) } finally { await f.dispose() }
})
