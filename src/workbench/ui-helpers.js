import { en } from './ui-locale.js';
import { isPortableAbsoluteCwd } from '../../lib/path-format.js';
import manifest from '../../package.json' with { type: 'json' };
export const statuses = ['connected', 'connecting', 'reconnecting', 'disconnected', 'disabled', 'error'];
export const transports = ['streamable-http', 'sse', 'stdio'];
export const conflictCodes = new Set(['CONFLICT', 'REVISION_CONFLICT', 'PAIR_NOT_FOUND']);
export const rpcErrors = {
  FORBIDDEN: 'forbidden', UNAVAILABLE: 'unavailable', INTERNAL: 'failed',
  NOT_READY: 'runtimeOff', RUNTIME_NOT_READY: 'runtimeOff', AUTO_CONNECT_DISABLED: 'masterOff', SERVER_DISABLED: 'serverDisabled',
  NOT_FOUND: 'missing', SERVER_NOT_FOUND: 'missing', TOOL_NOT_FOUND: 'missing', TOOL_CHANGED: 'toolChanged',
  SERVER_EXISTS: 'duplicateId', SERVER_LIMIT: 'serverLimit', INVALID_INPUT: 'invalidInput', VALIDATION: 'invalidInput',
  TARGET_CHANGED_WITH_CREDENTIALS: 'targetChanged', VAULT_UNAVAILABLE: 'vaultUnavailable', CREDENTIAL_WRITE_FAILED: 'vaultWriteFailed',
  TOOL_REVIEW_REQUIRED: 'toolReviewNeeded', TOOL_REVIEW_FAILED: 'toolReviewFailed', UNSUPPORTED: 'faultUnsupported', READ_FAILED: 'faultReadFailed', RESOURCE_TEMPLATE_INVALID: 'resTemplateFailed', RESOURCE_WATCH_FAILED: 'resWatchFailed',
  RESOURCE_WATCH_LIMIT: 'resWatchLimit', PROMPT_FAILED: 'faultPromptFailed',
};
export const localeOf = t => t('localeTag') === 'zh-CN' ? 'zh-CN' : 'en';
export const displayName = server => server.name || server.id;
export const statusOf = server => server.enabled === false ? 'disabled'
  : statuses.includes(server.status) ? server.status : 'disconnected';
export const transportLabel = (t, server) => transports.includes(server.transport) ? t('transport.' + server.transport) : server.transport;
export const errorCode = error => typeof error?.code === 'string' ? error.code.toUpperCase().replaceAll('-', '_') : '';
export const rpcErrorKey = (error, fallback = 'failed') => {
  const code = errorCode(error);
  return conflictCodes.has(code) ? 'conflict' : Object.hasOwn(rpcErrors, code) ? rpcErrors[code] : fallback;
};
export const viewErrorText = (t, error) => {
  const key = 'fault.' + (typeof error === 'string' ? error : error?.code?.toLowerCase().replaceAll('_', '-'));
  if (Object.hasOwn(en, key)) return t(key);
  const message = typeof error === 'string' ? error : error?.message;
  return typeof message === 'string' && message.trim() ? message.slice(0, 320) : t('viewError');
};
export const sections = ['connection', 'tools', 'activity', 'resources', 'prompts', 'logs', 'config'];
export const groups = ['all', 'online', 'fault', 'progress', 'offline', 'disabled'];
export const attentionRank = { fault: 0, progress: 1, offline: 2, online: 3, disabled: 4 };
export const sortKeys = ['attention', 'name', 'checked', 'tools'];
export const shortFaults = {
  'connection-failed': 'errConnectionShort', 'discovery-failed': 'errRefreshShort', 'credential-missing': 'errCredentialShort',
  'auth-rejected': 'errAuthShort', 'access-denied': 'errAccessShort', 'rate-limited': 'errQuotaShort', timeout: 'errTimeShort',
};
export const shortFault = (t, error) => {
  const code = error?.code;
  return Object.hasOwn(shortFaults, code) ? t(shortFaults[code]) : viewErrorText(t, error);
};
export const groupOf = server => {
  const status = statusOf(server);
  if (status === 'disabled') return 'disabled';
  if (status === 'connecting' || status === 'reconnecting') return 'progress';
  if (status === 'error' || server.error) return 'fault';
  return status === 'connected' ? 'online' : 'offline';
};
export const stamped = tool => typeof tool?.stamp === 'string' && tool.stamp.length > 0;
export const online = (overview, server) => overview?.active === true && overview.autoConnect === true && server?.enabled === true && statusOf(server) === 'connected';
export const number = (t, value) => Number.isFinite(value) ? value.toLocaleString(localeOf(t)) : '—';
export const duration = (t, value) => Number.isFinite(value) ? number(t, value) + ' ' + t('ms') : '—';
export const agoText = (t, key, value) => t(key).replace('{n}', number(t, value));
export const relative = (t, at) => {
  const seconds = Math.max(0, Math.floor((Date.now() - at) / 1000));
  if (seconds < 10) return t('relJustNow');
  if (seconds < 60) return agoText(t, 'relSec', seconds);
  if (seconds < 3600) return agoText(t, 'relMin', Math.max(1, Math.floor(seconds / 60)));
  if (seconds < 86400) return agoText(t, 'relHour', Math.floor(seconds / 3600));
  return agoText(t, 'relDay', Math.floor(seconds / 86400));
};
export const updated = (t, at) => {
  const seconds = Math.max(0, Math.floor((Date.now() - at) / 1000));
  if (seconds < 60) return t('updatedJustNow');
  if (seconds < 3600) return agoText(t, 'updatedMin', Math.max(1, Math.floor(seconds / 60)));
  if (seconds < 86400) return agoText(t, 'updatedHour', Math.floor(seconds / 3600));
  return agoText(t, 'updatedDay', Math.floor(seconds / 86400));
};
export const VERSION = 'v' + manifest.version;
// One stable categorical color index per tag name, so the same tag keeps the
// same data color everywhere (table chips, dashboard cards).
export const tagTone = tag => { let sum = 7; for (const ch of tag) sum = (sum * 31 + ch.charCodeAt(0)) % 100003; return sum % 8 + 1; };
export const middlePath = (value, max = 44) => value.length <= max ? value
  : value.slice(0, Math.ceil((max - 1) / 2)) + '…' + value.slice(-Math.floor((max - 1) / 2));
export const statusTone = status => status === 'connected' ? 'online' : status === 'error' ? 'fault'
  : status === 'connecting' || status === 'reconnecting' ? 'progress' : status === 'disabled' ? 'disabled' : 'offline';
export const cloneId = (id, taken) => {
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? '-copy' : '-copy-' + n;
    const candidate = id.slice(0, 32 - suffix.length) + suffix;
    if (!taken.includes(candidate)) return candidate;
  }
};
export const playgroundInfo = schemaJson => {
  try {
    const parsed = JSON.parse(schemaJson);
    if (parsed?.type === 'object' && parsed.properties && typeof parsed.properties === 'object' && !Array.isArray(parsed.properties)) return parsed;
  } catch { /* Truncated or unreadable definitions fall back to raw JSON. */ }
  return null;
};
export const downloadText = (filename, text) => {
  if (typeof document === 'undefined' || typeof URL?.createObjectURL !== 'function') return false;
  try {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url; link.download = filename; link.rel = 'noopener';
    document.body.append(link); link.click(); link.remove();
    URL.revokeObjectURL(url);
    return true;
  } catch { return false; }
};
// Built-in connection presets; credentials stay out of the source and are
// entered by the user after the editor opens.
export const TEMPLATES = [
  { key: 'exa', label: 'Exa', transport: 'streamable-http', url: 'https://mcp.exa.ai/mcp', hint: 'tplExa' },
  { key: 'context7', label: 'Context7', transport: 'streamable-http', url: 'https://mcp.context7.com/mcp', hint: 'tplContext7' },
  { key: 'github', label: 'GitHub MCP', transport: 'streamable-http', url: 'https://api.githubcopilot.com/mcp/', hint: 'tplGithub' },
  { key: 'playwright', label: 'Playwright', transport: 'stdio', command: 'npx @playwright/mcp@latest', hint: 'tplPlaywright' },
  { key: 'notion', label: 'Notion', transport: 'streamable-http', url: 'https://mcp.notion.com/mcp', hint: 'tplNotion' },
  { key: 'fetch', label: 'Fetch', transport: 'stdio', command: 'uvx mcp-server-fetch', hint: 'tplFetch' },
];
export const blankRead = () => ({ data: null, error: null, reading: false });
export const startModel = () => ({ overview: { ...blankRead(), reading: true }, view: blankRead(), schema: blankRead(),
  aggregate: blankRead(), health: blankRead(), stats: blankRead(), route: null, schemaName: null, pending: null });

export function makeDraft(server, config, revision, serial) {
  const savedPairs = rows => (rows ?? []).map(({ name, hasValue }, index) => ({
    key: 'saved-' + index, name, saved: true, hasValue: hasValue === true, keep: true, value: '',
  }));
  return {
    mode: server ? 'edit' : 'create', baseRevision: revision, serial, conflicted: false, error: null,
    beforeApproval: server?.requireApproval !== false,
    draft: {
      id: server?.id ?? '', name: server?.name ?? '', transport: server?.transport ?? 'streamable-http',
      url: config?.url ?? '', command: config?.command ?? '', argsText: JSON.stringify(config?.args ?? []), cwd: config?.cwd ?? '',
      enabled: server?.enabled === true, requireApproval: server?.requireApproval !== false,
      timeoutMs: String(config?.timeoutMs ?? 60000), headers: savedPairs(config?.headers), env: savedPairs(config?.env),
    },
  };
}

const reserved = new Set(['constructor', 'prototype', '__proto__']);
export function saveInput(editor, servers) {
  const draft = editor.draft;
  const id = draft.id.trim();
  if (!/^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(id) || reserved.has(id)) return { error: 'invalidId' };
  if (editor.mode === 'create') {
    if (servers.some(server => server.id === id)) return { error: 'duplicateId' };
    if (servers.length >= 32) return { error: 'serverLimit' };
  }
  const { transport, enabled, requireApproval } = draft;
  if (!transports.includes(transport)) return { error: 'invalidTransport' };
  let url = '', command = '', args = [], cwd = '';
  if (transport === 'stdio') {
    command = draft.command.trim();
    if (!command || command.length > 300 || /[\r\n\0]/.test(command)) return { error: 'invalidCommand' };
    try { args = JSON.parse(draft.argsText.trim() || '[]'); } catch { return { error: 'invalidArgs' }; }
    if (!Array.isArray(args) || args.length > 64 || args.some(arg => typeof arg !== 'string' || arg.length > 2000 || arg.includes('\0'))) return { error: 'invalidArgs' };
    cwd = draft.cwd.trim();
    if (cwd && (!isPortableAbsoluteCwd(cwd) || cwd.includes('\0') || cwd.length > 1000)) return { error: 'invalidCwd' };
  } else {
    url = draft.url.trim();
    try {
      const parsed = new URL(url);
      if (url.length > 2000 || !/^https?:\/\//i.test(url) || /[\r\n\0]/.test(url)
        || parsed.username || parsed.password || parsed.hash) return { error: 'invalidUrl' };
      for (const key of parsed.searchParams.keys()) if (/key|token|secret|password|authorization/i.test(key)) return { error: 'urlCredential' };
    } catch { return { error: 'invalidUrl' }; }
  }
  const timeoutMs = Number(draft.timeoutMs);
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 180000) return { error: 'invalidTimeout' };
  if ([...draft.headers, ...draft.env].some(row => !(row.saved && row.keep)
    && (row.value.length > 2000 || row.value !== row.value.trim() || /[\r\n\0]/.test(row.value)))) return { error: 'invalidPairValue' };
  function serializePairs(kind) {
    const rows = draft[kind];
    const seen = new Set();
    if (rows.length > 16) return null;
    const pairs = [];
    for (const row of rows) {
      const name = row.name.trim();
      const key = name.toLowerCase();
      const valid = kind === 'headers'
        ? /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name) && !/^(host|connection|content-length|transfer-encoding|cookie|set-cookie)$/i.test(name)
        : /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) && !/^(NODE_OPTIONS|NODE_PATH|LD_PRELOAD|LD_LIBRARY_PATH|DSH_.*)$/i.test(name);
      if (!valid || name.length > 128 || reserved.has(name) || seen.has(key)) return null;
      seen.add(key);
      pairs.push(row.saved && row.keep ? { name, keep: true } : { name, value: row.value });
    }
    return pairs;
  }
  const headers = serializePairs('headers');
  const env = serializePairs('env');
  if (!headers) return { error: 'invalidHeaders' };
  if (!env) return { error: 'invalidEnv' };
  return { input: { revision: editor.baseRevision, mode: editor.mode, server: {
    id, name: draft.name.trim() || id, transport, url, command, args, cwd, enabled, requireApproval, timeoutMs, headers, env,
  } } };
}
