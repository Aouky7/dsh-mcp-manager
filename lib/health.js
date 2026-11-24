// Optional background health checking for configured MCP servers.
// Runs in the plugin Host fiber, never spawns processes, and never writes to
// servers.json: its own side-car state lives in health.json (0600).
import {readFile, writeFile, mkdir} from 'node:fs/promises'
import {dirname, join} from 'node:path'
import {renameSync} from 'node:fs'
import {randomUUID} from 'node:crypto'

const LIMITS = {intervalMin: 1, intervalMax: 360, logMax: 50}
const DEFAULTS = {version: 1, enabled: false, intervalMinutes: 10, autoDisableAfterFaults: 0, log: [], perServer: {}}

function sanitize(input) {
  const value = input && typeof input === 'object' && !Array.isArray(input) ? input : {}
  const interval = Number(value.intervalMinutes)
  return {
    version: 1,
    enabled: value.enabled === true,
    intervalMinutes: Number.isFinite(interval) ? Math.min(LIMITS.intervalMax, Math.max(LIMITS.intervalMin, Math.round(interval))) : DEFAULTS.intervalMinutes,
    autoDisableAfterFaults: Number.isFinite(value.autoDisableAfterFaults) && value.autoDisableAfterFaults > 0
      ? Math.min(10, Math.round(value.autoDisableAfterFaults)) : 0,
    log: Array.isArray(value.log) ? value.log.filter(row => row && typeof row === 'object').slice(0, LIMITS.logMax) : [],
    perServer: value.perServer && typeof value.perServer === 'object' && !Array.isArray(value.perServer) ? value.perServer : {},
  }
}

export function createHealthWatcher({dataDir, isActive, servers, project, connect, onDisable = () => {}, logger}) {
  const path = join(dataDir, 'health.json')
  let state = {...DEFAULTS, log: [], perServer: {}}
  let timer = null, running = false, disposed = false
  let loaded = readFile(path, 'utf8').then(
    text => { state = sanitize(JSON.parse(text)) },
    () => { /* Missing or unreadable side-car starts fresh. */ },
  )

  async function persist() {
    try {
      await mkdir(dirname(path), {recursive: true, mode: 0o700})
      const tmp = `${path}.${randomUUID()}.tmp`
      await writeFile(tmp, JSON.stringify(state, null, 2) + '\n', {mode: 0o600})
      renameSync(tmp, path)
    } catch (error) {
      logger?.warn?.(`MCP health state not persisted: ${error?.code ?? 'unknown'}`)
    }
  }

  function record(serverId, kind, detail = {}) {
    state.log.unshift({at: Date.now(), serverId, kind, ...detail})
    state.log.length = Math.min(LIMITS.logMax, state.log.length)
    const per = state.perServer[serverId] ?? {}
    if (kind === 'fault') {
      per.faults = (Number.isSafeInteger(per.faults) ? per.faults : 0) + 1
      per.lastFaultAt = Date.now()
    } else if (kind === 'recovered') {
      per.faults = 0
      per.lastOkAt = Date.now()
    }
    per.lastKind = kind
    state.perServer[serverId] = per
  }

  async function tick() {
    if (running || disposed) return
    running = true
    try {
      if (!isActive() || !state.enabled) return
      const list = servers().filter(server => server.enabled === true)
      for (const server of list) {
        if (disposed) break
        const view = project({serverId: server.id, detail: 'summary'})[server.id]
        const status = view?.status
        const wasFaulted = state.perServer[server.id]?.lastKind === 'fault'
        if (status === 'connected') {
          if (wasFaulted) { record(server.id, 'recovered'); await persist() }
          continue
        }
        if (status === 'connecting' || status === 'reconnecting') continue
        record(server.id, 'fault', status === 'error' && view?.error?.code ? {code: view.error.code} : {code: status ?? 'disconnected'})
        const faults = state.perServer[server.id]?.faults ?? 0
        await persist()
        if (state.autoDisableAfterFaults > 0 && faults >= state.autoDisableAfterFaults) {
          // Persisted intent: the shared controller applies it through the CAS
          // store on the next reconcile; no direct state mutation here.
          record(server.id, 'auto-disabled', {faults})
          await persist()
          onDisable(server.id)
        } else {
          connect(server.id, true)
        }
      }
    } catch (error) {
      logger?.warn?.(`MCP health tick failed: ${error?.code ?? 'unknown'}`)
    } finally {
      running = false
    }
  }

  async function apply(next) {
    state = {...state, ...sanitize({...state, ...next})}
    if (timer) { clearInterval(timer); timer = null }
    if (state.enabled && !disposed) {
      timer = setInterval(() => { tick() }, state.intervalMinutes * 60000)
      timer.unref?.()
    }
    await persist()
    return status()
  }
  function status() {
    return {enabled: state.enabled, intervalMinutes: state.intervalMinutes,
      autoDisableAfterFaults: state.autoDisableAfterFaults,
      log: state.log.slice(0, 20).map(row => ({...row})),
      perServer: Object.fromEntries(Object.entries(state.perServer).map(([id, per]) => [id, {...per}])),
      lastTickAt: state.log[0]?.at ?? null}
  }
  function dispose() {
    disposed = true
    if (timer) { clearInterval(timer); timer = null }
  }
  return {ready: () => loaded, apply, status, tick: () => loaded.then(() => tick()), dispose}
}
