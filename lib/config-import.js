import { createHash } from 'node:crypto'
import { record } from './store.js'

const reserved = new Set(['__proto__', 'constructor', 'prototype'])
const interpolation = /\$\{[^}]*\}/
const transports = new Map([['stdio', 'stdio'], ['http', 'streamable-http'], ['streamable-http', 'streamable-http'], ['sse', 'sse']])

function importId(name) {
  if (/^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(name) && !reserved.has(name)) return name
  const slug = name.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^[^A-Za-z]+/, '') || 'mcp'
  return `${slug.slice(0, 19)}-${createHash('sha256').update(name).digest('hex').slice(0, 12)}`
}

const literal = value => {
  if (typeof value !== 'string') throw Error('第三方配置的地址、程序、参数或凭据值须为字符串')
  if (interpolation.test(value)) throw Error('第三方配置含变量引用；请先替换为当前 DSH 主机使用的值')
  return value
}
const pairs = value => {
  if (value === undefined) return []
  if (!record(value) || Object.keys(value).length > 16) throw Error('第三方请求头或环境变量须为键值表，最多 16 项')
  return Object.entries(value).map(([name, value]) => ({ name, value: literal(value) }))
}

function adaptServer(label, raw) {
  const name = label.trim()
  if (!name || reserved.has(name) || !record(raw)) throw Error('第三方配置包含无效条目')
  const hasCommand = Object.hasOwn(raw, 'command'), hasUrl = Object.hasOwn(raw, 'url')
  const declared = raw.type ?? raw.transport
  const transport = declared === undefined ? (hasCommand ? 'stdio' : 'streamable-http') : transports.get(declared)
  if (!transport || hasCommand === hasUrl || (transport === 'stdio') !== hasCommand) {
    throw Error('第三方条目须指定一个 stdio 程序或 HTTP/SSE 地址')
  }
  const headers = pairs(raw.headers), env = pairs(raw.env)
  const server = { id: importId(name), name: name.slice(0, 80), transport, headers, env, enabled: false, requireApproval: true }
  if (hasCommand) {
    const args = raw.args ?? []
    if (headers.length || !Array.isArray(args) || args.length > 64) throw Error('第三方 stdio 启动参数或请求头不受支持')
    return { ...server, command: literal(raw.command), args: args.map(literal), cwd: literal(raw.cwd ?? '') }
  }
  if (env.length || raw.args !== undefined || raw.cwd !== undefined) throw Error('HTTP/SSE 条目不能设置本地进程参数')
  return { ...server, url: literal(raw.url) }
}

export function parseImportDocument(content) {
  let document
  try { document = JSON.parse(content.replace(/^\uFEFF/, '')) }
  catch { throw Error('导入内容不是有效的 JSON') }
  const usable = value => value.length >= 1 && value.length <= 32
  if (record(document) && Array.isArray(document.servers) && !Object.hasOwn(document, 'mcpServers')) {
    if (document.version !== undefined && document.version !== 1) throw Error('不支持该 MCP 管理器备份版本')
    if (!usable(document.servers)) throw Error('导入文件需包含 1 到 32 个服务器')
    return { external: false, servers: document.servers }
  }
  if (!record(document) || (Object.hasOwn(document, 'mcpServers') && Object.hasOwn(document, 'servers'))) {
    throw Error('请选择本插件备份或包含 mcpServers／servers 的第三方 JSON')
  }
  const map = document.mcpServers ?? document.servers
  if (!record(map)) throw Error('请选择本插件备份或包含 mcpServers／servers 的第三方 JSON')
  const entries = Object.entries(map)
  if (!usable(entries)) throw Error('导入文件需包含 1 到 32 个服务器')
  return { external: true, servers: entries.map(([name, raw]) => adaptServer(name, raw)) }
}
