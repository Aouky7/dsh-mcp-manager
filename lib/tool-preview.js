// Produce a workbench-sized, display-only JSON preview. Redact strings and
// keys before emitting them; never serialize the complete upstream payload.
export function formatToolResult(result, redact, limit = 8000) {
  let text = '', truncated = false
  const append = part => {
    const room = Math.max(0, limit - text.length)
    if (part.length <= room) { text += part; return true }
    const tail = part.charCodeAt(room - 1)
    if (room) text += part.slice(0, tail >= 0xd800 && tail <= 0xdbff ? room - 1 : room)
    truncated = true
    return false
  }
  const emit = (value, depth) => {
    if (depth > 24) { truncated = true; return false }
    if (typeof value === 'string') return append(JSON.stringify(redact(value)))
    if (value === null || typeof value !== 'object') return append(JSON.stringify(value) ?? 'null')
    const array = Array.isArray(value), entries = array ? value.entries() : Object.entries(value)
    if (!append(array ? '[' : '{')) return false
    let first = true
    for (const [key, item] of entries) {
      if (!append((first ? '\n' : ',\n') + '  '.repeat(depth + 1))) return false
      if (!array && !append(JSON.stringify(redact(key)) + ': ')) return false
      if (!emit(item, depth + 1)) return false
      first = false
    }
    return append((first ? '' : '\n' + '  '.repeat(depth)) + (array ? ']' : '}'))
  }
  if (result?.structuredContent && typeof result.structuredContent === 'object') {
    emit(result.structuredContent, 0)
    return {text, truncated, structured: true}
  }
  for (const block of Array.isArray(result?.content) ? result.content : []) {
    if (typeof block?.text !== 'string') continue
    const body = redact(block.text).trim()
    if (!body) continue
    if (text && !append('\n')) break
    if (!append(body)) break
  }
  return {text, truncated}
}
