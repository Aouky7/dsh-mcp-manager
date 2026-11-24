import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createToolTrust, toolFingerprint, toolIdentity, toolTarget} from '../lib/tool-trust.js'
import {formatToolResult} from '../lib/tool-preview.js'

const server = {id: 'fixture', transport: 'streamable-http', url: 'https://example.invalid/mcp'}
const rawName = 'fixture_tool'
const definition = {name: rawName, description: 'Original description', inputSchema: {type: 'object', properties: {x: {type: 'string'}}}}
const original = toolFingerprint(definition)
const changed = toolFingerprint({...definition, description: 'Updated description'})
const id = toolIdentity(rawName), target = toolTarget(server)
const makeDir = async t => {
  const dir = await mkdtemp(join(tmpdir(), 'tool-review-fixture-'))
  t.after(() => rm(dir, {recursive: true, force: true}))
  return dir
}

test('tool review uses stable schema ordering and a per-connection target', () => {
  assert.equal(original, toolFingerprint({...definition, inputSchema: {properties: {x: {type: 'string'}}, type: 'object'}}))
  assert.notEqual(original, changed)
  assert.notEqual(original, toolFingerprint({...definition, annotations: {destructiveHint: true}}))
  assert.notEqual(target, toolTarget({...server, url: 'https://other.invalid/mcp'}))
})

test('changed and new tools stay pending across restart; persistence contains only hashes', async t => {
  const dataDir = await makeDir(t)
  const extra = toolIdentity('other_fixture')
  const first = createToolTrust({dataDir})
  await first.observe(target, [[id, original]])
  await first.observe(target, [[id, changed], [extra, changed]])
  assert.equal(first.isAccepted(target, id, original), true)
  assert.equal(first.isAccepted(target, extra, changed), false)
  const reloaded = createToolTrust({dataDir})
  await reloaded.observe(target, [[id, changed]])
  assert.equal(reloaded.isAccepted(target, id, changed), false)
  const path = join(dataDir, 'tool-trust.json')
  const before = await readFile(path, 'utf8')
  assert.doesNotMatch(before, /fixture_tool|example\.invalid|description/)
  let checks = 0
  await assert.rejects(reloaded.accept(target, id, changed, () => { if (++checks === 2) throw Error('stale') }), /stale/)
  assert.equal(await readFile(path, 'utf8'), before)
  await reloaded.accept(target, id, changed, () => {})
  const last = createToolTrust({dataDir})
  await last.observe(target, [[id, original]])
  assert.equal(last.isAccepted(target, id, changed), true)
  assert.equal(last.isAccepted(target, id, original), false)
})

test('a damaged trust file blocks registration admission and stays untouched', async t => {
  const dataDir = await makeDir(t)
  const path = join(dataDir, 'tool-trust.json')
  await writeFile(path, 'synthetic unfinished write')
  const auth = createToolTrust({dataDir})
  await auth.observe(target, [[id, original]])
  assert.equal(auth.isAccepted(target, id, original), false)
  await assert.rejects(auth.accept(target, id, original, () => {}), /storage/)
  assert.equal(await readFile(path, 'utf8'), 'synthetic unfinished write')
})

test('structured preview uses a bounded display and redacts before truncating', () => {
  const redact = value => value.replaceAll('fixture-value', '[hidden]')
  const result = formatToolResult({structuredContent: {'fixture-value': ['fixture-value']}, content: [{type: 'text', text: 'fallback'}]}, redact)
  assert.equal(result.structured, true)
  assert.deepEqual(JSON.parse(result.text), {'[hidden]': ['[hidden]']})
  const long = formatToolResult({content: [{type: 'text', text: '😊'.repeat(10)}]}, redact, 7)
  assert.deepEqual(long, {text: '😊😊😊', truncated: true})
})
