import { createHash, randomUUID } from 'node:crypto'
import { renameSync } from 'node:fs'
import { mkdir, open, rm } from 'node:fs/promises'
import { join } from 'node:path'

const digest = value => createHash('sha256').update(value).digest('hex')
const isDigest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
const MAX_TARGETS = 64, MAX_TOOLS = 1000, MAX_BYTES = 10 * 1024 * 1024
const ordered = (_key, value) => value && typeof value === 'object' && !Array.isArray(value)
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value

export function toolFingerprint(tool) {
  return digest(JSON.stringify([tool.name, tool.description ?? '', tool.inputSchema,
    tool.outputSchema, tool.annotations, tool.execution?.taskSupport], ordered))
}

export function toolIdentity(rawName) { return digest(rawName) }

export function toolTarget(server) {
  // A token rotation or timeout change is not a new trust decision. A new
  // endpoint or launch program is; the server namespace is always part of it.
  const address = server.transport === 'stdio' ? [server.command, server.args ?? [], server.cwd || ''] : [new URL(server.url).href]
  return digest(JSON.stringify([server.id, server.transport, address]))
}

export function toolHint(annotations) {
  if (annotations?.destructiveHint === true) return 'destructive'
  if (annotations?.readOnlyHint === true) return 'read-only'
  return undefined
}

async function load(path) {
  let fd
  try { fd = await open(path, 'r') }
  catch (error) { if (error.code === 'ENOENT') return new Map(); throw error }
  try {
    if ((await fd.stat()).size > MAX_BYTES) throw Error('Tool review ledger too large.')
    const file = JSON.parse(await fd.readFile('utf8'))
    if (file?.version !== 1 || !Array.isArray(file.targets) || file.targets.length > MAX_TARGETS) throw Error('Invalid review ledger.')
    const rows = new Map()
    for (const row of file.targets) {
      if (!Array.isArray(row) || !isDigest(row[0]) || rows.has(row[0]) || !Array.isArray(row[1]) || row[1].length > MAX_TOOLS) throw Error('Invalid target.')
      const tools = new Map()
      for (const pair of row[1]) {
        if (!Array.isArray(pair) || !isDigest(pair[0]) || !isDigest(pair[1]) || tools.has(pair[0])) throw Error('Invalid digest.')
        tools.set(pair[0], pair[1])
      }
      rows.set(row[0], tools)
    }
    return rows
  } finally { await fd.close() }
}

// This ledger holds hashes only. First discovery establishes the baseline;
// a later definition cannot overwrite it without a current, explicit review.
export function createToolTrust({dataDir, logger} = {}) {
  const path = dataDir ? join(dataDir, 'tool-trust.json') : null
  let rows = new Map(), queue = Promise.resolve(), damaged = false, warned = false
  const warn = () => {
    if (!warned) logger?.warn?.('MCP tool trust ledger unavailable; new definitions need review.')
    warned = true
  }
  const loaded = path ? load(path).then(value => { rows = value }, () => { damaged = true; warn() }) : Promise.resolve()
  const enqueue = operation => {
    const task = queue.then(async () => { await loaded; return operation() })
    queue = task.catch(() => {})
    return task
  }
  const save = async (target, tools, check) => {
    const next = new Map(rows).set(target, tools)
    if (!path) { check?.(); rows = next; return }
    await mkdir(dataDir, {recursive: true, mode: 0o700})
    const file = `${path}.${randomUUID()}.tmp`
    const entries = [...next].map(([key, inner]) => [key, [...inner]])
    let moved = false
    try {
      const fd = await open(file, 'wx', 0o600)
      try { await fd.writeFile(JSON.stringify({version: 1, targets: entries}) + '\n') }
      finally { await fd.close() }
      check?.()
      renameSync(file, path)
      rows = next
      moved = true
    } finally { if (!moved) await rm(file, {force: true}).catch(() => {}) }
  }
  return Object.freeze({
    isAccepted: (target, name, signature) => rows.get(target)?.get(name) === signature,
    observe(target, definitions, assertCurrent) {
      return enqueue(async () => {
        if (damaged || rows.has(target) || rows.size >= MAX_TARGETS) return
        try { await save(target, new Map(definitions), assertCurrent) }
        catch { warn() }
      })
    },
    accept(target, name, signature, assertCurrent) {
      return enqueue(async () => {
        assertCurrent()
        if (damaged || (!rows.has(target) && rows.size >= MAX_TARGETS)) throw Error('Tool trust storage unavailable.')
        const tools = new Map(rows.get(target))
        if (!tools.has(name) && tools.size >= MAX_TOOLS) throw Error('Tool trust capacity reached.')
        if (tools.get(name) !== signature) await save(target, tools.set(name, signature), assertCurrent)
      })
    },
  })
}
