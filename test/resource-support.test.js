import assert from 'node:assert/strict';
import test from 'node:test';
import { createResourceWatches, expandResourceTemplate, resourceTemplateVariables } from '../lib/resource-support.js';

const UPDATED = 'notifications/resources/updated';
const LIST_CHANGED = 'notifications/resources/list_changed';
const A = 'memo://store/a';
const B = 'memo://store/b';
const tick = () => new Promise(resolve => setImmediate(resolve));
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function sdk({ modern = false, capabilities = { resources: { subscribe: true } } } = {}) {
  const handlers = new Map([[LIST_CHANGED, () => {}]]);
  const events = [];
  const streams = [];
  const client = {
    getServerCapabilities: () => capabilities,
    getProtocolEra: () => modern ? 'modern' : 'legacy',
    setNotificationHandler(method, callback) { handlers.set(method, callback); },
    removeNotificationHandler(method) { handlers.delete(method); },
    async subscribeResource({ uri }, options) { events.push(['subscribe', uri, options]); },
    async unsubscribeResource({ uri }, options) { events.push(['unsubscribe', uri, options]); },
    async listen(filter, options) {
      events.push(['listen', filter, options]);
      const end = deferred();
      const stream = {
        honoredFilter: filter,
        closed: end.promise,
        closeCount: 0,
        async close() { this.closeCount++; end.resolve('local'); },
        finish: () => end.resolve('remote'),
      };
      streams.push(stream);
      return stream;
    },
  };
  return { client, handlers, events, streams, update: uri => handlers.get(UPDATED)?.({ params: { uri } }) };
}

const simplified = events => events.map(([kind, arg]) => [kind, arg]);

test('discovers distinct URI template variables in occurrence order and expands scalar operators', () => {
  const template = 'memo://store{/folder,id}{;mode,empty}{?q,id}{&page}{#section}';
  assert.deepEqual(resourceTemplateVariables(template), ['folder', 'id', 'mode', 'empty', 'q', 'page', 'section']);
  assert.equal(expandResourceTemplate(template, {
    folder: 'a/b', id: 'x,y', mode: 'read only', empty: '', q: "雪!'", page: '0', section: 'one/two',
  }), 'memo://store/a%2Fb/x%2Cy;mode=read%20only;empty?q=%E9%9B%AA%21%27&id=x%2Cy&page=0#one/two');
  assert.equal(expandResourceTemplate('memo://store/{a:2}{.v,v}{/path*}', { a: '😀雪x', v: 'x', path: 'a/b' }),
    'memo://store/%F0%9F%98%80%E9%9B%AA.x.x/a%2Fb');
  assert.equal(expandResourceTemplate('memo://store/{+path}{?optional}', { path: 'some/thing%20[1]%' }),
    'memo://store/some/thing%20[1]%25');
  assert.equal(expandResourceTemplate('file:///var/log/{name}', { name: 'local file' }), 'file:///var/log/local%20file');
  assert.deepEqual(resourceTemplateVariables('urn:example:test'), []);
  assert.equal(expandResourceTemplate('{+base}{/id}', { base: 'urn:example:base', id: 'x' }), 'urn:example:base/x');
  const own = JSON.parse('{"constructor":"a", "__proto__":"b"}');
  assert.equal(expandResourceTemplate('memo://store/{constructor}/{__proto__}', own), 'memo://store/a/b');
  assert.deepEqual(resourceTemplateVariables('memo://store/{domain.id,x%20y}'), ['domain.id', 'x%20y']);
});

test('rejects malformed, non-absolute, non-scalar and oversized template inputs', () => {
  for (const template of [null, '', 'memo://store/{', 'memo://store/}', 'memo://store/{}', 'memo://store/{{id}}',
    'memo://store/{a,,b}', 'memo://store/{a b}', 'memo://store/{a:0}', 'memo://store/{a:10000}',
    'memo://store/{a**}', 'memo://store/%zz/{x}', 'memo://store/{x}\n', '/plain',
    `memo://store/{${'x'.repeat(129)}}`, `memo://store/${'{x}'.repeat(33)}`, 'x'.repeat(4097)]) {
    assert.throws(() => resourceTemplateVariables(template), Error, String(template));
  }
  for (const values of [null, [], { x: ['one'] }, { x: {} }, { x: 4 }, { x: true }, { other: 'hello' },
    { x: 'x'.repeat(1025) }, { x: '\ud800' }, { get x() { throw new Error('unexpected getter'); } }]) {
    assert.throws(() => expandResourceTemplate('memo://store/{x}', values), /^Error: (Invalid|Unknown) resource/);
  }
  assert.throws(() => expandResourceTemplate('relative/{x}', { x: 'name' }), /absolute/);
  assert.throws(() => expandResourceTemplate('https://{host}', { host: '' }), /absolute/);
  assert.throws(() => expandResourceTemplate('memo://store/{x}/{x}', { x: '雪'.repeat(300) }), /too long/);
});

test('legacy subscribes via SDK, accepts only exact active URIs and does not replace list change handlers', async () => {
  const { client, events, handlers, update } = sdk();
  const listHandler = handlers.get(LIST_CHANGED);
  const watches = createResourceWatches(client, undefined, { timeoutMs: 900 });
  assert.equal(watches.supported, true);
  assert.deepEqual(watches.list(), []);
  await watches.set(A, true);
  await watches.set(A, true);
  assert.deepEqual(simplified(events), [['subscribe', A]]);
  assert.equal(events[0][2].timeout, 900);
  assert.ok(events[0][2].signal instanceof AbortSignal);
  const [initial] = watches.list();
  assert.equal(initial.uri, A);
  assert.equal(initial.changedAt, null);
  update(B);
  update(`${A}/child`);
  update(A.toUpperCase());
  assert.deepEqual(watches.list(), [initial]);
  update(A);
  const [update1] = watches.list();
  assert.notEqual(update1.token, initial.token);
  assert.ok(Number.isInteger(update1.changedAt));
  update(A);
  assert.notEqual(watches.list()[0].token, update1.token);
  await watches.set(A, false);
  update(A);
  await watches.set(A, true);
  assert.notEqual(watches.list()[0].token, initial.token);
  assert.equal(watches.list()[0].changedAt, null);
  watches.dispose();
  watches.dispose();
  assert.equal(watches.supported, false);
  assert.deepEqual(watches.list(), []);
  assert.equal(handlers.get(LIST_CHANGED), listHandler);
  assert.equal(handlers.has(UPDATED), false);
  await tick();
  assert.deepEqual(simplified(events), [['subscribe', A], ['unsubscribe', A], ['subscribe', A], ['unsubscribe', A]]);
});

test('legacy operation order, error recovery, bounds and input validation', async () => {
  const { client, events, update } = sdk();
  const ack = deferred();
  const subscribe = client.subscribeResource;
  client.subscribeResource = async (...args) => { await subscribe(...args); await ack.promise; };
  const watches = createResourceWatches(client);
  const subscribePending = watches.set(A, true);
  const unsubscribePending = watches.set(A, false);
  await tick();
  assert.deepEqual(simplified(events), [['subscribe', A]]);
  update(A);
  assert.deepEqual(watches.list(), []);
  ack.resolve();
  await Promise.all([subscribePending, unsubscribePending]);
  assert.deepEqual(simplified(events), [['subscribe', A], ['unsubscribe', A]]);
  assert.deepEqual(watches.list(), []);
  client.subscribeResource = async () => { throw new Error('peer data'); };
  await assert.rejects(watches.set(A, true), { code: 'watch-failed', message: 'Resource watch operation failed' });
  client.subscribeResource = subscribe;
  for (let i = 0; i < 16; i++) await watches.set(`${A}/${i}`, true);
  await assert.rejects(watches.set(B, true), { code: 'watch-limit' });
  await assert.rejects(watches.set('/relative', true), { code: 'invalid-uri' });
  await assert.rejects(watches.set(B, 'true'), { code: 'invalid-enabled' });
  await watches.set(`${A}/0`, false);
  await watches.set(B, true);
  assert.equal(watches.list().length, 16);
  watches.dispose();
});

test('the pending queue is bounded and drains on a legacy generation abort', async () => {
  const { client } = sdk();
  const generation = new AbortController();
  let calls = 0;
  client.subscribeResource = () => { calls++; return new Promise(() => {}); };
  const watches = createResourceWatches(client, generation.signal);
  const queued = Array.from({ length: 64 }, () => assert.rejects(watches.set(A, true), { code: 'cancelled' }));
  await assert.rejects(watches.set(B, true), { code: 'watch-limit' });
  generation.abort();
  await Promise.all(queued);
  assert.equal(calls, 1);
  assert.deepEqual(watches.list(), []);
});

test('unadvertised capabilities or missing era API do not register resource updates', async () => {
  for (const cause of ['capability', 'legacy', 'modern', 'handler']) {
    const { client, handlers } = sdk({ modern: cause === 'modern', capabilities: cause === 'capability'
      ? { resources: { listChanged: true } } : undefined });
    if (cause === 'legacy') delete client.unsubscribeResource;
    if (cause === 'modern') delete client.listen;
    if (cause === 'handler') delete client.setNotificationHandler;
    const watches = createResourceWatches(client);
    assert.equal(watches.supported, false);
    assert.equal(handlers.has(UPDATED), false);
    await assert.rejects(watches.set(A, true), { code: 'unsupported' });
    watches.dispose();
  }
});

test('modern uses one exact filter per URI, clears ended state and closes handles independently', async () => {
  const { client, events, streams, update } = sdk({ modern: true });
  const generation = new AbortController();
  const watches = createResourceWatches(client, generation.signal);
  await Promise.all([watches.set(A, true), watches.set(B, true)]);
  assert.deepEqual(simplified(events), [['listen', { resourceSubscriptions: [A] }], ['listen', { resourceSubscriptions: [B] }]]);
  update(B);
  assert.equal(watches.list()[0].changedAt, null);
  assert.notEqual(watches.list()[1].changedAt, null);
  const [oldA] = watches.list();
  streams[0].finish();
  await tick();
  assert.deepEqual(watches.list().map(row => row.uri), [B]);
  await watches.set(A, true);
  assert.notEqual(watches.list().find(row => row.uri === A).token, oldA.token);
  await watches.set(B, false);
  assert.equal(streams[1].closeCount, 1);
  assert.equal(streams[2].closeCount, 0);
  generation.abort();
  assert.deepEqual(watches.list(), []);
  await tick();
  assert.equal(streams[2].closeCount, 1);
});

test('modern rejects unhonored filters and closes the SDK handle', async () => {
  const { client, streams } = sdk({ modern: true });
  const listen = client.listen;
  client.listen = async (...args) => {
    const handle = await listen(...args);
    handle.honoredFilter = { resourceSubscriptions: [B] };
    return handle;
  };
  delete client.getProtocolEra;
  client.getNegotiatedProtocolVersion = () => '2026-07-28';
  const watches = createResourceWatches(client);
  await assert.rejects(watches.set(A, true), { code: 'unsupported' });
  await tick();
  assert.equal(streams[0].closeCount, 1);
  assert.deepEqual(watches.list(), []);
  watches.dispose();
});

test('generation abort cancels queued/in-flight work and closes a late modern handle', async () => {
  const { client, events, streams, handlers } = sdk({ modern: true });
  const generation = new AbortController();
  const ack = deferred();
  const listen = client.listen;
  client.listen = async (...args) => { const handle = await listen(...args); await ack.promise; return handle; };
  const watches = createResourceWatches(client, generation.signal);
  const first = assert.rejects(watches.set(A, true), { code: 'cancelled' });
  const queued = assert.rejects(watches.set(B, true), { code: 'cancelled' });
  await tick();
  generation.abort();
  await Promise.all([first, queued]);
  assert.equal(events.length, 1);
  assert.equal(events[0][2].signal.aborted, true);
  assert.equal(handlers.has(UPDATED), false);
  assert.deepEqual(watches.list(), []);
  ack.resolve();
  await tick();
  assert.equal(streams[0].closeCount, 1);
});

test('a timed-out modern listen that settles late does not clear its replacement', async () => {
  const { client, streams, events } = sdk({ modern: true });
  const ack = deferred();
  const listen = client.listen;
  client.listen = async (...args) => { const handle = await listen(...args); await ack.promise; return handle; };
  const watches = createResourceWatches(client, undefined, { timeoutMs: 15 });
  await assert.rejects(watches.set(A, true), { code: 'timeout' });
  assert.equal(events[0][2].signal.aborted, true);
  assert.deepEqual(watches.list(), []);
  client.listen = listen;
  await watches.set(A, true);
  const active = watches.list();
  assert.equal(events[1][2].signal.aborted, false);
  ack.resolve();
  await tick();
  assert.equal(streams[0].closeCount, 1);
  assert.equal(streams[1].closeCount, 0);
  assert.deepEqual(watches.list(), active);
  watches.dispose();
});

test('a stale generation clears state even when its signal did not abort', async () => {
  const { client, streams, update } = sdk({ modern: true });
  let current = true;
  const watches = createResourceWatches(client, new AbortController().signal, { isCurrent: () => current });
  await watches.set(A, true);
  current = false;
  update(A);
  assert.deepEqual(watches.list(), []);
  await assert.rejects(watches.set(A, true), { code: 'cancelled' });
  await tick();
  assert.equal(streams[0].closeCount, 1);
});
