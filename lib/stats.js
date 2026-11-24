// Persistent tool-call ledger for fleet-wide trends. Side-car stats.json
// (0600, atomic replace), sibling of health.json; servers.json stays untouched.
// Privacy: entries carry tool name, timing and status category only — never
// arguments or result bodies, mirroring the in-memory activity views.
import {readFile, writeFile, mkdir} from 'node:fs/promises'
import {dirname, join} from 'node:path'
import {renameSync} from 'node:fs'
import {randomUUID} from 'node:crypto'

const LIMITS = {rawMax: 2000, daysMax: 30, toolsPerDay: 48, flushMs: 4000, topMax: 12, slowMax: 8, beatServers: 32, beatsPerServer: 12}

function dayKey(at) {
  const day = new Date(at)
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
}

function count(value) { return Number.isSafeInteger(value) && value >= 0 ? value : 0 }

function isEvent(event) {
  return event && typeof event === 'object'
    && typeof event.serverId === 'string' && event.serverId.length > 0 && event.serverId.length <= 64
    && typeof event.tool === 'string' && event.tool.length > 0 && event.tool.length <= 256
    && Number.isFinite(event.at) && event.at >= 0 && Number.isFinite(event.durationMs) && event.durationMs >= 0
    && (event.ok === true || (event.ok === false && typeof event.code === 'string' && event.code.length > 0))
}

function sanitizeDay(day) {
  const tools = {}
  const source = day?.tools && typeof day.tools === 'object' && !Array.isArray(day.tools) ? day.tools : {}
  for (const [tool, stat] of Object.entries(source).slice(0, LIMITS.toolsPerDay)) {
    if (typeof tool !== 'string' || !tool || tool.length > 256 || !stat || typeof stat !== 'object' || Array.isArray(stat)) continue
    tools[tool] = {calls: count(stat.calls), failures: count(stat.failures), durationMs: count(stat.durationMs), maxMs: count(stat.maxMs)}
  }
  return {calls: count(day?.calls), failures: count(day?.failures), durationMs: count(day?.durationMs), tools}
}

function sanitizeState(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  const days = {}
  const keys = source.days && typeof source.days === 'object' && !Array.isArray(source.days)
    ? Object.keys(source.days).filter(key => /^\d{4}-\d{2}-\d{2}$/.test(key)).sort().reverse().slice(0, LIMITS.daysMax) : []
  for (const key of keys) days[key] = sanitizeDay(source.days[key])
  const raw = Array.isArray(source.raw) ? source.raw.filter(isEvent).slice(0, LIMITS.rawMax) : []
  return {version: 1, days, raw}
}

export function createStatsLedger({dataDir, logger, flushMs = LIMITS.flushMs} = {}) {
  if (typeof dataDir !== 'string' || !dataDir) throw new Error('stats: dataDir required')
  const path = join(dataDir, 'stats.json')
  let state = {version: 1, days: {}, raw: []}
  let ready = false, disposed = false, pending = false, timer = null
  const queue = []
  const loaded = readFile(path, 'utf8').then(
    text => { state = sanitizeState(JSON.parse(text)); drain() },
    () => { drain() },
  )
  function drain() {
    ready = true
    for (const event of queue.splice(0, LIMITS.rawMax)) apply(event)
  }

  async function flush() {
    if (!pending) return
    pending = false
    const keys = Object.keys(state.days).sort().reverse()
    for (const key of keys.slice(LIMITS.daysMax)) delete state.days[key]
    if (state.raw.length > LIMITS.rawMax) state.raw.length = LIMITS.rawMax
    try {
      await mkdir(dirname(path), {recursive: true, mode: 0o700})
      const tmp = `${path}.${randomUUID()}.tmp`
      await writeFile(tmp, JSON.stringify(state) + '\n', {mode: 0o600})
      renameSync(tmp, path)
    } catch (error) {
      logger?.warn?.(`MCP stats not persisted: ${error?.code ?? 'unknown'}`)
    }
  }
  function schedule() {
    pending = true
    if (timer || disposed) return
    timer = setTimeout(() => { timer = null; void flush() }, flushMs)
    timer.unref?.()
  }

  function apply(event) {
    const at = Math.round(event.at), durationMs = Math.round(event.durationMs)
    const ok = event.ok === true
    state.raw.unshift({serverId: event.serverId, tool: event.tool, at, durationMs, ok, ...(ok ? {} : {code: String(event.code).slice(0, 64)})})
    if (state.raw.length > LIMITS.rawMax) state.raw.length = LIMITS.rawMax
    const day = state.days[dayKey(at)] ??= {calls: 0, failures: 0, durationMs: 0, maxMs: 0, tools: {}}
    day.calls++; if (!ok) day.failures++
    day.durationMs += durationMs; day.maxMs = Math.max(day.maxMs, durationMs)
    const tool = day.tools[event.tool] ??= {calls: 0, failures: 0, durationMs: 0, maxMs: 0}
    tool.calls++; if (!ok) tool.failures++
    tool.durationMs += durationMs; tool.maxMs = Math.max(tool.maxMs, durationMs)
    schedule()
  }
  function record(event) {
    if (disposed) return
    if (!isEvent(event)) return
    if (!ready) { queue.push(event); return }
    apply(event)
  }

  function overview({days = 14} = {}) {
    const range = Math.min(LIMITS.daysMax, Math.max(1, Math.round(days) || 14))
    const keys = Object.keys(state.days).sort().reverse().slice(0, range).sort()
    const series = keys.map(key => ({date: key, calls: state.days[key].calls, failures: state.days[key].failures}))
    const totals = series.reduce((acc, row) => ({calls: acc.calls + row.calls, failures: acc.failures + row.failures}), {calls: 0, failures: 0})
    const start = keys.length ? new Date(`${keys[0]}T00:00:00`).getTime() : Infinity
    const tools = new Map()
    for (const key of keys) for (const [tool, stat] of Object.entries(state.days[key].tools)) {
      const sum = tools.get(tool) ?? {tool, calls: 0, failures: 0, durationMs: 0, maxMs: 0}
      sum.calls += stat.calls; sum.failures += stat.failures; sum.durationMs += stat.durationMs
      sum.maxMs = Math.max(sum.maxMs, stat.maxMs)
      tools.set(tool, sum)
    }
    const top = [...tools.values()].sort((a, b) => b.calls - a.calls).slice(0, LIMITS.topMax)
      .map(row => ({...row, avgMs: row.calls ? Math.round(row.durationMs / row.calls) : 0}))
    const slow = state.raw.filter(row => row.at >= start)
      .slice().sort((a, b) => b.durationMs - a.durationMs).slice(0, LIMITS.slowMax)
      .map(row => ({tool: row.tool, serverId: row.serverId, at: row.at, durationMs: row.durationMs, ok: row.ok}))
    // Heartbeat material for the workbench list: the newest few outcomes per
    // server, oldest first. Raw entries only carry time and result, so nothing
    // new leaves the ledger through this view.
    const beats = new Map()
    for (const row of state.raw) {
      const list = beats.get(row.serverId)
      if (list) { if (list.length < LIMITS.beatsPerServer) list.push({at: row.at, ok: row.ok}) }
      else if (beats.size < LIMITS.beatServers) beats.set(row.serverId, [{at: row.at, ok: row.ok}])
    }
    const servers = [...beats].map(([id, recent]) => ({id, recent: recent.reverse()}))
    return {days: series, totals: {...totals, durationMs: series.reduce((sum, row) => sum + state.days[row.date].durationMs, 0)},
      failureRate: totals.calls ? Math.round(totals.failures / totals.calls * 1000) / 1000 : 0, top, slow, servers}
  }

  async function dispose() {
    disposed = true
    if (timer) { clearTimeout(timer); timer = null }
    try { await loaded } catch { /* Drain queued events regardless of load outcome. */ }
    for (const event of queue.splice(0, LIMITS.rawMax)) apply(event)
    await flush()
  }
  return {record, overview, dispose, loaded, path}
}
