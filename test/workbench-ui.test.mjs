import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import manifest from '../package.json' with { type: 'json' };
import React, { act } from 'react';
import Renderer from 'react-test-renderer';
import { createUi } from '../src/workbench/ui.js';
import { styles } from '../src/workbench/styles.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { Page, locale } = createUi(React);
const { createElement: h } = React;
const now = 1742229892000;
const endpoints = {
  connection: { target: 'mcp.example.invalid:8443', serverInfo: { name: 'MCP fixture', version: '2.1' }, retries: 0, nextRetryAt: null, resources: 3, prompts: 2 },
  tools: { rows: [], total: 0 },
  activity: { stats: { calls: 0, failures: 0, active: 0 }, history: [] },
  config: { url: 'https://mcp.example.invalid/mcp/v1', command: '', args: [], cwd: '', timeoutMs: 60000, headers: [], env: [] },
};
const row = (id, parts = {}) => ({ id, name: id, enabled: true, transport: 'streamable-http', status: 'disconnected', error: null,
  lastCheck: null, counts: { tools: 0, enabledTools: 0 }, refreshing: false, ...parts });
const list = (revision, servers, parts = {}) => ({ revision, active: true, autoConnect: true, servers, ...parts });
const response = (revision, server, section, data = endpoints[section]) => ({
  revision, server: { requireApproval: true, ...server }, section, detail: data,
});
const fail = code => Object.assign(new Error('mock transport message'), { code });
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
};
const text = node => typeof node === 'string' ? node : node.type === 'style' ? '' : node.children.map(text).join('');
const all = (view, type, props = {}) => view.root.findAll(node => node.type === type
  && Object.entries(props).every(([key, value]) => node.props[key] === value));
const clickEvent = () => ({ currentTarget: { isConnected: true, disabled: false, focus() {} }, preventDefault() {}, stopPropagation() {} });
const button = (view, label) => {
  const found = all(view, 'button').find(node => text(node) === label);
  assert.ok(found, `button ${label}`);
  return found;
};
const labelled = (view, label) => {
  const found = all(view, 'button', { 'aria-label': label });
  assert.equal(found.length, 1, `one button with aria-label ${label}`);
  return found[0];
};
const action = (node, event = clickEvent()) => act(async () => {
  assert.ok(!node.props.disabled, `${text(node)} available`);
  node.props.onClick(event);
});
const click = (view, label) => action(button(view, label));
const clickAria = (view, label) => action(labelled(view, label));
function field(view, label) {
  const labelNode = all(view, 'label').find(node => text(node) === label);
  assert.ok(labelNode, `field ${label}`);
  return labelNode.props.htmlFor
    ? view.root.findAll(node => typeof node.type === 'string' && node.props.id === labelNode.props.htmlFor)[0]
    : labelNode.findByType('input');
}
const change = (node, value) => act(async () => node.props.onChange({ target: { value, checked: value } }));
const submit = view => act(async () => all(view, 'form')[0].props.onSubmit(clickEvent()));
const tableNames = view => all(view, 'button', { className: 'mwb-row-open' }).map(text);
const pane = view => all(view, 'div', { className: 'mwb-shell' })[0].props['data-pane'];
function fixture(initial, handlers = {}) {
  let current = initial;
  // Dashboard and health reads are recorded separately from panel-data RPCs so
  // the existing call-sequence assertions keep their exact meaning.
  const calls = [], aggregateCalls = [], healthCalls = [], statsCalls = [];
  const bucket = method => method === 'aggregate' ? aggregateCalls : method === 'healthStatus' ? healthCalls
    : method === 'statsOverview' ? statsCalls : calls;
  const api = { async call(...args) {
    const [method, input] = args;
    bucket(method).push(args);
    if (method === 'overview') assert.equal(args.length, 1, 'overview has no RPC argument');
    if (Object.hasOwn(handlers, method)) return handlers[method](input);
    if (method === 'aggregate') return { runtimeReady: true, generatedAt: now, configPath: '/home/user/.dsh/mcp/config.yaml',
      servers: (current?.servers ?? []).map(server => ({ id: server.id, calls: 0, failures: 0, active: 0, tools: server.counts?.tools ?? 0 })),
      byTool: [], conflicts: [] };
    if (method === 'healthStatus') return { enabled: false, intervalMinutes: 10, autoDisableAfterFaults: 0, lastTickAt: null, log: [], servers: [] };
    if (method === 'statsOverview') return { days: [], totals: { calls: 0, failures: 0, durationMs: 0 }, failureRate: 0, top: [], slow: [] };
    if (method === 'overview') return current;
    if (method === 'getServer') return response(current.revision, current.servers.find(server => server.id === input.id), input.section);
    throw Error('unexpected method: ' + method);
  } };
  return { api, calls, aggregateCalls, healthCalls, set(next) { current = next; } };
}
async function mount(context, api, lang = 'en') {
  const t = key => {
    assert.ok(Object.hasOwn(locale[lang], key), 'missing translation: ' + lang + '.' + key);
    return locale[lang][key];
  };
  const element = a => h(Page, { api: a, t });
  const focus = [];
  let view;
  await act(async () => {
    view = Renderer.create(element(api), { createNodeMock: spec => ({ isConnected: true, disabled: false,
      focus: () => focus.push(spec.type + ':' + (typeof spec.props.children === 'string' ? spec.props.children : '')),
    }) });
  });
  context.after(() => act(async () => view.unmount()));
  return { view, focus, update: next => act(async () => view.update(element(next))) };
}

test('bundle surface and a single responsive server list with a compact filter row, search and sorts', async context => {
  const initial = deferred();
  const backend = fixture(null, { overview: () => initial.promise });
  const { view, focus } = await mount(context, backend.api);
  assert.ok(Object.keys(locale.en).every(key => typeof locale.en[key] === 'string' && typeof locale.zh[key] === 'string'));
  assert.deepEqual(Object.keys(locale.en).sort(), Object.keys(locale.zh).sort());
  const bundle = await readFile(new URL('../dist/workbench.js', import.meta.url), 'utf8');
  assert.doesNotMatch(bundle, /^\s*import\s/m, 'the shipped factory must not depend on Node/browser imports');
  assert.match(bundle, /\bfunction createUi\(React\)/);
  assert.match(styles, /@container mwb \(min-width:66rem\)/);
  assert.match(styles, /@container mwb \(max-width:48rem\)[\s\S]*?data-pane=detail[^\n]*display:none/);
  assert.match(styles, /overflow-wrap:anywhere/);
  assert.match(styles, /--dsw-alias-state-business-primary/);
  assert.doesNotMatch(styles, /overflow:\s*(auto|scroll)/);
  assert.match(styles, /@container seg \(max-width:4\.4rem\)/);
  assert.match(styles, /--dsw-alias-bg-skeleton/);
  assert.match(styles, /@keyframes mwb-shimmer/);
  assert.match(styles, /prefers-reduced-motion:reduce/);
  assert.doesNotMatch(styles, /gradient/);
  assert.doesNotMatch(styles, /text-transform/);
  assert.doesNotMatch(styles, /\.mwb-(?:card|brick)\{[^}]*box-shadow/, 'flat surfaces: no drop shadows on cards');
  assert.match(styles, /\.mwb-heartbeat\{display:inline-flex/, 'heartbeat strip is styled');
  assert.match(styles, /\.mwb-drawer\{display:grid/, 'secondary flows open in a drawer');
  assert.match(styles, /\.mwb-bento\{display:grid/, 'overview uses a bento grid');
  assert.doesNotMatch(styles, /mwb-table|mwb-fleet/, 'the five-column table and the duplicate card wall are gone');
  for (let index = 1; index <= 8; index++) assert.match(styles, new RegExp('--wb-cat-' + index + ':oklch\\('), 'palette slot ' + index);
  assert.match(styles, /prefers-color-scheme:dark\)\{\.mwb-shell\{--wb-cat-1:oklch\(/);
  assert.match(styles, /\.mwb-grid\[data-dash=true\]/);
  assert.match(styles, /\[data-scroll=y\] \.mwb-grid\{flex:1;min-block-size:0;overflow:hidden/);
  assert.match(styles, /mwb-statusbar\{display:flex/);
  assert.match(styles, /\.mwb-playground/);
  assert.match(styles, /\.mwb-io/);
  assert.match(styles, /\.mwb-health/);
  assert.match(text(view.root), /Reading servers/);
  const skeleton = all(view, 'div', { className: 'mwb-skeleton' });
  assert.equal(skeleton.length, 1, 'skeleton region renders before the first data');
  assert.equal(skeleton[0].props['aria-busy'], true);
  assert.equal(skeleton[0].children.length, 5, 'five skeleton rows');
  assert.equal(skeleton[0].children[0].children.length, 2, 'two bars per skeleton row');
  const alpha = row('Alpha', { status: 'connected', counts: { tools: 12, enabledTools: 11 }, lastCheck: { at: now, durationMs: 16, ok: true } });
  const beta = row('Beta', { status: 'error', transport: 'sse', error: { code: 'auth-rejected' }, lastCheck: { at: now - 60, durationMs: 21, ok: false } });
  const long = 'LongName'.repeat(10);
  const third = row('Gamma', { name: long, enabled: false });
  const snapshot = list(8, [alpha, beta, third]);
  backend.set(snapshot);
  await act(async () => initial.resolve(snapshot));
  assert.equal(pane(view), 'directory');
  assert.deepEqual(backend.calls, [['overview']]);
  assert.equal(all(view, 'div', { className: 'mwb-skeleton' }).length, 0, 'skeleton clears once data arrives');
  assert.equal(all(view, 'div', { className: 'mwb-distribution', role: 'group' }).length, 1, 'one filter row');
  const segments = all(view, 'button', { className: 'mwb-segment' });
  assert.equal(segments.length, 6, 'six filter segments');
  assert.ok(segments.every(node => node.props.style === undefined), 'segments keep an even width; the number carries the count');
  assert.equal(all(view, 'button', { 'data-group': 'offline' })[0].props['data-zero'], true, 'empty groups are dimmed, never collapsed');
  assert.equal(all(view, 'button', { 'data-group': 'fault' })[0].props['aria-pressed'], false);
  assert.equal(all(view, 'button', { 'data-group': 'fault' })[0].props['aria-label'], 'Needs attention: 1');
  assert.equal(all(view, 'table').length, 0, 'the five-column table is gone');
  assert.equal(all(view, 'ul', { className: 'mwb-server-list', role: 'list' }).length, 1, 'one server list');
  assert.deepEqual(tableNames(view), ['Beta', 'Alpha', long]);
  assert.equal(all(view, 'span', { className: 'mwb-heartbeat' }).length, 3, 'one heartbeat strip per row');
  assert.equal(all(view, 'i', { className: 'mwb-beat' })[0].props['data-tone'], 'none', 'no ledger entry renders idle slots');
  assert.match(text(all(view, 'span', { className: 'mwb-heartbeat' })[0].props['aria-label']), /No calls recorded yet/);
  assert.equal(text(all(view, 'button', { 'data-group': 'online' })[0]), 'Online1');
  assert.equal(text(all(view, 'button', { 'data-group': 'fault' })[0]), 'Needs attention1');
  assert.match(text(view.root), /Authentication failed/);
  await change(field(view, 'Sort'), 'tools');
  assert.equal(tableNames(view)[0], 'Alpha');
  await action(all(view, 'button', { 'data-group': 'fault' })[0]);
  assert.deepEqual(tableNames(view), ['Beta']);
  await change(field(view, 'Search servers'), 'not-in-directory');
  assert.match(text(view.root), /No servers match your filters/);
  await click(view, 'Clear filters');
  await click(view, 'Alpha');
  assert.equal(pane(view), 'detail');
  assert.deepEqual(backend.calls[1], ['getServer', { id: 'Alpha', section: 'connection' }]);
  assert.equal(focus.at(-1), 'h2:Alpha');
  assert.equal(all(view, 'ul', { className: 'mwb-server-list' }).length, 1, 'narrow and wide share the same list');
  assert.match(text(view.root), /mcp\.example\.invalid:8443/);
  await click(view, 'Back to servers');
  assert.equal(pane(view), 'directory');
});

test('each section and schema is lazy; obsolete route results are ignored', async context => {
  const connection = deferred(), tools = deferred(), schema = deferred();
  const first = row('Alpha', { status: 'connected' }), second = row('Beta', { status: 'connected' });
  const actual = { name: 'catalog_search', description: 'Search records', enabled: true, requireApproval: true, writable: true, stamp: 'catalog-1' };
  const backend = fixture(list(5, [first, second]), {
    getServer({ id, section }) {
      if (id === 'Alpha' && section === 'connection') return connection.promise;
      if (id === 'Alpha' && section === 'tools') return tools.promise;
      const server = id === 'Alpha' ? first : second;
      return response(5, server, section, section === 'tools' ? { rows: [actual], total: 1 } : endpoints[section]);
    },
    getToolSchema() { return schema.promise; },
  });
  const { view } = await mount(context, backend.api);
  await click(view, 'Alpha');
  assert.match(text(view.root), /Reading this section/);
  await click(view, 'Tools');
  await click(view, 'Beta');
  assert.deepEqual(backend.calls.slice(1), [['getServer', { id: 'Alpha', section: 'connection' }],
    ['getServer', { id: 'Alpha', section: 'tools' }], ['getServer', { id: 'Beta', section: 'connection' }]]);
  await act(async () => {
    connection.resolve(response(5, first, 'connection', { ...endpoints.connection, target: 'older.example.invalid' }));
    tools.reject(fail('INTERNAL'));
  });
  assert.doesNotMatch(text(view.root), /older\.example\.invalid|request failed/);
  const connectionTab = all(view, 'button', { role: 'tab', 'aria-selected': true })[0];
  await act(async () => connectionTab.props.onKeyDown({ ...clickEvent(), key: 'ArrowRight' }));
  assert.equal(text(all(view, 'button', { role: 'tab', 'aria-selected': true })[0]), 'Tools');
  assert.equal(backend.calls.filter(([method]) => method === 'getToolSchema').length, 0);
  await clickAria(view, 'Input definition: catalog_search');
  assert.deepEqual(backend.calls.at(-1), ['getToolSchema', { id: 'Beta', name: 'catalog_search', stamp: 'catalog-1' }]);
  await click(view, 'Activity');
  await act(async () => schema.resolve({ name: actual.name, schemaJson: 'obsolete schema', truncated: true }));
  assert.doesNotMatch(text(view.root), /obsolete schema/);
  assert.match(text(view.root), /No calls recorded/);
});

test('tools search, redacted text preview and explicit approval; live section, not directory, gates policy', async context => {
  const initial = row('Alpha');
  const live = { ...initial, status: 'connected' };
  let revision = 11;
  let editable = { name: 'safe_search', description: 'Find artifacts', enabled: true, requireApproval: true, writable: true, stamp: 'safe-search-v1' };
  const readonly = { name: 'read_only', description: 'Read artifacts', enabled: false, requireApproval: true, writable: false, stamp: null };
  const backend = fixture(list(revision, [initial]), {
    getServer({ section }) {
      return response(revision, live, section, section === 'tools' ? { rows: [editable, readonly], total: 2 } : endpoints[section]);
    },
    getToolSchema({ name }) { return { name, truncated: true, schemaJson: '{\n  "type": "object",' }; },
    setToolPolicy(input) {
      editable = { ...editable, enabled: input.enabled, requireApproval: input.requireApproval };
      backend.set(list(++revision, [initial]));
    },
  });
  const { view } = await mount(context, backend.api);
  await click(view, 'Alpha');
  await click(view, 'Tools');
  assert.equal(labelled(view, 'Enabled: read_only').props.disabled, true);
  assert.equal(labelled(view, 'Input definition: read_only').props.disabled, true);
  assert.equal(labelled(view, 'Enabled: safe_search').props.disabled, false);
  await change(field(view, 'Search tools'), 'find');
  assert.doesNotMatch(text(view.root), /read_only/);
  await clickAria(view, 'Input definition: safe_search');
  assert.equal(text(all(view, 'pre')[0]), '{\n  "type": "object",');
  assert.match(text(view.root), /Partial preview/);
  await clickAria(view, 'Require approval: safe_search');
  assert.equal(backend.calls.filter(call => call[0] === 'setToolPolicy').length, 0);
  assert.match(text(view.root), /Remove the approval requirement/);
  await click(view, 'Confirm');
  assert.deepEqual(backend.calls.slice(-3), [['setToolPolicy', { revision: 11, id: 'Alpha', name: 'safe_search', stamp: 'safe-search-v1', enabled: true, requireApproval: false }],
    ['overview'], ['getServer', { id: 'Alpha', section: 'tools' }]]);
  assert.equal(field(view, 'Search tools').props.value, 'find');
  assert.equal(labelled(view, 'Require approval: safe_search').props['aria-checked'], false);
});

test('activity uses only this run metadata, clips history, and config wraps the full address', async context => {
  const server = row('Alpha', { status: 'connected' });
  const longUrl = 'https://mcp.example.invalid/' + 'segment'.repeat(150);
  const backend = fixture(list(4, [server]), {
    getServer({ section }) {
      if (section === 'activity') return response(4, server, section, { stats: { calls: 42, failures: 3, active: 2 }, history:
        Array.from({ length: 25 }, (_, index) => ({ tool: 'call_' + index, at: now - index, durationMs: 23, ok: index !== 0,
          code: index === 0 ? 'timeout' : undefined, internalPayload: 'NEVER_RENDER_ME' })) });
      return response(4, server, section, section === 'config' ? { ...endpoints.config, url: longUrl,
        headers: [{ name: 'X-Example', hasValue: true }] } : endpoints[section]);
    },
  });
  const { view } = await mount(context, backend.api);
  await click(view, 'Alpha');
  assert.doesNotMatch(text(view.root), /segmentsegment|X-Example/);
  await click(view, 'Activity');
  assert.match(text(view.root), /Activity in this engine run.*Calls42Failures3In progress2/);
  assert.match(text(view.root), /call_19/);
  assert.doesNotMatch(text(view.root), /call_20|NEVER_RENDER_ME/);
  const timeline = all(view, 'ol', { className: 'mwb-history' })[0];
  assert.equal(timeline.children.length, 20, 'timeline keeps 20 entries');
  assert.equal(timeline.children[0].props['data-tone'], 'fault', 'failed calls get a fault dot');
  assert.equal(timeline.children[1].props['data-tone'], 'online', 'successful calls get an online dot');
  assert.ok(timeline.children[0].findAll(node => node.type === 'time').length >= 1, 'each row leads with relative time');
  await click(view, 'Configuration');
  assert.match(text(view.root), /segmentsegment/);
  assert.match(text(view.root), /X-ExampleHas saved value/);
  assert.equal(all(view, 'input', { type: 'password' }).length, 0);
});

test('mismatched revision cannot expose actions, write conflict keeps draft, and keep/clear pairs are exact', async context => {
  let revision = 20, checkedRevision = 21, saves = 0;
  let server = row('Alpha');
  const pending = deferred();
  const backend = fixture(list(revision, [server]), {
    getServer({ section }) {
      const config = { ...endpoints.config, headers: [{ name: 'X-Keep', hasValue: true }, { name: 'X-Clear', hasValue: true }],
        env: [{ name: 'FIXTURE', hasValue: true }] };
      return response(checkedRevision, server, section, section === 'config' ? config : endpoints[section]);
    },
    saveServer() { return ++saves === 1 ? pending.promise : { revision }; },
  });
  const { view } = await mount(context, backend.api);
  await click(view, 'Alpha');
  await click(view, 'Configuration');
  assert.match(text(view.root), /from different revisions/);
  assert.equal(all(view, 'button').some(candidate => text(candidate) === 'Edit configuration'), false);
  revision = checkedRevision = 22;
  backend.set(list(revision, [server]));
  await action(all(view, 'button').filter(candidate => text(candidate) === 'Reload workspace').at(-1));
  await click(view, 'Edit configuration');
  assert.equal(field(view, 'Server ID').props.readOnly, true);
  assert.equal(all(view, 'input', { value: 'X-Keep' })[0].props.readOnly, true);
  assert.equal(all(view, 'input', { type: 'password' }).length, 0);
  await change(field(view, 'Display name'), 'unsaved display name');
  await clickAria(view, 'Change value: X-Clear');
  await clickAria(view, 'Change value: FIXTURE');
  const passwords = all(view, 'input', { type: 'password' });
  assert.ok(passwords.every(password => password.props.value === ''));
  await change(passwords[1], 'replacement fixture');
  await act(async () => { const handler = all(view, 'form')[0].props.onSubmit; handler(clickEvent()); handler(clickEvent()); });
  assert.equal(saves, 1);
  const draftCall = backend.calls.find(call => call[0] === 'saveServer')[1];
  assert.equal(draftCall.revision, 22);
  assert.deepEqual(draftCall.server.headers, [{ name: 'X-Keep', keep: true }, { name: 'X-Clear', value: '' }]);
  assert.deepEqual(draftCall.server.env, [{ name: 'FIXTURE', value: 'replacement fixture' }]);
  revision = checkedRevision = 23;
  server = { ...server, name: 'externally edited' };
  backend.set(list(revision, [server]));
  await act(async () => pending.reject(fail('REVISION_CONFLICT')));
  assert.equal(field(view, 'Display name').props.value, 'unsaved display name');
  assert.equal(button(view, 'Save configuration').props.disabled, true);
  await submit(view);
  assert.equal(saves, 1);
  await click(view, 'Discard draft and reopen');
  assert.equal(field(view, 'Display name').props.value, 'externally edited');
  assert.equal(all(view, 'input', { type: 'password' }).length, 0);
  await submit(view);
  assert.equal(backend.calls.findLast(call => call[0] === 'saveServer')[1].revision, 23);
});

test('service errors stay within the panel; creates are off and require approval; requests do not claim success', async context => {
  let snapshot = list(2, []), unavailable = true;
  const backend = fixture(null, {
    overview() { if (unavailable) throw fail('FORBIDDEN'); return snapshot; },
    getServer({ id, section }) { return response(snapshot.revision, snapshot.servers.find(server => server.id === id), section); },
    saveServer({ server }) { snapshot = list(3, [row(server.id, { enabled: server.enabled, status: 'disabled' })]); },
    setServerEnabled({ enabled }) { snapshot = list(4, [{ ...snapshot.servers[0], enabled, status: 'disconnected' }]); },
    connect() { snapshot = list(4, [{ ...snapshot.servers[0], status: 'reconnecting' }]); },
  });
  const { view } = await mount(context, backend.api, 'zh');
  assert.match(text(view.root), /没有管理权限/);
  assert.equal(button(view, '新增服务器').props.disabled, true);
  unavailable = false;
  await click(view, '刷新工作台');
  await click(view, '新增服务器');
  assert.equal(field(view, '保存后启用').props.checked, false);
  assert.equal(field(view, '工具默认需审批').props.checked, true);
  await change(field(view, '服务器 ID'), 'new-server');
  await change(field(view, '服务器 URL'), 'https://mcp.example.invalid/mcp');
  await submit(view);
  assert.equal(button(view, '请求连接').props.disabled, true);
  await click(view, '启用服务器');
  snapshot = { ...snapshot, active: false };
  await click(view, '刷新工作台');
  assert.equal(button(view, '请求连接').props.disabled, true);
  snapshot = { ...snapshot, active: true, autoConnect: true };
  await click(view, '刷新工作台');
  await click(view, '请求连接');
  assert.deepEqual(backend.calls.find(call => call[0] === 'connect'), ['connect', { id: 'new-server', revision: 4 }]);
  assert.match(text(view.root), /已请求连接/);
  assert.match(text(view.root), /重连中/);
  assert.equal(button(view, '请求连接').props.disabled, true);
});

test('late overview results do not replace the latest response or another API scope', async context => {
  const older = deferred(), newer = deferred(), previous = deferred();
  let reads = 0;
  const backend = fixture(null, { overview() {
    return [list(2, [row('Initial')]), older.promise, newer.promise, previous.promise][reads++];
  } });
  const { view, update } = await mount(context, backend.api);
  await act(async () => { const reload = button(view, 'Reload workspace').props.onClick; reload(); reload(); });
  await act(async () => newer.resolve(list(5, [row('Latest')])));
  await act(async () => older.reject(fail('FORBIDDEN')));
  assert.deepEqual(tableNames(view), ['Latest']);
  await click(view, 'Reload workspace');
  await update(fixture(list(1, [row('OtherScope')])).api);
  await act(async () => previous.resolve(list(6, [row('Obsolete')])));
  assert.deepEqual(tableNames(view), ['OtherScope']);
});

test('a same-revision replacement invalidates an open approval and a Host rejection is never retried', async context => {
  const server = row('Alpha', { status: 'connected' });
  let stamp = 'epoch-one';
  const backend = fixture(list(51, [server]), {
    getServer({ section }) {
      return response(51, server, section, section === 'tools' ? { total: 1, rows: [
        { name: 'lookup', description: 'Look up records', enabled: true, requireApproval: true, writable: true, stamp },
      ] } : endpoints[section]);
    },
    setToolPolicy() { throw fail('TOOL_CHANGED'); },
  });
  const { view } = await mount(context, backend.api);
  await click(view, 'Alpha');
  await click(view, 'Tools');
  await clickAria(view, 'Require approval: lookup');
  stamp = 'epoch-two';
  await click(view, 'Reload workspace');
  assert.equal(button(view, 'Confirm').props.disabled, true);
  assert.match(text(view.root), /The tool definition changed/);
  assert.equal(backend.calls.filter(([method]) => method === 'setToolPolicy').length, 0);
  await click(view, 'Cancel');
  await clickAria(view, 'Require approval: lookup');
  stamp = 'epoch-three';
  await click(view, 'Confirm');
  const writes = backend.calls.filter(([method]) => method === 'setToolPolicy');
  assert.equal(writes.length, 1);
  assert.equal(writes[0][1].stamp, 'epoch-two');
  assert.match(text(view.root), /The tool definition changed/);
  assert.doesNotMatch(text(view.root), /epoch-(one|two|three)/);
});

test('background status follows an accepted request without repeating writes and stops at edit', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  let alpha = row('Alpha');
  let state = list(61, [alpha]);
  const backend = fixture(null, {
    overview() { return state; },
    getServer({ section }) { return response(61, alpha, section); },
    connect() { alpha = { ...alpha, status: 'connecting' }; state = list(61, [alpha]); return { revision: 61, accepted: true }; },
    refresh() { return { revision: 61, accepted: true }; },
  });
  const { view } = await mount(context, backend.api);
  await click(view, 'Alpha');
  await click(view, 'Request connection');
  assert.match(text(view.root), /Connection requested/);
  assert.equal(button(view, 'Request connection').props.disabled, true);
  alpha = { ...alpha, status: 'connected', lastCheck: { at: now, durationMs: 12, ok: true } };
  state = list(61, [alpha]);
  await act(async () => context.mock.timers.tick(900));
  assert.equal(button(view, 'Request catalog refresh').props.disabled, false);
  assert.deepEqual(backend.calls.filter(([method]) => method === 'connect'), [['connect', { id: 'Alpha', revision: 61 }]]);
  await click(view, 'Request catalog refresh');
  assert.deepEqual(backend.calls.filter(([method]) => method === 'refresh'), [['refresh', { id: 'Alpha', revision: 61 }]]);
  await click(view, 'Configuration');
  await click(view, 'Edit configuration');
  await change(field(view, 'Display name'), 'keep this draft');
  const before = backend.calls.length;
  await act(async () => context.mock.timers.tick(35000));
  assert.equal(backend.calls.length, before);
  assert.equal(field(view, 'Display name').props.value, 'keep this draft');
});

test('status follow is bounded and an in-flight background reply cannot publish after changing server', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const alpha = row('Alpha', { status: 'connected' }), beta = row('Beta');
  const inFlight = deferred();
  let deferRead = false;
  const backend = fixture(list(62, [alpha, beta]), {
    overview() { return deferRead ? inFlight.promise : list(62, [alpha, beta]); },
    refresh() { return { revision: 62, accepted: true }; },
  });
  const { view } = await mount(context, backend.api);
  await click(view, 'Alpha');
  await click(view, 'Request catalog refresh');
  const prior = backend.calls.filter(([method]) => method === 'overview').length;
  for (const delay of [900, 1700, 3300, 6500, 12000, 65000]) await act(async () => context.mock.timers.tick(delay));
  assert.equal(backend.calls.filter(([method]) => method === 'overview').length, prior + 5);
  await click(view, 'Request catalog refresh');
  deferRead = true;
  await act(async () => context.mock.timers.tick(900));
  await click(view, 'Beta');
  await act(async () => inFlight.resolve(list(63, [{ ...alpha, name: 'Avoided obsolete state' }, beta])));
  assert.ok(tableNames(view).includes('Alpha'));
  assert.ok(!tableNames(view).includes('Avoided obsolete state'));
});

test('the overview shows a KPI strip, a bento with ranking, conflicts and health, and never repeats the server list', async context => {
  const aggregate = { runtimeReady: true, generatedAt: now, configPath: '/home/user/.dsh/mcp/config.yaml',
    servers: [{ id: 'Alpha', calls: 7, failures: 1, active: 1, tools: 12 }, { id: 'Beta', calls: 3, failures: 3, active: 0, tools: 4 }],
    byTool: Array.from({ length: 10 }, (_, index) => ({ tool: 'tool_' + index, calls: 10 - index, failures: index === 0 ? 1 : 0,
      lastAt: now - (index + 1) * 1000, lastDurationMs: 12 })),
    conflicts: [{ tool: 'shared_tool', servers: ['Alpha', 'Beta'] }] };
  const stats = { days: [], totals: { calls: 0, failures: 0, durationMs: 0 }, failureRate: 0, top: [], slow: [],
    servers: [{ id: 'Alpha', recent: [{ at: now - 2000, ok: true }, { at: now - 1000, ok: false }, { at: now, ok: true }] }] };
  const backend = fixture(list(9, [row('Alpha', { status: 'connected', counts: { tools: 12, enabledTools: 11 },
    lastCheck: { at: now, durationMs: 9, ok: true }, tags: ['prod', 'edge'] }),
    row('Beta', { status: 'error', transport: 'sse', error: { code: 'auth-rejected' } })]), { aggregate: () => aggregate, statsOverview: () => stats });
  const { view } = await mount(context, backend.api);
  assert.equal(all(view, 'section', { className: 'mwb-dashboard' }).length, 1, 'overview renders when runtime is ready');
  assert.equal(all(view, 'div', { className: 'mwb-grid' })[0].props['data-dash'], true, 'grid flags the overview layout');
  assert.equal(all(view, 'div', { className: 'mwb-bento' }).length, 1, 'the cards sit in a bento grid');
  assert.equal(all(view, 'div', { className: 'mwb-brick' }).length, 6, 'six metric cells in the KPI strip');
  assert.match(text(view.root), /2Servers/);
  assert.match(text(view.root), /10Calls/);
  assert.match(text(view.root), /4Failures/);
  assert.equal(all(view, 'ol', { className: 'mwb-rank' })[0].children.length, 8, 'ranking clips to eight rows');
  assert.match(text(view.root), /2 more tools not listed/);
  assert.equal(all(view, 'i', { className: 'mwb-rank-bar' })[0].props.style.inlineSize, '100%', 'top tool bar is normalized to the max');
  assert.match(text(view.root), /Tool conflicts/);
  assert.match(text(view.root), /shared_tool/);
  assert.equal(all(view, 'ul', { className: 'mwb-server-list' })[0].children.length, 2, 'each server appears once, in the list');
  assert.equal(all(view, 'button').filter(candidate => text(candidate) === 'Alpha').length, 1, 'no second copy of a server on the canvas');
  const alphaRow = all(view, 'ul', { className: 'mwb-server-list' })[0].children.find(node => text(node).includes('Alpha'));
  const beats = alphaRow.findAll(node => node.type === 'i' && node.props.className === 'mwb-beat');
  assert.deepEqual(beats.map(node => node.props['data-tone']), [...Array(9).fill('none'), 'ok', 'fault', 'ok'], 'heartbeat shows the newest outcomes, oldest first, right-aligned');
  assert.equal(alphaRow.findAll(node => node.type === 'span' && node.props.className === 'mwb-heartbeat')[0].props['aria-label'], 'Last 3 calls: 2 succeeded, 1 failed');
  assert.ok(text(view.root).includes('v' + manifest.version));
  assert.match(text(view.root), /config\.yaml/);
  assert.equal(all(view, 'div', { className: 'mwb-statusbar' }).length, 1, 'persistent status bar');
  assert.match(text(view.root), /Engine running/);
  assert.equal(backend.aggregateCalls.length, 1, 'one aggregate read per overview cycle');
  await click(view, 'Alpha');
  assert.equal(all(view, 'section', { className: 'mwb-dashboard' }).length, 0, 'the detail pane replaces the overview');
});

test('tag chips filter the directory with OR semantics and combine with the group and search filters', async context => {
  const backend = fixture(list(12, [
    row('Alpha', { tags: ['prod', 'edge'] }),
    row('Beta', { transport: 'sse', tags: ['edge'] }),
    row('Gamma', { status: 'error', error: { code: 'timeout' }, tags: ['bench'] }),
  ]));
  const { view } = await mount(context, backend.api);
  const chip = name => {
    const found = all(view, 'button').filter(candidate => text(candidate) === name);
    assert.ok(found.length >= 1, 'chip ' + name);
    return found[0];
  };
  assert.equal(all(view, 'button').filter(candidate => text(candidate) === 'prod').length, 1, 'list chips render once');
  await action(chip('prod'));
  assert.deepEqual(tableNames(view), ['Alpha']);
  await action(chip('edge'));
  assert.deepEqual(tableNames(view), ['Alpha', 'Beta'], 'selected tags use OR semantics');
  assert.equal(chip('prod').props['aria-pressed'], true, 'active chips are pressed');
  await action(chip('prod'));
  assert.deepEqual(tableNames(view), ['Alpha', 'Beta'], 'deselecting one tag keeps the other');
  await action(chip('edge'));
  assert.deepEqual(tableNames(view), ['Gamma', 'Alpha', 'Beta'], 'clearing both tags restores the directory');
  await action(all(view, 'button', { 'data-group': 'fault' })[0]);
  assert.deepEqual(tableNames(view), ['Gamma'], 'tag filter coexists with the group filter');
  await action(all(view, 'button', { 'data-group': 'all' })[0]);
  await change(field(view, 'Search servers'), 'alpha');
  assert.deepEqual(tableNames(view), ['Alpha'], 'tag filter coexists with search');
});

test('a failing or not-ready aggregate degrades to the directory without empty dashboard bricks', async context => {
  let mode = 'fail';
  const backend = fixture(list(3, [row('Alpha')]), { aggregate() {
    if (mode === 'fail') throw fail('UNAVAILABLE');
    return { runtimeReady: false, generatedAt: now, configPath: '', servers: [], byTool: [], conflicts: [] };
  } });
  const { view } = await mount(context, backend.api);
  assert.equal(all(view, 'section', { className: 'mwb-dashboard' }).length, 0, 'no dashboard when the read fails');
  assert.equal(all(view, 'div', { className: 'mwb-brick' }).length, 0, 'no empty bricks');
  assert.deepEqual(tableNames(view), ['Alpha'], 'the directory still renders');
  assert.equal(all(view, 'div', { className: 'mwb-statusbar' }).length, 1, 'the status bar persists');
  assert.ok(text(view.root).includes('v' + manifest.version));
  assert.match(text(view.root), /Engine running/);
  mode = 'not-ready';
  await click(view, 'Reload workspace');
  assert.equal(all(view, 'section', { className: 'mwb-dashboard' }).length, 0, 'runtimeReady false keeps the directory only');
});

test('the playground builds arguments from the definition and routes approval through confirm', async context => {
  const initial = row('Alpha', { status: 'connected' });
  const live = { ...initial, status: 'connected' };
  const tool = { name: 'lookup', description: 'Look up records', enabled: true, requireApproval: true, writable: true, stamp: 'p1' };
  const schemaJson = '{"type":"object","properties":{"query":{"type":"string"},"limit":{"type":"number"},"deep":{"type":"boolean"},"filter":{"type":"object"}}}';
  const runs = [];
  const backend = fixture(list(30, [initial]), {
    getServer({ section }) { return response(30, live, section, section === 'tools' ? { rows: [tool], total: 1 } : endpoints[section]); },
    getToolSchema() { return { name: 'lookup', truncated: false, schemaJson }; },
    invokeTool(input) { runs.push(input);
      if (runs.length === 3) throw fail('INTERNAL');
      return input.confirmToken ? { approvalRequired: false, durationMs: 42, isError: false, text: 'lookup ok', truncated: false }
        : { approvalRequired: true, confirmToken: 'token-12345678' }; },
  });
  const { view } = await mount(context, backend.api);
  await click(view, 'Alpha');
  await click(view, 'Tools');
  await clickAria(view, 'Try it: lookup');
  await change(field(view, 'query'), 'kubernetes');
  await change(field(view, 'limit'), '5');
  await change(field(view, 'deep'), 'true');
  await change(field(view, 'filter'), '{"k":1}');
  await click(view, 'Run');
  assert.match(text(view.root), /Run this tool once\?/);
  await click(view, 'Confirm');
  assert.deepEqual(JSON.parse(runs[0].argsJson), { query: 'kubernetes', limit: 5, deep: true, filter: { k: 1 } });
  assert.equal(runs[1].confirmToken, 'token-12345678');
  assert.match(text(view.root), /lookup ok/);
  assert.match(text(view.root), /42 ms/);
  assert.doesNotMatch(text(view.root), /Run this tool once\?/);
  await click(view, 'Run');
  assert.match(text(view.root), /request failed/);
  assert.equal(field(view, 'query').props.value, 'kubernetes', 'a failed run keeps the form');
  await click(view, 'Run');
  assert.match(text(view.root), /Run this tool once\?/);
  await click(view, 'Confirm');
  assert.match(text(view.root), /lookup ok/);
  assert.equal(runs.filter(item => item.confirmToken).length, 2, 'approved runs carry the token');
});

test('save and test runs testServer and reports the observed result inline', async context => {
  let revision = 40;
  let server = row('Alpha');
  const backend = fixture(list(revision, [server]), {
    getServer({ section }) { return response(revision, server, section); },
    testServer(input) {
      revision = 41;
      server = { ...server, ...input.server, id: 'Alpha', status: 'connected', lastCheck: { at: now, durationMs: 7, ok: true } };
      backend.set(list(revision, [server]));
      return { revision, id: 'Alpha', status: 'connected', error: null, lastCheck: { at: now, durationMs: 7, ok: true }, durationMs: 123 };
    },
  });
  const { view } = await mount(context, backend.api);
  await click(view, 'Alpha');
  await click(view, 'Configuration');
  await click(view, 'Edit configuration');
  await change(field(view, 'Server URL'), 'https://mcp.example.invalid/mcp/v2');
  await click(view, 'Save and test');
  const call = backend.calls.find(item => item[0] === 'testServer')[1];
  assert.equal(call.mode, 'edit');
  assert.equal(call.server.id, 'Alpha');
  assert.equal(call.server.url, 'https://mcp.example.invalid/mcp/v2');
  assert.match(text(view.root), /123 ms/);
  assert.match(text(view.root), /Connection test/);
  assert.equal(button(view, 'Save and test').props.disabled, false);
  assert.ok(field(view, 'Server URL'), 'the draft stays open after the test');
});

test('the import and export panel gates full export and replace import behind confirmations', async context => {
  let revision = 50;
  const backend = fixture(list(revision, [row('Alpha'), row('Beta')]), {
    exportConfig({ mode }) { return { filename: mode === 'full' ? 'full.json' : 'redacted.json', contentJson: '{"servers":[]}', servers: 2, redacted: mode === 'redacted' }; },
    importConfig(input) { revision = 51; return { revision: 51, added: 1, updated: 2, replaced: input.mode === 'replace', servers: 3 }; },
  });
  const { view } = await mount(context, backend.api);
  await click(view, 'Import / export');
  await click(view, 'Export redacted');
  assert.deepEqual(backend.calls.find(item => item[0] === 'exportConfig')[1], { mode: 'redacted' });
  assert.match(text(view.root), /redacted\.json/);
  assert.match(text(view.root), /Downloaded the configuration of 2 servers\./);
  await click(view, 'Export with credentials');
  assert.match(text(view.root), /Export the configuration with credentials\?/);
  await click(view, 'Confirm');
  assert.equal(backend.calls.filter(item => item[0] === 'exportConfig')[1][1].mode, 'full');
  assert.match(text(view.root), /full\.json/);
  await change(field(view, 'Or paste JSON'), '{"servers":[]}');
  await click(view, 'Start import');
  assert.deepEqual(backend.calls.find(item => item[0] === 'importConfig')[1], { revision: 50, contentJson: '{"servers":[]}', mode: 'merge' });
  assert.match(text(view.root), /1 added/);
  assert.match(text(view.root), /2 updated/);
  const radios = all(view, 'input', { type: 'radio' });
  await change(radios[1], true);
  await click(view, 'Start import');
  assert.match(text(view.root), /Replace deletes every existing server\. Continue\?/);
  await click(view, 'Confirm');
  assert.equal(backend.calls.filter(item => item[0] === 'importConfig')[1][1].mode, 'replace');
  assert.match(text(view.root), /The directory was replaced\./);
});

test('the health card applies settings immediately and shows transitions and fault counts', async context => {
  let health = { enabled: false, intervalMinutes: 10, autoDisableAfterFaults: 0, lastTickAt: null, log: [], servers: [] };
  const backend = fixture(list(70, [row('Alpha')]), {
    healthStatus() { return health; },
    healthConfig(input) { health = { ...health, ...input, lastTickAt: now, log: [], servers: [] }; return health; },
  });
  const { view } = await mount(context, backend.api);
  assert.equal(backend.healthCalls.length, 1, 'one health read per overview cycle');
  assert.match(text(view.root), /Health checks are off\./);
  await click(view, 'Turn on checks');
  assert.deepEqual(backend.calls.find(item => item[0] === 'healthConfig')[1], { enabled: true, intervalMinutes: 10, autoDisableAfterFaults: 0 });
  assert.equal(backend.healthCalls.length, 2, 'the overview cycle re-reads health after configuring');
  await change(field(view, 'Interval (minutes)'), '15');
  assert.equal(backend.calls.filter(item => item[0] === 'healthConfig').at(-1)[1].intervalMinutes, 15);
  health = { enabled: true, intervalMinutes: 15, autoDisableAfterFaults: 2, lastTickAt: now,
    log: [{ at: now - 5000, serverId: 'alpha', kind: 'fault', code: 'timeout' }, { at: now - 2000, serverId: 'alpha', kind: 'recovered' }],
    servers: [{ id: 'alpha', faults: 3, lastFaultAt: now - 5000, lastOkAt: now - 2000, lastKind: 'recovered' }] };
  await click(view, 'Reload workspace');
  assert.match(text(view.root), /Fault/);
  assert.match(text(view.root), /Recovered/);
  assert.match(text(view.root), /3 faults/);
  assert.match(text(view.root), /timeout/);
  assert.equal(backend.healthCalls.length, 4, 'reload re-reads health once');
});

test('cloning opens a copy draft with saved config and templates prefill the editor', async context => {
  const initial = row('Alpha', { transport: 'stdio' });
  const backend = fixture(list(80, [initial]), {
    getServer({ section }) { return response(80, initial, section, section === 'config'
      ? { ...endpoints.config, command: '/usr/local/bin/alpha', args: ['--fast'], timeoutMs: 30000 } : endpoints[section]); },
  });
  const { view } = await mount(context, backend.api);
  await click(view, 'Clone');
  assert.equal(field(view, 'Server ID').props.value, 'Alpha-copy');
  assert.equal(field(view, 'Display name').props.value, 'Alpha copy');
  assert.equal(field(view, 'Launch program').props.value, '/usr/local/bin/alpha');
  assert.equal(field(view, 'Call timeout (ms)').props.value, '30000');
  await click(view, 'Exit editor');
  await click(view, 'Add from template');
  const dialog = () => all(view, 'section', { role: 'dialog' })[0];
  assert.ok(dialog(), 'templates open in a drawer');
  assert.match(text(dialog()), /Pick a template to open a pre-filled editor/);
  await act(async () => dialog().props.onKeyDown({ ...clickEvent(), key: 'Escape' }));
  assert.equal(all(view, 'section', { role: 'dialog' }).length, 0, 'Escape closes the drawer');
  await click(view, 'Add from template');
  await clickAria(view, 'Add from template: Playwright');
  assert.equal(all(view, 'section', { role: 'dialog' }).length, 0, 'picking a template closes the drawer');
  assert.equal(field(view, 'Launch program').props.value, 'npx @playwright/mcp@latest');
  assert.equal(field(view, 'Display name').props.value, 'Playwright');
  await click(view, 'Exit editor');
  await click(view, 'Add from template');
  await clickAria(view, 'Add from template: Exa');
  assert.equal(field(view, 'Server URL').props.value, 'https://mcp.exa.ai/mcp');
  assert.equal(field(view, 'Transport').props.value, 'streamable-http');
});
