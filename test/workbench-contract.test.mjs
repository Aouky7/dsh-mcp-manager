import test from 'node:test'
import assert from 'node:assert/strict'
import { Context } from '@deepseek-ai/cordis'
import { z } from 'zod'
import { McpWebError } from '../lib/web.js'
import { mountWorkbench } from '../lib/workbench-host.js'
import { createContract, METHODS, NAMESPACE, PACKAGE } from '../src/workbench/contract.js'

const { host, client } = createContract(z)
const endpoint = Object.fromEntries(host.invocations.map(part => [part.method, part]))
const input = method => endpoint[method].parameters[0].codec.create()

const directoryRow = { id: 'test', name: 'Fixture', transport: 'streamable-http', enabled: true, status: 'connected',
  error: null, lastCheck: { at: 42, durationMs: 17, ok: true }, counts: { tools: 3, enabledTools: 2 }, refreshing: false, tags: [] }
const directoryData = { revision: 3, active: true, autoConnect: true, servers: [directoryRow] }
const reply = data => ({ ok: true, data })

test('the workbench uses the original package identity and independent wire namespace', () => {
  assert.equal(PACKAGE, 'local-mcp-manager')
  assert.equal(host.package, client.package)
  assert.equal(host.invocations, client.descriptors)
  assert.equal(host.face, 'host')
  assert.deepEqual(Object.keys(endpoint), METHODS)
  // overview, aggregate and healthStatus take no input; every other method has
  // an input and a reply codec.
  const inputless = new Set(['overview', 'aggregate', 'healthStatus'])
  assert.equal(host.schemas.length, (METHODS.length - inputless.size) * 2 + inputless.size)
  for (const method of METHODS) {
    const d = endpoint[method]
    assert.equal(d.id, `${PACKAGE}#${NAMESPACE}/${method}`)
    assert.equal(d.parameters.length, inputless.has(method) ? 0 : 1)
    assert.ok(d.result.jsonSchema)
    if (d.parameters.length) assert.ok(d.parameters[0].codec.jsonSchema)
  }
})

test('directory and detail responses disallow accidental large or sensitive fields', () => {
  assert.deepEqual(endpoint.overview.result.encode(reply(directoryData)), reply(directoryData))
  for (const extra of [{ url: 'https://example.invalid/mcp' }, { headers: [] }, { tools: [] }]) {
    assert.throws(() => endpoint.overview.result.encode(reply({ ...directoryData, servers: [{ ...directoryRow, ...extra }] })))
  }
  const config = { revision: 3, server: { ...directoryRow, requireApproval: true }, section: 'config', detail: {
    url: 'https://example.invalid/mcp', command: '', args: [], cwd: '', timeoutMs: 60000,
    headers: [{ name: 'X-Mode', hasValue: true }], env: [],
  } }
  assert.deepEqual(endpoint.getServer.result.decode(reply(config)), reply(config))
  assert.throws(() => endpoint.getServer.result.decode(reply({ ...config, detail: { ...config.detail,
    headers: [{ name: 'X-Mode', hasValue: true, credentialRef: 'SYNTHETIC' }],
  } })))
  const activity = { ...config, section: 'activity', detail: { stats: { calls: 0, failures: 0, active: 0 }, history: [] } }
  assert.deepEqual(endpoint.getServer.result.decode(reply(activity)), reply(activity))
  assert.equal(input('getServer').safeParse({ id: 'test', section: 'unknown' }).success, false)
  assert.throws(() => endpoint.getToolSchema.result.encode(reply({ name: 'tool', schemaJson: 'a'.repeat(16001), truncated: false })))
})

test('structured writes preserve only allowed fields and enforce revision and confirmation policy types', () => {
  const request = { revision: 2, mode: 'edit', server: { id: 'test', name: 'Fixture', transport: 'stdio', command: 'fixture',
    enabled: false, requireApproval: true, timeoutMs: 60000, args: [], headers: [], env: [{ name: 'MODE', keep: true }] } }
  const save = input('saveServer')
  assert.deepEqual(save.parse(request), request)
  assert.equal(save.safeParse({ ...request, revision: '2' }).success, false)
  assert.equal(save.safeParse({ ...request, server: { ...request.server, argsText: '[]' } }).success, false)
  assert.equal(save.safeParse({ ...request, server: { ...request.server, env: [{ name: 'MODE', credentialRef: 'REF' }] } }).success, false)
  assert.equal(input('setToolPolicy').safeParse({ id: 'test', revision: 2, name: 'read', enabled: true, requireApproval: 'false' }).success, false)
  assert.deepEqual(endpoint.connect.result.decode(reply({ revision: 3, accepted: true })), reply({ revision: 3, accepted: true }))
})

test('optional Host adapter checks actual owner context for every method and withdraws on disposal', async () => {
  const ctx = new Context()
  const reached = []
  const fakeRegistry = ctx.provide('typert', { register: value => { assert.equal(value.package, PACKAGE) } })
  const fiber = ctx.plugin({ apply: child => mountWorkbench(child, {
    directory() { reached.push('directory'); return directoryData },
    saveServer() { throw new McpWebError('REVISION_CONFLICT') },
    async getServer() { throw Error('synthetic error detail must not leave the Host') },
  }) })
  try {
    await fiber
    const as = invocation => ctx.extend({ invocation }).get(NAMESPACE)
    for (const other of [as(undefined), as({ peer: { principal: { kind: 'guest' } } })]) {
      for (const method of METHODS) assert.equal((await other[method]()).code, 'FORBIDDEN', method)
    }
    assert.deepEqual(reached, [])
    const owner = as({ peer: { principal: { kind: 'owner' } } })
    assert.deepEqual(await owner.overview(), reply(directoryData))
    assert.equal((await owner.saveServer({})).code, 'REVISION_CONFLICT')
    const failure = await owner.getServer({})
    assert.equal(failure.code, 'INTERNAL')
    assert.ok(!failure.message.includes('synthetic error detail'))
    assert.deepEqual(reached, ['directory'])
  } finally {
    await fiber.dispose()
    await fakeRegistry()
  }
  assert.equal(ctx.get(NAMESPACE), undefined)
})
