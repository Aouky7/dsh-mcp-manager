import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createController } from '../lib/controller.js'
import { StateStore, normalizeServer } from '../lib/store.js'

const id = 'fixture'
const name = 'sample_tool'

test('a replaced tool cannot inherit an in-flight Web approval change at the atomic commit point', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'mcp-workbench-generation-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const path = join(dir, 'servers.json')
  const store = new StateStore(path)
  await store.load()
  await store.update(0, state => state.servers.push(normalizeServer({ id, name: 'Synthetic server',
    url: 'https://example.invalid/mcp', enabled: true, requireApproval: true,
  })))
  let stamp = 'catalog-alpha', reconnectBeforeRename = false, requests = 0
  const baseline = await readFile(path, 'utf8')
  const update = store.update.bind(store)
  store.update = (rev, mutate, beforeCommit) => update(rev, mutate, () => {
    if (reconnectBeforeRename) stamp = 'catalog-beta'
    beforeCommit?.()
  })
  const runtime = {
    async connect() { requests++ }, async refresh() { requests++ }, async reconcile() {},
    hasDiscoveredTool: (_id, tool) => tool === name,
    discoveredToolStamps: () => new Map([[name, stamp]]), currentToolStamp: () => stamp,
    project: () => ({ [id]: { status: 'connected', counts: { tools: 1, enabledTools: 1 },
      tools: [{ name, description: 'Synthetic definition', inputSchema: { type: 'object' } }],
    } }),
  }
  const controller = createController(store, runtime)
  t.after(() => controller.dispose())
  const { web } = controller
  const review = () => web.getServer({ id, section: 'tools' }).detail.rows[0]
  assert.equal(review().stamp, 'catalog-alpha')
  reconnectBeforeRename = true
  await assert.rejects(web.setToolPolicy({ id, name, revision: 1, stamp: 'catalog-alpha', enabled: true, requireApproval: false }), { code: 'TOOL_CHANGED' })
  assert.deepEqual(await readdir(dir), ['servers.json'])
  assert.equal(await readFile(path, 'utf8'), baseline)
  assert.equal(store.snapshot().revision, 1)
  assert.equal(review().requireApproval, true)
  assert.throws(() => web.getToolSchema({ id, name, stamp: 'catalog-alpha' }), { code: 'TOOL_CHANGED' })
  assert.deepEqual(JSON.parse(web.getToolSchema({ id, name, stamp: 'catalog-beta' }).schemaJson), { type: 'object' })
  reconnectBeforeRename = false
  assert.deepEqual(await web.setToolPolicy({ id, name, revision: 1, stamp: 'catalog-beta', enabled: true, requireApproval: true }), { revision: 2 })
  for (const invoke of [web.connect, web.refresh]) {
    await assert.rejects(invoke({ id, revision: 1 }), { code: 'REVISION_CONFLICT' })
  }
  assert.equal(requests, 0)
  assert.deepEqual(await web.connect({ id, revision: 2 }), { revision: 2, accepted: true })
  assert.equal(requests, 1)
  if (process.platform !== 'win32') assert.equal((await stat(path)).mode & 0o777, 0o600)
})
