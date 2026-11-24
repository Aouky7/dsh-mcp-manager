import {normalizeServer, normalizeServerEntry, record, text} from './store.js'
import {createHash, randomUUID} from 'node:crypto'
import {parseImportDocument} from './config-import.js'

const messages = {
  INVALID_INPUT: '参数格式不正确，请检查填写内容',
  REVISION_CONFLICT: '配置已更新，请刷新后重试',
  SERVER_NOT_FOUND: '服务器不存在或已被删除，请刷新页面',
  SERVER_EXISTS: '服务器 ID 已存在，请更换 ID',
  SERVER_LIMIT: '最多可添加 32 个服务器',
  PAIR_NOT_FOUND: '要保留的请求头或环境变量不存在，请刷新后重试',
  TARGET_CHANGED_WITH_CREDENTIALS: '连接目标已变化，请移除、清空或重新填写原有请求头和环境变量的值',
  TOOL_NOT_FOUND: '工具未在当前连接上发现，请刷新工具列表',
  TOOL_CHANGED: '工具定义已更新，请重新查看后再操作',
  TOOL_REVIEW_REQUIRED: '请先在工作台复核这份工具定义',
  TOOL_REVIEW_FAILED: '复核未保存；请刷新并检查宿主存储是否可用',
  AUTO_CONNECT_DISABLED: 'MCP 连接总开关已关闭，请先开启',
  RUNTIME_NOT_READY: 'MCP 运行时尚未就绪，请稍后重试',
  SERVER_DISABLED: '请先启用此服务器',
  VAULT_UNAVAILABLE: '当前主机不支持保存凭据',
  CREDENTIAL_WRITE_FAILED: '凭据保存失败，请重试；原配置未修改',
  CONFIRM_INVALID: '试运行确认已过期或已使用，请重新发起',
  EXPORT_TOO_LARGE: '导出内容超出上限，请减少服务器数量或缩短参数',
  UNSUPPORTED: '该服务器未提供此能力或当前未连接',
  READ_FAILED: '读取资源失败，请稍后重试',
  RESOURCE_TEMPLATE_INVALID: '请核对资源模板和填写值；订阅前请先读取资源',
  RESOURCE_WATCH_FAILED: '订阅操作未确认，请检查当前连接',
  RESOURCE_WATCH_LIMIT: '每个连接最多订阅 16 个资源',
  PROMPT_FAILED: '渲染提示词失败，请检查参数',
}

export class McpWebError extends Error {
  constructor(code, message = messages[code]) {
    super(message)
    this.name = 'McpWebError'
    this.code = code
  }
}

const badNames = new Set(['__proto__', 'constructor', 'prototype'])
const transports = new Set(['streamable-http', 'sse', 'stdio'])
const workbenchSections = new Map([['connection', 'summary'], ['config', 'summary'], ['tools', 'tools'], ['activity', 'overview']])
const statuses = new Set(['disconnected', 'connecting', 'connected', 'disabled', 'error', 'reconnecting'])
const logLevels = new Set(['debug', 'info', 'notice', 'warning', 'error', 'critical', 'alert', 'emergency'])
const serverFields = ['id', 'name', 'transport', 'url', 'command', 'args', 'cwd',
  'enabled', 'requireApproval', 'timeoutMs', 'headers', 'env', 'tags']
const fail = (code, message) => { throw new McpWebError(code, message) }
const invalid = message => fail('INVALID_INPUT', message)

// Build a new record rather than spreading or reading inherited fields from input.
function fields(value, allowed) {
  if (!record(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) invalid()
  const out = Object.create(null)
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key)
    if (!allowed.includes(key) || !Object.hasOwn(descriptor, 'value')) invalid('表单包含不支持的字段')
    out[key] = descriptor.value
  }
  return out
}

function checkConfig(build) {
  try { return build() }
  catch (error) {
    // Store's pure validators raise plain Errors with fixed user-facing messages.
    // Persistence, runtime and unexpected programming exceptions do not pass here.
    if (error?.constructor === Error) invalid(error.message)
    throw error
  }
}

function idOf(value) {
  if (typeof value !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(value) || badNames.has(value)) invalid('服务器 ID 不合法')
  return value
}
function revisionOf(value) {
  if (!Number.isSafeInteger(value) || value < 0) invalid('配置版本号不正确，请刷新页面')
  return value
}
function boolean(value) {
  if (typeof value !== 'boolean') invalid('开关值不正确')
  return value
}
const isToolName = name => typeof name === 'string' && name.length > 0 && name.length <= 1024 && !name.includes('\0')
const isWritableToolName = name => isToolName(name) && name.length <= 256 && !badNames.has(name)

const hasValue = row => Boolean(row.credentialRef || row.value)
const pairView = rows => rows.map(row => ({name: row.name, hasValue: hasValue(row)}))

function readPairs(value) {
  if (!Array.isArray(value) || value.length > 16) invalid('请求头或环境变量须为数组，最多 16 项')
  const list = []
  for (const entry of value) {
    const row = fields(entry, ['name', 'keep', 'value'])
    const name = checkConfig(() => text(row.name, 128))
    if (Object.hasOwn(row, 'keep')) {
      if (row.keep !== true || Object.hasOwn(row, 'value')) invalid('保留值时只填写名称和保留标记')
      list.push({name, keep: true})
    } else {
      const value = row.value
      if (typeof value !== 'string' || value.length > 2000 || /[\r\n\0]/.test(value)) invalid('值须为字符串，最多 2000 字符且无换行')
      if (value !== value.trim()) invalid('值前后有空白，请去除后再保存')
      list.push({name, value})
    }
  }
  return list
}

function readTags(value) {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > 8) invalid('标签须为数组，最多 8 个')
  const seen = new Set(), tags = []
  for (const tag of value) {
    const name = checkConfig(() => text(tag, 24))
    if (!name) continue
    const key = name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key); tags.push(name)
  }
  return tags
}

function readServer(value) {
  const s = fields(value, serverFields)
  if (!transports.has(s.transport)) invalid('不支持的传输方式')
  const name = checkConfig(() => text(s.name, 80))
  const string = (value, length) => value === undefined ? '' : checkConfig(() => text(value, length))
  const url = string(s.url, 2000), command = string(s.command, 300), cwd = string(s.cwd, 1000)
  const args = s.args === undefined ? [] : s.args
  if (!Array.isArray(args) || args.length > 64) invalid('程序参数须为数组，最多 64 项')
  const argList = []
  for (const arg of args) {
    if (typeof arg !== 'string' || arg.length > 2000 || arg.includes('\0')) invalid('程序参数格式不正确')
    argList.push(arg)
  }
  if (!Number.isSafeInteger(s.timeoutMs) || s.timeoutMs < 1000 || s.timeoutMs > 180000) invalid('超时须为 1000 到 180000 毫秒之间的整数')
  return {id: idOf(s.id), name, transport: s.transport, url, command, cwd, args: argList,
    enabled: boolean(s.enabled), requireApproval: boolean(s.requireApproval), timeoutMs: s.timeoutMs,
    headers: readPairs(s.headers), env: readPairs(s.env), tags: readTags(s.tags)}
}

function pairPlan(rows, previous = []) {
  let retainsValue = false
  const pending = []
  const pairs = rows.map((row, index) => {
    if (row.keep) {
      const old = previous.find(pair => pair.name === row.name)
      if (!old) fail('PAIR_NOT_FOUND')
      retainsValue ||= hasValue(old)
      return old
    }
    if (!row.value) return {name: row.name, value: ''}
    pending.push({index, value: row.value})
    // Validate names/transport/limits with the real store validator before vault writes.
    return {name: row.name, credentialRef: 'MCP_PENDING'}
  })
  return {pairs, pending, retainsValue}
}

function sameTarget(a, b) {
  if (a.transport !== b.transport) return false
  if (a.transport !== 'stdio') return new URL(a.url).href === new URL(b.url).href
  return a.command === b.command && a.cwd === b.cwd && a.args.length === b.args.length && a.args.every((arg, i) => arg === b.args[i])
}

function connectionView(server, projected, connectAllowed) {
  const view = connectAllowed && server.enabled ? projected : undefined
  const tools = (view?.tools ?? []).map(tool => ({name: tool.name, description: tool.description ?? ''}))
  return {
    status: view?.status ?? (connectAllowed && server.enabled ? 'disconnected' : 'disabled'),
    error: view?.error ? {code: view.error.code, message: view.error.message} : null,
    refreshing: view?.refreshing === true,
    lastCheck: view?.lastCheck ? {at: view.lastCheck.at, durationMs: view.lastCheck.durationMs, ok: view.lastCheck.ok} : null,
    serverInfo: view?.serverInfo ? {name: view.serverInfo.name, version: view.serverInfo.version} : null,
    retries: view?.retries ?? 0,
    nextRetryAt: view?.nextRetryAt ?? null,
    counts: {tools: view?.counts?.tools ?? tools.length,
      enabledTools: view?.counts?.enabledTools ?? tools.filter(tool => server.tools[tool.name]?.enabled !== false).length,
      resources: view?.counts?.resources ?? 0, prompts: view?.counts?.prompts ?? 0},
    tools,
  }
}

function serverView(server, projected, connectAllowed) {
  return {id: server.id, name: server.name, transport: server.transport, url: server.url,
    command: server.command, args: server.args, cwd: server.cwd, enabled: server.enabled,
    requireApproval: server.requireApproval, timeoutMs: server.timeoutMs, tags: server.tags ?? [],
    headers: pairView(server.headers), env: pairView(server.env), tools: server.tools,
    view: connectionView(server, projected, connectAllowed)}
}

const count = value => Number.isSafeInteger(value) && value >= 0 ? value : 0
const time = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null

// Keep the UTF-16 budget without cutting a surrogate pair in half.
function clip(text, limit) {
  if (text.length <= limit) return text
  const end = text.charCodeAt(limit - 1)
  return text.slice(0, end >= 0xd800 && end <= 0xdbff ? limit - 1 : limit)
}
function textField(key, value, limit) {
  return typeof value === 'string' && value ? {[key]: clip(value, limit)} : {}
}
const errorDetails = error => ({...textField('code', error?.code, 96), ...textField('message', error?.message, 360)})
function checkView(value) {
  const at = time(value?.at), durationMs = time(value?.durationMs)
  return at === null || durationMs === null || typeof value?.ok !== 'boolean' ? null : {at, durationMs, ok: value.ok}
}
function summaryView(server, view, enabled) {
  return {id: server.id, name: server.name, transport: server.transport, enabled: server.enabled,
    tags: server.tags ?? [],
    status: enabled && server.enabled ? (statuses.has(view?.status) ? view.status : 'disconnected') : 'disabled',
    error: view?.error ? errorDetails(view.error) : null,
    lastCheck: checkView(view?.lastCheck),
    counts: {tools: count(view?.counts?.tools), enabledTools: count(view?.counts?.enabledTools)},
    refreshing: view?.refreshing === true}
}
function targetView(server) {
  if (server.transport === 'stdio') return clip(server.command.replace(/[\\/]+$/, '').split(/[\\/]/).at(-1), 255)
  try { return clip(new URL(server.url).host, 255) } catch { return '' }
}
function connectionDetails(server, view, catalog) {
  const info = view?.serverInfo
  return {target: targetView(server),
    serverInfo: info ? {...textField('name', info.name, 120), ...textField('version', info.version, 80)} : null,
    retries: count(view?.retries), nextRetryAt: time(view?.nextRetryAt),
    resources: count(view?.counts?.resources), prompts: count(view?.counts?.prompts),
    logging: view?.loggingCallable === true,
    ...(catalog?.canWatchResources ? {canWatchResources: true} : {}),
    ...(catalog?.resourceTemplates?.length ? {resourceTemplates: catalog.resourceTemplates.slice(0, 32).flatMap(row => {
      if (!record(row) || typeof row.uriTemplate !== 'string' || !row.uriTemplate || row.uriTemplate.length > 4096
        || !Array.isArray(row.variables) || row.variables.length > 32
        || row.variables.some(name => typeof name !== 'string' || !name || name.length > 128)) return []
      return [{uriTemplate: row.uriTemplate, name: clip(row.name ?? '', 200), description: clip(row.description ?? '', 720), variables: row.variables}]
    })} : {}),
    resourceRows: (Array.isArray(catalog?.resources) ? catalog.resources : []).slice(0, 200).flatMap(row => {
      if (!record(row) || typeof row.uri !== 'string' || !row.uri || row.uri.length > 4096) return []
      return [{uri: row.uri, name: clip(row.name ?? '', 200), description: clip(row.description ?? '', 720),
        mimeType: clip(row.mimeType ?? '', 120)}]
    }),
    promptRows: (Array.isArray(catalog?.prompts) ? catalog.prompts : []).slice(0, 100).flatMap(row => {
      if (!record(row) || typeof row.name !== 'string' || !row.name || row.name.length > 256) return []
      return [{name: row.name, description: clip(row.description ?? '', 720),
        arguments: (Array.isArray(row.arguments) ? row.arguments : []).slice(0, 16).flatMap(arg => {
          if (!record(arg) || typeof arg.name !== 'string' || !arg.name || arg.name.length > 64) return []
          return [{name: arg.name, description: clip(arg.description ?? '', 300), required: arg.required === true}]
        })}]
    })}
}
function toolDetails(server, view, isLive, stamps) {
  const rows = (view?.tools ?? []).slice(0, 500).flatMap(tool => {
    const {name, description} = tool
    if (!isToolName(name)) return []
    const policy = Object.hasOwn(server.tools, name) ? server.tools[name] : undefined
    const stamp = stamps?.get(name) ?? null
    const hint = ['read-only', 'destructive'].includes(tool.hint) ? tool.hint : undefined
    const pending = tool.pending === true
    return [{name, description: typeof description === 'string' ? clip(description, 720) : '',
      enabled: policy?.enabled !== false, requireApproval: hint === 'destructive' || (policy?.requireApproval ?? server.requireApproval),
      ...(hint ? {hint} : {}), ...(pending ? {pending: true} : {}),
      stamp, writable: !pending && isWritableToolName(name) && (stamps ? stamp !== null : isLive(name))}]
  })
  return {rows, total: count(view?.counts?.tools)}
}
function activityDetails(view) {
  const stats = view?.stats
  const history = (view?.history ?? []).slice(0, 20).flatMap(row => {
    const check = checkView(row)
    return check && typeof row.tool === 'string' ? [{tool: clip(row.tool, 1024), ...check, ...errorDetails(row)}] : []
  })
  return {stats: {calls: count(stats?.calls), failures: count(stats?.failures), active: count(stats?.active)}, history}
}
function configDetails(server) {
  return {url: server.url, command: server.command, args: server.args, cwd: server.cwd, timeoutMs: server.timeoutMs,
    headers: pairView(server.headers), env: pairView(server.env)}
}

// The runtime has already redacted this one JSON schema. Stop formatting at the
// preview budget instead of constructing another full serialized copy.
function schemaPreview(schema) {
  let schemaJson = '', truncated = false
  const append = text => {
    const available = 16000 - schemaJson.length
    truncated = text.length > available
    if (available > 0) schemaJson += clip(text, available)
    return !truncated
  }
  const format = (value, indent) => {
    if (value === null || typeof value !== 'object') return append(JSON.stringify(value ?? null))
    const array = Array.isArray(value), keys = array ? null : Object.keys(value)
    const length = keys?.length ?? value.length, nextIndent = indent + '  '
    if (!append(array ? '[' : '{')) return false
    for (let i = 0; i < length; i++) {
      const key = array ? i : keys[i]
      if (!append((i ? ',\n' : '\n') + nextIndent) || (!array && !append(JSON.stringify(key) + ': '))
        || !format(value[key], nextIndent)) return false
    }
    return (!length || append('\n' + indent)) && append(array ? ']' : '}')
  }
  format(schema, '')
  return {schemaJson, truncated}
}

// This adapter validates the Web DTO; only the shared controller performs commits,
// credential lifecycle, and runtime scheduling. Caller authorization lives at RPC.
export function createWebApi({snapshot, commit, connect, autoConnect, isActive, projectTools, hasDiscoveredTool,
  projectWorkbench, discoveredToolNames, discoveredToolStamps, currentToolStamp, hasLiveTool, toolAccess, reviewTool,
  aggregate, invokeTool, resolveSecret, healthStatus, healthApply,
  registrySearch, readResource, resourceWatches, setResourceWatch, getPrompt, setLogLevel, logTail, statsOverview}) {
  const find = (state, id) => state.servers.find(server => server.id === id) ?? fail('SERVER_NOT_FOUND')
  const resourceReady = id => {
    const server = find(snapshot(), id)
    if (!autoConnect() || !isActive()) fail('RUNTIME_NOT_READY')
    if (!server.enabled) fail('SERVER_DISABLED')
  }
  const watchView = raw => ({supported: raw?.supported === true,
    rows: (Array.isArray(raw?.rows) ? raw.rows : []).slice(0, 16).flatMap(row => {
      if (typeof row?.uri !== 'string' || !row.uri || row.uri.length > 4096
        || typeof row.token !== 'string' || !row.token || row.token.length > 80) return []
      return [{uri: row.uri, token: row.token, changedAt: time(row.changedAt)}]
    })})
  const watchFailure = error => fail(({unsupported: 'UNSUPPORTED', 'invalid-template': 'RESOURCE_TEMPLATE_INVALID',
    'watch-limit': 'RESOURCE_WATCH_LIMIT'})[error?.code] ?? 'RESOURCE_WATCH_FAILED')
  const write = async (rev, mutate, beforeCommit) => ({revision: (await commit(rev, mutate, beforeCommit)).revision})
  // One-shot, short-lived confirmation tokens gate playground executions of
  // approval-required tools. Binding covers server, tool and the exact argument
  // body the user reviewed; a token is consumed by its single execution.
  const confirmTokens = new Map()
  const issueConfirm = binding => {
    const now = Date.now()
    for (const [key, entry] of confirmTokens) if (entry.exp <= now) confirmTokens.delete(key)
    if (confirmTokens.size >= 256) confirmTokens.delete(confirmTokens.keys().next().value)
    const token = randomUUID().replaceAll('-', '')
    confirmTokens.set(token, {...binding, exp: now + 120000})
    return token
  }
  const consumeConfirm = (token, binding) => {
    const entry = typeof token === 'string' ? confirmTokens.get(token) : undefined
    if (!entry || entry.exp <= Date.now()) { if (entry) confirmTokens.delete(token); fail('CONFIRM_INVALID') }
    confirmTokens.delete(token)
    if (entry.id !== binding.id || entry.name !== binding.name || entry.hash !== binding.hash || entry.stamp !== binding.stamp) fail('CONFIRM_INVALID')
  }
  const matchingStamp = (id, name, stamp) => {
    if (stamp === undefined) return // Legacy, in-process adapter only; the new wire requires it.
    if (typeof stamp !== 'string' || !stamp || stamp.length > 80) invalid('工具版本不正确')
    if (currentToolStamp?.(id, name) !== stamp) fail('TOOL_CHANGED')
  }
  const request = (input, force) => {
    const dto = fields(input, ['id', 'revision']), id = idOf(dto.id)
    const state = snapshot()
    if (dto.revision !== undefined && revisionOf(dto.revision) !== state.revision) fail('REVISION_CONFLICT')
    const server = find(state, id)
    if (!autoConnect()) fail('AUTO_CONNECT_DISABLED')
    if (!isActive()) fail('RUNTIME_NOT_READY')
    if (!server.enabled) fail('SERVER_DISABLED')
    connect(id, force)
    return {revision: state.revision, accepted: true}
  }
  return Object.freeze({
    apiVersion: 1,
    overview() {
      const {revision, servers} = snapshot(), enabled = autoConnect(), active = isActive()
      const projected = enabled && active ? projectTools() : {}
      return {revision, autoConnect: enabled, active, servers: servers.map(server => serverView(server, projected[server.id], enabled))}
    },
    directory() {
      const {revision, servers} = snapshot(), enabled = autoConnect(), active = isActive()
      const projected = active ? projectWorkbench({detail: 'summary'}) : {}
      return {revision, active, autoConnect: enabled,
        servers: servers.map(server => summaryView(server, enabled && server.enabled ? projected[server.id] : undefined, enabled))}
    },
    getServer(input) {
      const dto = fields(input, ['id', 'section']), id = idOf(dto.id), section = dto.section
      if (!workbenchSections.has(section)) invalid('请选择有效的服务器详情分区')
      const state = snapshot(), server = find(state, id), enabled = autoConnect(), active = isActive()
      const canConnect = enabled && server.enabled
      const view = active && (canConnect || section === 'activity')
        ? projectWorkbench({serverId: id, detail: workbenchSections.get(section)})[id] : undefined
      const catalog = active && canConnect && section === 'connection' ? projectWorkbench({serverId: id, detail: 'catalog'})[id] : undefined
      const summary = {...summaryView(server, canConnect ? view : undefined, enabled), requireApproval: server.requireApproval}
      let detail
      switch (section) {
        case 'connection': detail = connectionDetails(server, view, catalog); break
        case 'activity': detail = activityDetails(view); break
        case 'config': detail = configDetails(server); break
        case 'tools': {
          const stamps = view?.tools?.length ? discoveredToolStamps?.(id) : undefined
          const names = !stamps && view?.tools?.length ? discoveredToolNames(id) : undefined
          detail = toolDetails(server, view, name => names ? names.has(name) : hasLiveTool(id, name), stamps)
          break
        }
      }
      return {revision: state.revision, server: summary, section, detail}
    },
    getToolSchema(input) {
      const dto = fields(input, ['id', 'name', 'stamp']), id = idOf(dto.id), name = dto.name
      const server = find(snapshot(), id)
      if (!isToolName(name) || !autoConnect() || !isActive() || !server.enabled) fail('TOOL_NOT_FOUND')
      matchingStamp(id, name, dto.stamp)
      if (!hasLiveTool(id, name)) fail('TOOL_NOT_FOUND')
      const view = projectWorkbench({serverId: id, detail: 'tool', toolName: name})[id]
      const tool = view?.tools?.[0]
      if (tool?.name !== name || !record(tool.inputSchema)) fail('TOOL_NOT_FOUND')
      const output = record(tool.outputSchema) ? schemaPreview(tool.outputSchema) : null
      return {name, ...schemaPreview(tool.inputSchema), ...(output ? {outputSchemaJson: output.schemaJson, outputTruncated: output.truncated} : {})}
    },
    async reviewTool(input) {
      const dto = fields(input, ['id', 'revision', 'name', 'stamp']), id = idOf(dto.id), revision = revisionOf(dto.revision)
      const {name, stamp} = dto
      if (!isToolName(name) || typeof stamp !== 'string' || !stamp) invalid()
      const check = () => {
        const state = snapshot(), server = find(state, id)
        if (state.revision !== revision) fail('REVISION_CONFLICT')
        if (!server.enabled || !autoConnect() || !isActive() || !hasLiveTool(id, name)) fail('TOOL_NOT_FOUND')
        matchingStamp(id, name, stamp)
      }
      check()
      try { if (await reviewTool?.(id, name, check) !== true) fail('TOOL_REVIEW_FAILED') }
      catch (error) {
        if (error instanceof McpWebError) throw error
        if (error?.code === 'tool-review-required') fail('TOOL_CHANGED')
        fail('TOOL_REVIEW_FAILED')
      }
      return {revision: snapshot().revision}
    },
    async saveServer(input) {
      const dto = fields(input, ['revision', 'mode', 'server'])
      const revision = revisionOf(dto.revision)
      if (dto.mode !== 'create' && dto.mode !== 'edit') invalid('请选择新建或编辑服务器')
      const draft = readServer(dto.server)
      return write(revision, async (state, put) => {
        const index = state.servers.findIndex(server => server.id === draft.id)
        const old = state.servers[index]
        if (dto.mode === 'create') {
          if (old) fail('SERVER_EXISTS')
          if (state.servers.length >= 32) fail('SERVER_LIMIT')
        } else if (!old) fail('SERVER_NOT_FOUND')
        const headers = pairPlan(draft.headers, old?.headers)
        const env = pairPlan(draft.env, old?.env)
        const server = checkConfig(() => normalizeServer({...draft, headers: headers.pairs, env: env.pairs}, old))
        if (old && !sameTarget(old, server)) {
          if (headers.retainsValue || env.retainsValue) fail('TARGET_CHANGED_WITH_CREDENTIALS')
          server.tools = {}
          server.requireApproval = true
        }
        for (const [kind, plan] of [['headers', headers], ['env', env]]) {
          for (const {index, value} of plan.pending) {
            try { server[kind][index].credentialRef = await put(value) }
            catch (error) {
              if (error instanceof McpWebError) throw error
              fail('CREDENTIAL_WRITE_FAILED')
            }
          }
        }
        if (old) state.servers[index] = server
        else state.servers.push(server)
      })
    },
    async removeServer(input) {
      const dto = fields(input, ['id', 'revision']), id = idOf(dto.id)
      return write(revisionOf(dto.revision), state => {
        const server = find(state, id)
        state.servers.splice(state.servers.indexOf(server), 1)
      })
    },
    async setServerEnabled(input) {
      const dto = fields(input, ['id', 'revision', 'enabled']), id = idOf(dto.id), enabled = boolean(dto.enabled)
      return write(revisionOf(dto.revision), state => { find(state, id).enabled = enabled })
    },
    async setToolPolicy(input) {
      const dto = fields(input, ['id', 'revision', 'name', 'enabled', 'requireApproval', 'stamp']), id = idOf(dto.id)
      const name = dto.name
      if (!isWritableToolName(name)) invalid('工具名不合法')
      const enabled = boolean(dto.enabled), requireApproval = boolean(dto.requireApproval)
      const match = () => {
        matchingStamp(id, name, dto.stamp)
        const access = toolAccess?.(id, name)
        if (access?.pending) fail('TOOL_REVIEW_REQUIRED')
        if (!requireApproval && access?.hint === 'destructive') invalid('此工具标记为破坏性操作，保留逐次审批')
      }
      return write(revisionOf(dto.revision), state => {
        const server = find(state, id)
        if (!autoConnect() || !isActive() || !server.enabled) fail('TOOL_NOT_FOUND')
        match()
        if (!hasDiscoveredTool(id, name)) fail('TOOL_NOT_FOUND')
        server.tools[name] = {enabled, requireApproval}
      }, dto.stamp === undefined ? undefined : match)
    },
    async connect(input) { return request(input, true) },
    async refresh(input) { return request(input, false) },
    aggregate() {
      const raw = aggregate?.()
      if (!record(raw)) return {runtimeReady: false, generatedAt: 0, configPath: '', servers: [], byTool: [], conflicts: []}
      return {
        runtimeReady: raw.runtimeReady === true,
        generatedAt: time(raw.generatedAt) ?? 0,
        configPath: typeof raw.configPath === 'string' ? clip(raw.configPath, 512) : '',
        servers: (Array.isArray(raw.servers) ? raw.servers : []).slice(0, 32).flatMap(row => {
          if (!record(row) || typeof row.id !== 'string') return []
          return [{id: row.id, calls: count(row.calls), failures: count(row.failures),
            active: count(row.active), tools: count(row.tools)}]
        }),
        byTool: (Array.isArray(raw.byTool) ? raw.byTool : []).slice(0, 24).flatMap(row => {
          if (!record(row) || !isToolName(row.tool)) return []
          return [{tool: clip(row.tool, 1024), calls: count(row.calls), failures: count(row.failures),
            lastAt: time(row.lastAt) ?? 0, lastDurationMs: time(row.lastDurationMs)}]
        }),
        conflicts: (Array.isArray(raw.conflicts) ? raw.conflicts : []).slice(0, 16).flatMap(row => {
          if (!record(row) || !isToolName(row.tool) || !Array.isArray(row.servers)) return []
          const servers = [...new Set(row.servers.filter(value => typeof value === 'string'))].slice(0, 32)
          return servers.length > 1 ? [{tool: clip(row.tool, 1024), servers}] : []
        }),
      }
    },
    async invokeTool(input) {
      const dto = fields(input, ['id', 'name', 'stamp', 'argsJson', 'confirmToken'])
      const id = idOf(dto.id), name = dto.name
      if (!isToolName(name)) fail('TOOL_NOT_FOUND')
      const server = find(snapshot(), id)
      if (!autoConnect() || !isActive() || !server.enabled) fail('TOOL_NOT_FOUND')
      if (!hasLiveTool(id, name)) fail('TOOL_NOT_FOUND')
      matchingStamp(id, name, dto.stamp)
      let args = {}
      const body = typeof dto.argsJson === 'string' ? dto.argsJson.trim() : ''
      if (body.length > 16000) invalid('参数内容过长')
      if (body) {
        try { args = JSON.parse(body) } catch { invalid('参数须为合法的 JSON 对象') }
        if (!record(args)) invalid('参数须为 JSON 对象')
      }
      const access = toolAccess?.(id, name)
      if (access?.pending) fail('TOOL_REVIEW_REQUIRED')
      const policy = access?.requireApproval ?? server.tools[name]?.requireApproval ?? server.requireApproval ?? true
      const binding = {id, name, hash: createHash('sha256').update(body).digest('hex'), stamp: dto.stamp}
      if (policy === true && dto.confirmToken === undefined) {
        return {approvalRequired: true, confirmToken: issueConfirm(binding)}
      }
      if (dto.confirmToken !== undefined || policy === true) consumeConfirm(dto.confirmToken, binding)
      const result = await invokeTool(id, name, args, server.timeoutMs)
      if (!record(result)) fail('RUNTIME_NOT_READY')
      return {approvalRequired: false, durationMs: count(result.durationMs), isError: result.isError === true,
        text: typeof result.text === 'string' ? clip(result.text, 8000) : '',
        truncated: result.truncated === true, ...(result.structured === true ? {structured: true} : {}), ...textField('code', result.code, 96)}
    },
    async testServer(input) {
      const dto = fields(input, ['revision', 'mode', 'server'])
      const revision = revisionOf(dto.revision)
      if (dto.mode !== 'create' && dto.mode !== 'edit') invalid('请选择新建或编辑服务器')
      if (!isActive()) fail('RUNTIME_NOT_READY')
      if (!autoConnect()) fail('AUTO_CONNECT_DISABLED')
      const draft = readServer(dto.server)
      const saved = await this.saveServer({revision, mode: dto.mode, server: {
        ...draft, headers: draft.headers, env: draft.env}})
      const id = draft.id
      const started = Date.now()
      let status = draft.enabled ? 'disconnected' : 'disabled', error = null, lastCheck = null
      if (draft.enabled) {
        connect(id, true)
        const settle = new Set(['connected', 'disconnected', 'error', 'disabled'])
        for (let elapsed = 0; elapsed < 10000; elapsed = Date.now() - started) {
          await new Promise(resolve => setTimeout(resolve, 600))
          const view = projectWorkbench({serverId: id, detail: 'summary'})[id]
          status = statuses.has(view?.status) ? view.status : 'disconnected'
          error = view?.error ? errorDetails(view.error) : null
          lastCheck = checkView(view?.lastCheck)
          if (settle.has(status)) break
        }
      }
      return {revision: snapshot().revision, id, status, error, lastCheck, durationMs: Date.now() - started}
    },
    async exportConfig(input) {
      const dto = fields(input, ['mode'])
      const redacted = dto.mode !== 'full'
      const state = snapshot()
      const servers = []
      for (const server of state.servers) {
        const resolvePairs = async rows => Promise.all((rows ?? []).map(async pair => {
          if (redacted || !pair.credentialRef) return {...pair}
          const value = await resolveSecret?.(pair.credentialRef)
          if (typeof value !== 'string' || !value) return {...pair}
          return {name: pair.name, value, ...(pair.prefix ? {prefix: pair.prefix} : {})}
        }))
        servers.push({id: server.id, name: server.name, transport: server.transport, url: server.url,
          command: server.command, args: server.args ?? [], cwd: server.cwd, timeoutMs: server.timeoutMs,
          enabled: server.enabled, requireApproval: server.requireApproval, tags: server.tags ?? [],
          tools: record(server.tools) ? server.tools : {},
          headers: await resolvePairs(server.headers), env: await resolvePairs(server.env)})
      }
      const contentJson = JSON.stringify({version: 1, exportedAt: new Date().toISOString(), servers}, null, 2)
      if (Buffer.byteLength(contentJson) > 150000) fail('EXPORT_TOO_LARGE')
      const day = new Date().toISOString().slice(0, 10)
      return {filename: `mcp-servers-${day}.json`, contentJson, servers: servers.length, redacted}
    },
    async importConfig(input) {
      const dto = fields(input, ['revision', 'contentJson', 'mode'])
      const revision = revisionOf(dto.revision)
      if (dto.mode !== 'merge' && dto.mode !== 'replace') invalid('请选择合并或替换导入')
      if (typeof dto.contentJson !== 'string' || dto.contentJson.length > 160000) invalid('导入内容过长或缺失')
      const parsed = checkConfig(() => parseImportDocument(dto.contentJson))
      let added = 0, updated = 0, replaced = false
      const result = await write(revision, async (state, put) => {
        const seen = new Set(), incoming = []
        const used = new Set(dto.mode === 'merge' ? state.servers.map(server => server.id) : [])
        const plan = rows => {
          if (!Array.isArray(rows) || rows.length > 16) invalid('请求头或环境变量须为数组，最多 16 项')
          const pending = []
          const pairs = rows.map((pair, index) => {
            if (!record(pair)) invalid('请求头或环境变量格式不正确')
            const base = {name: pair.name, ...(pair.prefix === undefined ? {} : {prefix: pair.prefix})}
            const {value, credentialRef} = pair
            if (credentialRef !== undefined && credentialRef !== '') {
              if (typeof credentialRef !== 'string' || (value !== undefined && value !== '')) invalid('凭据引用和值只能填写一种')
              return {...base, credentialRef}
            }
            if (value === undefined || value === '') return {...base, value: ''}
            if (typeof value !== 'string' || value.length > 2000 || /[\r\n\0]/.test(value) || value !== value.trim()) {
              invalid('值须为字符串，最多 2000 字符且无换行')
            }
            pending.push({index, value})
            return {...base, credentialRef: 'MCP_PENDING'}
          })
          return {pairs, pending}
        }
        for (const raw of parsed.servers) {
          if (!record(raw)) invalid('服务器配置无效')
          const headers = plan(raw.headers ?? []), env = plan(raw.env ?? [])
          const server = checkConfig(() => normalizeServerEntry({id: raw.id, name: raw.name, transport: raw.transport,
            url: raw.url, command: raw.command, args: raw.args, cwd: raw.cwd, timeoutMs: raw.timeoutMs,
            enabled: raw.enabled, requireApproval: raw.requireApproval, tags: raw.tags, tools: raw.tools,
            headers: headers.pairs, env: env.pairs}))
          if (seen.has(server.id)) invalid('导入文件中服务器 ID 重复')
          seen.add(server.id)
          // A foreign name is not consent to overwrite a live DSH entry. Keep
          // external imports distinct and disabled; native backups still merge by ID.
          if (parsed.external && used.has(server.id)) {
            const base = server.id
            for (let suffix = 2; used.has(server.id); suffix++) {
              const tail = `-${suffix}`
              server.id = base.slice(0, 32 - tail.length) + tail
            }
          }
          used.add(server.id)
          if (used.size > 32) fail('SERVER_LIMIT')
          if (!parsed.external) {
            // A backup carries reference names, not authority over unrelated
            // vault entries. Reuse only values already bound to this target.
            const old = state.servers.find(row => row.id === server.id)
            const matches = old && sameTarget(old, server)
            for (const [kind, plan] of [['headers', headers], ['env', env]]) {
              const pending = new Set(plan.pending.map(row => row.index))
              server[kind] = server[kind].map((pair, index) => {
                if (!pair.credentialRef || pending.has(index) || (matches && old[kind].some(row => row.name === pair.name
                  && row.credentialRef === pair.credentialRef && (row.prefix ?? '') === (pair.prefix ?? '')))) return pair
                server.enabled = false
                return {name: pair.name, value: ''}
              })
            }
          }
          incoming.push({server, headers, env})
        }
        // Validate all entries and size limits before writing any secret. The
        // controller rolls back refs from a failed write/commit transaction.
        for (const {server, headers, env} of incoming) {
          for (const [kind, plan] of [['headers', headers], ['env', env]]) {
            for (const {index, value} of plan.pending) {
              try { server[kind][index].credentialRef = await put(value) }
              catch (error) {
                if (error instanceof McpWebError) throw error
                fail('CREDENTIAL_WRITE_FAILED')
              }
            }
          }
        }
        if (dto.mode === 'replace') {
          replaced = true
          state.servers = incoming.map(row => row.server)
        } else {
          for (const {server} of incoming) {
            const index = state.servers.findIndex(row => row.id === server.id)
            if (index >= 0) { state.servers[index] = server; updated++ } else { state.servers.push(server); added++ }
          }
        }
      })
      return {revision: result.revision, added, updated, replaced, servers: snapshot().servers.length}
    },
    async setServerTags(input) {
      const dto = fields(input, ['id', 'revision', 'tags']), id = idOf(dto.id)
      const tags = readTags(dto.tags)
      return write(revisionOf(dto.revision), state => { find(state, id).tags = tags })
    },
    async registrySearch(input) {
      const dto = fields(input, ['query']), query = typeof dto.query === 'string' ? dto.query.trim() : ''
      if (!query || query.length > 100) invalid('搜索词须为 1 到 100 个字符')
      const raw = registrySearch ? await registrySearch(query) : {servers: [], source: '', unreachable: true}
      const list = values => (Array.isArray(values) ? values : [])
        .filter(value => typeof value === 'string' && value && value.length <= 64).slice(0, 8)
      return {source: clip(raw?.source ?? '', 80), unreachable: raw?.unreachable === true,
        ...(typeof raw?.reason === 'string' && raw.reason ? {reason: clip(raw.reason, 24)} : {}),
        servers: (Array.isArray(raw?.servers) ? raw.servers : []).slice(0, 20).flatMap(row => {
          if (!record(row) || typeof row.name !== 'string' || !row.name) return []
          const entryTransport = row.transport === 'streamable-http' || row.transport === 'sse' || row.transport === 'stdio' ? row.transport : null
          if (!entryTransport) return []
          return [{name: clip(row.name, 160), description: clip(row.description ?? '', 200), version: clip(row.version ?? '', 40),
            websiteUrl: /^https:\/\//.test(row.websiteUrl ?? '') ? clip(row.websiteUrl, 300) : null,
            status: clip(row.status ?? 'unknown', 16), transport: entryTransport,
            url: entryTransport !== 'stdio' && typeof row.url === 'string' && /^https:\/\//.test(row.url) ? clip(row.url, 600) : null,
            command: entryTransport === 'stdio' && typeof row.command === 'string' && row.command ? clip(row.command, 80) : null,
            args: (Array.isArray(row.args) ? row.args : []).filter(value => typeof value === 'string' && value && value.length <= 300).slice(0, 32),
            ...(entryTransport === 'stdio' && ['npm', 'pypi', 'oci'].includes(row.registryType)
              && typeof row.packageRef === 'string' && row.packageRef.length <= 300 && row.packageRef
              ? {registryType: row.registryType, packageRef: row.packageRef} : {}),
            headerNames: list(row.headerNames), envNames: list(row.envNames)}]
        })}
    },
    async readResource(input) {
      const dto = fields(input, ['id', 'uri', 'uriTemplate', 'args']), id = idOf(dto.id)
      let selection
      if (dto.uri !== undefined) {
        if (dto.uriTemplate !== undefined || dto.args !== undefined || typeof dto.uri !== 'string' || !dto.uri || dto.uri.length > 4096 || /[\r\n\0]/.test(dto.uri)) invalid('资源地址不合法')
        selection = dto.uri
      } else {
        if (typeof dto.uriTemplate !== 'string' || !dto.uriTemplate || dto.uriTemplate.length > 4096
          || (dto.args !== undefined && (!Array.isArray(dto.args) || dto.args.length > 32))) invalid('资源模板或参数不合法')
        const values = Object.create(null)
        for (const row of dto.args ?? []) {
          const arg = fields(row, ['name', 'value'])
          if (typeof arg.name !== 'string' || !arg.name || arg.name.length > 128 || Object.hasOwn(values, arg.name)
              || typeof arg.value !== 'string' || arg.value.length > 1024) invalid('资源模板参数不合法')
          values[arg.name] = arg.value
        }
        selection = {uriTemplate: dto.uriTemplate, values}
      }
      resourceReady(id)
      let raw
      try { raw = await readResource(id, selection) } catch (error) {
        fail(({unsupported: 'UNSUPPORTED', 'invalid-template': 'RESOURCE_TEMPLATE_INVALID'})[error?.code] ?? 'READ_FAILED')
      }
      return {uri: clip(raw?.uri ?? (typeof selection === 'string' ? selection : ''), 4096),
        mimeType: typeof raw?.mimeType === 'string' && raw.mimeType ? clip(raw.mimeType, 120) : null,
        text: typeof raw?.text === 'string' ? clip(raw.text, 16000) : null,
        blob: typeof raw?.blob === 'string' ? clip(raw.blob, 160000) : null,
        truncated: raw?.truncated === true, size: count(raw?.size)}
    },
    resourceWatches(input) {
      const dto = fields(input, ['id']), id = idOf(dto.id)
      resourceReady(id)
      try { return watchView(resourceWatches?.(id)) } catch (error) { watchFailure(error) }
    },
    async setResourceWatch(input) {
      const dto = fields(input, ['id', 'uri', 'enabled']), id = idOf(dto.id)
      if (typeof dto.uri !== 'string' || !dto.uri || dto.uri.length > 4096 || /[\r\n\0]/.test(dto.uri)) invalid('资源地址不合法')
      const enabled = boolean(dto.enabled)
      resourceReady(id)
      try { return watchView(await setResourceWatch?.(id, dto.uri, enabled)) } catch (error) { watchFailure(error) }
    },
    async getPrompt(input) {
      const dto = fields(input, ['id', 'name', 'args']), id = idOf(dto.id), name = dto.name
      if (typeof name !== 'string' || !name || name.length > 256) invalid('提示词名称不合法')
      const server = find(snapshot(), id)
      if (!autoConnect() || !isActive()) fail('RUNTIME_NOT_READY')
      if (!server.enabled) fail('SERVER_DISABLED')
      const args = dto.args === undefined ? [] : (() => {
        if (!Array.isArray(dto.args) || dto.args.length > 16) invalid('提示词参数须为数组，最多 16 项')
        return dto.args.map(row => {
          const pair = fields(row, ['name', 'value'])
          const argName = checkConfig(() => text(pair.name, 64))
          if (!argName) invalid('参数名不能为空')
          if (typeof pair.value !== 'string' || pair.value.length > 2000) invalid('参数值须为字符串，最多 2000 字符')
          return {name: argName, value: pair.value}
        })
      })()
      let raw
      try { raw = await getPrompt(id, name, args) } catch (error) {
        fail(error?.code === 'unsupported' ? 'UNSUPPORTED' : 'PROMPT_FAILED', error?.message)
      }
      return {description: typeof raw?.description === 'string' ? clip(raw.description, 512) : null,
        messages: (Array.isArray(raw?.messages) ? raw.messages : []).slice(0, 10).flatMap(message => {
          if (!record(message) || (message.role !== 'user' && message.role !== 'assistant')) return []
          return [{role: message.role, text: clip(typeof message.text === 'string' ? message.text : '', 16000)}]
        })}
    },
    async statsOverview(input) {
      const dto = fields(input, ['days'])
      if (!Number.isSafeInteger(dto.days) || dto.days < 1 || dto.days > 30) invalid('统计范围须为 1 到 30 天')
      const raw = statsOverview ? await statsOverview(dto.days) : null
      if (!record(raw)) return {days: [], totals: {calls: 0, failures: 0, durationMs: 0}, failureRate: 0, top: [], slow: [], servers: []}
      return {days: (Array.isArray(raw.days) ? raw.days : []).slice(0, 30).flatMap(row => {
        if (!record(row) || typeof row.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) return []
        return [{date: row.date, calls: count(row.calls), failures: count(row.failures)}]
      }),
      totals: record(raw.totals) ? {calls: count(raw.totals.calls), failures: count(raw.totals.failures), durationMs: count(raw.totals.durationMs)}
        : {calls: 0, failures: 0, durationMs: 0},
      failureRate: typeof raw.failureRate === 'number' && raw.failureRate >= 0 && raw.failureRate <= 1 ? raw.failureRate : 0,
      top: (Array.isArray(raw.top) ? raw.top : []).slice(0, 12).flatMap(row => record(row) && isToolName(row.tool)
        ? [{tool: clip(row.tool, 1024), calls: count(row.calls), failures: count(row.failures),
          avgMs: count(row.avgMs), maxMs: count(row.maxMs)}] : []),
      slow: (Array.isArray(raw.slow) ? raw.slow : []).slice(0, 8).flatMap(row => {
        if (!record(row) || !isToolName(row.tool) || !time(row.at)) return []
        return [{tool: clip(row.tool, 1024), serverId: idOf(row.serverId), at: time(row.at),
          durationMs: count(row.durationMs), ok: row.ok === true}]
      }),
      // Per-server heartbeat: outcome-only samples for servers that still use a
      // valid ID. An unknown ID drops that row instead of failing the whole view.
      servers: (Array.isArray(raw.servers) ? raw.servers : []).slice(0, 32).flatMap(row => {
        if (!record(row) || typeof row.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(row.id) || badNames.has(row.id)) return []
        const recent = (Array.isArray(row.recent) ? row.recent : []).slice(0, 12).flatMap(item =>
          record(item) && time(item.at) != null ? [{at: time(item.at), ok: item.ok === true}] : [])
        return recent.length ? [{id: row.id, recent}] : []
      })}
    },
    logTail(input) {
      const dto = fields(input, ['id']), id = idOf(dto.id)
      find(snapshot(), id)
      const raw = logTail ? logTail(id) : {level: null, lines: []}
      return {level: typeof raw?.level === 'string' ? clip(raw.level, 16) : null,
        lines: (Array.isArray(raw?.lines) ? raw.lines : []).slice(0, 300).flatMap(row => {
          if (!record(row) || !time(row.at) || typeof row.level !== 'string' || !row.level) return []
          const body = typeof row.data === 'string' ? row.data
            : row.data === undefined || row.data === null ? '' : JSON.stringify(row.data) ?? ''
          return [{at: time(row.at), level: clip(row.level, 16), logger: typeof row.logger === 'string' && row.logger ? clip(row.logger, 64) : null, data: clip(body, 4000)}]
        })}
    },
    async logConfig(input) {
      const dto = fields(input, ['id', 'level']), id = idOf(dto.id), level = dto.level
      if (!logLevels.has(level)) invalid('日志级别须为 debug、info、notice、warning、error、critical、alert 或 emergency')
      const server = find(snapshot(), id)
      if (!autoConnect() || !isActive()) fail('RUNTIME_NOT_READY')
      if (!server.enabled) fail('SERVER_DISABLED')
      let applied
      try { applied = await setLogLevel(id, level) } catch (error) {
        fail(error?.code === 'unsupported' ? 'UNSUPPORTED' : 'INVALID_INPUT', error?.message)
      }
      return {level: typeof applied === 'string' ? clip(applied, 16) : null, lines: []}
    },
    healthView(raw) {
      if (!record(raw)) return {enabled: false, intervalMinutes: 10, autoDisableAfterFaults: 0, lastTickAt: null, log: [], servers: []}
      return {
        enabled: raw.enabled === true,
        intervalMinutes: Number.isSafeInteger(raw.intervalMinutes) && raw.intervalMinutes >= 1 && raw.intervalMinutes <= 360 ? raw.intervalMinutes : 10,
        autoDisableAfterFaults: Number.isSafeInteger(raw.autoDisableAfterFaults) && raw.autoDisableAfterFaults >= 0 && raw.autoDisableAfterFaults <= 10 ? raw.autoDisableAfterFaults : 0,
        lastTickAt: time(raw.lastTickAt),
        log: (Array.isArray(raw.log) ? raw.log : []).slice(0, 20).flatMap(row => {
          if (!record(row) || typeof row.serverId !== 'string' || typeof row.kind !== 'string' || !time(row.at)) return []
          return [{at: row.at, serverId: idOf(row.serverId), kind: clip(row.kind, 24), ...textField('code', row.code, 96)}]
        }),
        servers: (record(raw.perServer) ? Object.entries(raw.perServer) : []).slice(0, 32).flatMap(([id, per]) => {
          if (!record(per) || typeof id !== 'string') return []
          return [{id, faults: count(per.faults), lastFaultAt: time(per.lastFaultAt), lastOkAt: time(per.lastOkAt),
            kind: typeof per.lastKind === 'string' ? clip(per.lastKind, 24) : ''}]
        }),
      }
    },
    healthStatus() { return this.healthView(healthStatus?.()) },
    async healthConfig(input) {
      const dto = fields(input, ['enabled', 'intervalMinutes', 'autoDisableAfterFaults'])
      const enabled = boolean(dto.enabled)
      if (!Number.isSafeInteger(dto.intervalMinutes) || dto.intervalMinutes < 1 || dto.intervalMinutes > 360) invalid('间隔须为 1 到 360 分钟之间的整数')
      if (!Number.isSafeInteger(dto.autoDisableAfterFaults) || dto.autoDisableAfterFaults < 0 || dto.autoDisableAfterFaults > 10) invalid('自动停用阈值须为 0 到 10 之间的整数（0 为关闭）')
      const applied = healthApply ? await healthApply({enabled, intervalMinutes: dto.intervalMinutes,
        autoDisableAfterFaults: dto.autoDisableAfterFaults}) : undefined
      return this.healthView(applied)
    },
  })
}
