import { randomUUID } from 'node:crypto';
import { SdkErrorCode, UriTemplate } from '@modelcontextprotocol/client';

const MAX_URI = 4096;
const MAX_VALUE = 1024;
const MAX_REFERENCES = 32;
const MAX_NAME = 128;
const MAX_WATCHES = 16;
const MAX_PENDING = 64;
const UPDATED = 'notifications/resources/updated';
const URI_LITERAL = /^[a-z0-9._~:/?#[\]@!$&'()*+,;=%-]*$/i;
const SCHEME = /^[a-z][a-z\d+.-]*:/i;
const BAD_ESCAPE = /%(?![a-f\d]{2})/i;
const OPERATORS = '+#./;?&';
const VARNAME = '(?:[a-z0-9_]|%[a-f0-9]{2})+';
const VARSPEC = new RegExp(`^(${VARNAME}(?:\\.${VARNAME})*)(?:\\*|:([1-9][0-9]{0,3}))?$`, 'i');
const SDK_SCALAR = new UriTemplate('{value}');
const SDK_RESERVED_SCALAR = new UriTemplate('{+value}');

function validLiteral(value) {
  return URI_LITERAL.test(value) && !BAD_ESCAPE.test(value);
}

function isAbsoluteUri(uri) {
  if (typeof uri !== 'string' || uri.length > MAX_URI || !SCHEME.test(uri)
      || !validLiteral(uri) || uri.indexOf('#') !== uri.lastIndexOf('#')) return false;
  return URL.canParse(uri);
}

function parseTemplate(template) {
  if (typeof template !== 'string' || template.length === 0 || template.length > MAX_URI) {
    throw new Error('Invalid resource template length or type');
  }
  const names = new Set();
  const parts = [];
  let refs = 0;
  let offset = 0;
  for (const match of template.matchAll(/\{([^{}]+)\}/g)) {
    const literal = template.slice(offset, match.index);
    if (!validLiteral(literal)) throw new Error('Invalid resource template literal');
    const expression = match[1];
    const op = OPERATORS.includes(expression[0]) ? expression[0] : '';
    const specs = expression.slice(op.length).split(',');
    refs += specs.length;
    if (refs > MAX_REFERENCES) throw new Error('Too many resource template variables');
    const variables = specs.map(spec => {
      const parsed = VARSPEC.exec(spec);
      if (!parsed || parsed[1].length > MAX_NAME) throw new Error('Invalid resource template variable');
      return { name: parsed[1], prefix: parsed[2] === undefined ? undefined : Number(parsed[2]) };
    });
    // The SDK 2.3.0 parser handles ordinary variable names but treats `;` and
    // `:prefix` as part of the name. Normalize those two before asking it.
    const exprNames = new UriTemplate(`{${op === ';' ? '?' : op}${variables.map(v => v.name).join(',')}}`).variableNames;
    exprNames.forEach(name => names.add(name));
    parts.push({ literal, op, variables });
    offset = match.index + match[0].length;
  }
  const tail = template.slice(offset);
  if (!validLiteral(tail)) throw new Error('Invalid resource template literal');
  if (names.size === 0 && !isAbsoluteUri(template)) throw new Error('Invalid absolute resource URI');
  return { names, parts, tail };
}

/** Returns distinct RFC 6570 names in first-occurrence order. */
export function resourceTemplateVariables(template) {
  return [...parseTemplate(template).names];
}

function encodeScalar(value, reserved) {
  if (!reserved) {
    return SDK_SCALAR.expand({ value }).replace(/[!'()*]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  }
  // Reserved expansions preserve valid percent triplets and the square bracket
  // delimiters; the SDK uses encodeURI, which encodes both of these.
  return value.split(/(%[a-f0-9]{2}|[\[\]])/i)
    .map((segment, index) => index % 2 ? segment : SDK_RESERVED_SCALAR.expand({ value: segment })).join('');
}

/** Expand only scalar strings. Unknown keys and non-data own properties are
 * rejected; omitted variables follow RFC 6570's undefined-value semantics. */
export function expandResourceTemplate(template, values = {}) {
  const { names, parts, tail } = parseTemplate(template);
  if (values === null || typeof values !== 'object' || Array.isArray(values)) {
    throw new Error('Invalid resource template values');
  }
  const proto = Object.getPrototypeOf(values);
  if (proto !== null && proto !== Object.prototype) throw new Error('Invalid resource template values');
  const scalars = new Map();
  for (const key of Reflect.ownKeys(values)) {
    if (!names.has(key)) throw new Error('Unknown resource template variable');
    const { value } = Object.getOwnPropertyDescriptor(values, key);
    if (typeof value !== 'string' || value.length > MAX_VALUE || !value.isWellFormed()) {
      throw new Error('Invalid resource template value');
    }
    scalars.set(key, value);
  }
  let result = '';
  for (const { literal, op, variables } of parts) {
    result += literal;
    const named = op === ';' || op === '?' || op === '&';
    const segments = [];
    for (const { name, prefix } of variables) {
      let value = scalars.get(name);
      if (value === undefined) continue;
      if (prefix !== undefined) value = [...value].slice(0, prefix).join('');
      const encoded = encodeScalar(value, op === '+' || op === '#');
      // SDK 2.3.0 omits the operator/escaping on multi-name non-query
      // expressions. Compose scalar expansions with RFC 6570 separators.
      segments.push(!named ? encoded : op === ';' && !encoded ? name : `${name}=${encoded}`);
    }
    if (segments.length) {
      const prefix = op === '+' ? '' : op;
      const separator = op === '?' || op === '&' ? '&' : './;'.includes(op) && op ? op : ',';
      result += prefix + segments.join(separator);
    }
    if (result.length > MAX_URI) throw new Error('Expanded resource URI is too long');
  }
  result += tail;
  if (!isAbsoluteUri(result)) throw new Error('Invalid absolute resource URI');
  return result;
}

const error = (code, message) => Object.assign(new Error(message), { code });
const cancelled = () => error('cancelled', 'Resource watch generation ended');
const unsupported = () => error('unsupported', 'Resource subscriptions are not supported');
const timedOut = () => error('timeout', 'Resource watch operation timed out');
const failed = () => error('watch-failed', 'Resource watch operation failed');
const closeHandle = handle => Promise.resolve().then(() => handle?.close?.()).catch(() => {});

/** Creates a resource-update handler and subscription state for one connected SDK client generation. */
export function createResourceWatches(client, generationSignal, { timeoutMs = 60000, isCurrent = () => true } = {}) {
  const timeout = Number.isFinite(timeoutMs) ? Math.max(1, Math.min(300000, Math.trunc(timeoutMs))) : 60000;
  const era = client?.getProtocolEra?.();
  const version = era === undefined ? client?.getNegotiatedProtocolVersion?.() : undefined;
  const modern = era === 'modern' || (typeof version === 'string' && version >= '2026-07-28');
  const watches = new Map();
  let disposed = false;
  let registered = false;
  let running;
  let serial = Promise.resolve();
  let pending = 0;
  const current = () => !generationSignal?.aborted && isCurrent();
  const eligible = client?.getServerCapabilities?.()?.resources?.subscribe === true
    && typeof client.setNotificationHandler === 'function'
    && (modern ? typeof client.listen === 'function' : typeof client.subscribeResource === 'function'
      && typeof client.unsubscribeResource === 'function');

  function dispose() {
    if (disposed) return;
    disposed = true;
    generationSignal?.removeEventListener('abort', dispose);
    running?.abort(cancelled());
    if (registered) {
      registered = false;
      try { client.removeNotificationHandler?.(UPDATED); } catch { /* Client may already be closed. */ }
    }
    const entries = [...watches.entries()];
    watches.clear();
    if (modern) {
      for (const [, entry] of entries) void closeHandle(entry.handle);
    } else if (entries.length && current()) {
      // On explicit disposal of a still-live generation, make a bounded,
      // best-effort teardown. On generation abort the owner closes the client.
      void serial.then(async () => {
        const deadline = AbortSignal.timeout(timeout);
        const signal = generationSignal ? AbortSignal.any([generationSignal, deadline]) : deadline;
        for (const [uri] of entries) {
          if (signal.aborted || !current()) break;
          try { await client.unsubscribeResource({ uri }, { signal, timeout }); } catch { /* Best effort only. */ }
        }
      }).catch(() => {});
    }
  }

  function live() {
    if (!disposed && !current()) dispose();
    return !disposed;
  }

  if (eligible && live()) {
    client.setNotificationHandler(UPDATED, note => {
      if (!live()) return;
      const entry = watches.get(note?.params?.uri);
      if (!entry) return;
      entry.token = randomUUID();
      entry.changedAt = Date.now();
    });
    registered = true;
    generationSignal?.addEventListener('abort', dispose, { once: true });
    live();
  }

  // Enforce an operation bound even when a transport fails to settle. SDK
  // listen's signal must remain valid after ACK, so cancel only on timeout or
  // pending-generation retirement; established streams are closed by handle.
  async function request(work, onLateResult) {
    const controller = new AbortController();
    const { signal } = controller;
    running = controller;
    const timer = setTimeout(() => controller.abort(timedOut()), timeout);
    let onAbort;
    const abort = new Promise((_, reject) => {
      onAbort = () => reject(signal.reason);
      signal.addEventListener('abort', onAbort, { once: true });
    });
    let cleanup;
    const cleanLate = () => { const job = cleanup; cleanup = undefined; job?.(); };
    const result = Promise.resolve().then(() => {
      signal.throwIfAborted();
      return work({ signal, timeout });
    }).then(value => {
      if (onLateResult) cleanup = () => onLateResult(value);
      if (signal.aborted) cleanLate();
      return value;
    });
    try {
      const value = await Promise.race([result, abort]);
      signal.throwIfAborted();
      return value;
    } catch (cause) {
      if (signal.aborted) {
        cleanLate();
        throw signal.reason;
      }
      if (cause?.code === SdkErrorCode.RequestTimeout) throw timedOut();
      throw failed();
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      running = undefined;
    }
  }

  async function apply(uri, enabled) {
    if (!live()) throw cancelled();
    const existing = watches.get(uri);
    if (enabled === Boolean(existing)) return;
    if (!enabled) {
      if (modern) {
        watches.delete(uri);
        await request(() => existing.handle.close());
      } else {
        await request(options => client.unsubscribeResource({ uri }, options));
        watches.delete(uri);
      }
      if (!live()) throw cancelled();
      return;
    }
    if (watches.size >= MAX_WATCHES) throw error('watch-limit', 'Too many resource watches');
    let handle;
    if (modern) {
      handle = await request(options => client.listen({ resourceSubscriptions: [uri] }, options), closeHandle);
      if (!live()) {
        void closeHandle(handle);
        throw cancelled();
      }
      const honored = handle?.honoredFilter?.resourceSubscriptions;
      if (!Array.isArray(honored) || honored.length !== 1 || honored[0] !== uri
          || typeof handle?.close !== 'function' || typeof handle?.closed?.then !== 'function') {
        void closeHandle(handle);
        throw error('unsupported', 'Resource subscription was not acknowledged');
      }
    } else {
      await request(options => client.subscribeResource({ uri }, options));
      if (!live()) throw cancelled();
    }
    const entry = { handle, token: randomUUID(), changedAt: null };
    watches.set(uri, entry);
    if (handle) {
      const ended = () => { if (watches.get(uri) === entry) watches.delete(uri); };
      void Promise.resolve(handle.closed).then(ended, ended);
    }
  }

  return {
    get supported() { return live() && registered; },
    async set(uri, enabled) {
      if (!live()) throw cancelled();
      if (!registered) throw unsupported();
      if (!isAbsoluteUri(uri)) throw error('invalid-uri', 'Invalid absolute resource URI');
      if (typeof enabled !== 'boolean') throw error('invalid-enabled', 'Invalid resource watch state');
      if (pending >= MAX_PENDING) throw error('watch-limit', 'Too many pending resource watch operations');
      pending++;
      const operation = serial.then(() => apply(uri, enabled));
      serial = operation.catch(() => {});
      try { await operation; } finally { pending--; }
    },
    list() {
      if (!live()) return [];
      return [...watches].map(([uri, { token, changedAt }]) => ({ uri, token, changedAt }));
    },
    dispose,
  };
}
