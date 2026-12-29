import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { CodexRuntimeController } from '../plugin.mjs';

const model = id => ({ id, supportedReasoningEfforts: [], serviceTiers: [] });
const identity = email => ({ account: { type: 'chatgpt', email } });
const drain = () => new Promise(resolve => setImmediate(resolve));
function deferred() {
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  return { promise, resolve };
}
async function fixture(t, { start, request } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const client = new EventEmitter();
  const calls = [];
  let account = identity('first@example.invalid');
  client.initialModels = { data: [model('unsafe-preflight')], nextCursor: 'ignored-preflight-page' };
  client.start = async () => start?.(client);
  client.close = async () => {};
  client.request = async (method, params) => {
    calls.push([method, params]);
    // No business IO can escape this mock allowlist.
    assert.ok(['account/read', 'model/list', 'thread/list'].includes(method), method);
    if (method === 'account/read') assert.deepEqual(params, { refreshToken: false });
    if (request) {
      const result = request(method, params, client);
      if (result !== undefined) return result;
    }
    if (method === 'account/read') return structuredClone(account);
    return { data: method === 'model/list' ? [model(account.account?.email ?? 'must-not-request')] : [], nextCursor: null };
  };
  const controller = new CodexRuntimeController({ client });
  const reloads = [], accounts = [], updates = [];
  controller.onReload = payload => reloads.push(payload.models.map(m => m.id));
  controller.on('notification', message => accounts.push(message.method));
  controller.on('modelsUpdated', models => updates.push(models.map(m => m.id)));
  t.after(() => controller.close());
  await controller.start('mock-codex');
  return { controller, runtime: controller.current.runtime, client, calls, reloads, accounts, updates,
    account: value => { account = value; },
    tick: async () => { t.mock.timers.tick(25); await drain(); } };
}

test('startup notifications cannot publish unfenced preflight; connected lifecycle reads all pages and notifies directory', async t => {
  let startupRead = true;
  const f = await fixture(t, {
    start: client => client.emit('notification', { method: 'account/updated', params: {} }),
    request(method, params, client) {
      if (method === 'account/read' && startupRead) {
        startupRead = false;
        // Reproduce notification after initialize captured its generation.
        client.emit('notification', { method: 'account/updated', params: {} });
        return identity('first@example.invalid');
      }
      if (method === 'model/list') return params.cursor === null
        ? { data: [model('actual-a')], nextCursor: 'page-2' }
        : { data: [model('actual-a'), model('actual-b'), { ...model('hidden'), hidden: true }], nextCursor: null };
    },
  });
  assert.deepEqual(f.runtime.models, []);
  assert.equal(f.calls.filter(([method]) => method === 'model/list').length, 0);
  await f.tick();
  assert.deepEqual(f.controller.listModels().map(m => m.id), ['actual-a', 'actual-b']);
  assert.deepEqual(f.reloads, [[], ['actual-a', 'actual-b']]);
  assert.deepEqual(f.updates, [['actual-a', 'actual-b']]);
  assert.deepEqual(f.calls.filter(([m]) => m === 'model/list').map(([, p]) => p.cursor), [null, 'page-2']);
  const count = f.calls.length;
  t.mock.timers.tick(60_000);
  await drain();
  assert.equal(f.calls.length, count, 'no polling after success');
});

test('account burst immediately invalidates old identity, debounces one fetch and forwards all account events', async t => {
  const f = await fixture(t);
  await f.tick();
  f.reloads.length = 0;
  const before = f.calls.length;
  f.account(identity('second@example.invalid'));
  for (const method of ['account/updated', 'account/login/completed', 'account/updated']) {
    f.client.emit('notification', { method, params: {} });
    assert.deepEqual(f.controller.listModels(), []);
    assert.equal(f.runtime.account, null);
  }
  assert.equal(f.calls.length, before);
  await f.tick();
  assert.deepEqual(f.reloads, [[], [], [], ['second@example.invalid']]);
  assert.deepEqual(f.accounts, ['account/updated', 'account/login/completed', 'account/updated']);
  assert.equal(f.calls.length - before, 3);
});

test('account change during blocked auto page fences late values and queues only one singleflight successor', async t => {
  const late = deferred();
  let pages = 0;
  const f = await fixture(t, { request(method) {
    if (method === 'model/list' && ++pages === 1) return late.promise;
  } });
  await f.tick();
  f.account(identity('new@example.invalid'));
  for (let n = 0; n < 20; n++) f.client.emit('notification', { method: 'account/updated', params: {} });
  await f.tick();
  assert.equal(pages, 1, 'no overlap while old request is blocked');
  late.resolve({ data: [model('late-old')] });
  await drain();
  assert.deepEqual(f.runtime.models, []);
  await f.tick();
  assert.equal(pages, 2);
  assert.deepEqual(f.updates, [['new@example.invalid']]);
});

test('signed-out lifecycle stays empty without model/list or fabricated catalog', async t => {
  const f = await fixture(t);
  await f.tick();
  const pages = f.calls.filter(([method]) => method === 'model/list').length;
  f.account({ account: null });
  f.client.emit('notification', { method: 'account/updated', params: {} });
  await f.tick();
  assert.deepEqual(f.runtime.models, []);
  assert.equal(f.calls.filter(([method]) => method === 'model/list').length, pages);
  const count = f.calls.length;
  t.mock.timers.tick(60_000);
  await drain();
  assert.equal(f.calls.length, count);
});

test('explicit refresh consumes pending automatic work and still invokes onReload exactly once', async t => {
  const f = await fixture(t);
  await f.controller.refreshModels();
  assert.deepEqual(f.reloads, [['first@example.invalid']]);
  assert.deepEqual(f.updates, []);
  const count = f.calls.length;
  await f.tick();
  assert.equal(f.calls.length, count);
});

test('explicit action supersedes blocked automatic page without late directory publication', async t => {
  const late = deferred();
  let pages = 0;
  const f = await fixture(t, { request(method) {
    if (method === 'model/list') return ++pages === 1 ? late.promise : { data: [model('explicit')] };
  } });
  await f.tick();
  await f.controller.refreshModels();
  late.resolve({ data: [model('late-auto')] });
  await drain();
  await f.tick();
  assert.deepEqual(f.reloads, [['explicit']]);
  assert.deepEqual(f.updates, []);
  assert.equal(pages, 2);
});

test('account change during explicit refresh queues recovery without overlapping or reviving the old identity', async t => {
  const late = deferred();
  let pages = 0;
  const f = await fixture(t, { request(method) {
    if (method === 'model/list' && ++pages === 1) return late.promise;
  } });
  const explicit = f.controller.refreshModels();
  const rejected = assert.rejects(explicit, error =>
    ['CODEX_CLI_MODELS_STALE', 'CODEX_CLI_RUNTIME_CHANGED'].includes(error.code));
  await drain();
  f.account(identity('recovered@example.invalid'));
  f.client.emit('notification', { method: 'account/updated', params: {} });
  await f.tick();
  assert.equal(pages, 1);
  late.resolve({ data: [model('wrong-account')] });
  await rejected;
  assert.deepEqual(f.runtime.models, []);
  await f.tick();
  assert.deepEqual(f.reloads, [[], ['recovered@example.invalid']]);
  assert.equal(pages, 2);
});

test('failed automatic read makes one attempt, keeps invalidated catalog empty and does not retry', async t => {
  const f = await fixture(t, { request(method) {
    if (method === 'model/list') throw new Error('mock unavailable');
  } });
  await f.tick();
  assert.deepEqual(f.runtime.models, []);
  assert.deepEqual(f.reloads, []);
  const count = f.calls.length;
  t.mock.timers.tick(60_000);
  await drain();
  assert.equal(f.calls.length, count);
  assert.match(f.runtime.diagnostics.at(-1), /Automatic model catalog read failed/);
});

test('public runtime status reports actual catalog count without leaking identity or model IDs', async t => {
  const f=await fixture(t);
  assert.deepEqual(f.controller.status().modelCatalog,{initialized:true,refreshing:true,count:0});
  await f.tick();
  const status=f.controller.status();assert.deepEqual(status.modelCatalog,{initialized:true,refreshing:false,count:1});
  assert.equal(JSON.stringify(status).includes('first@example.invalid'),false);
});

test('close cancels debounce and fences a pending page with no directory publication', async t => {
  for (const inFlight of [false, true]) {
    const late = deferred();
    const f = await fixture(t, { request(method) {
      if (method === 'model/list') return late.promise;
    } });
    if (inFlight) await f.tick();
    await f.controller.close();
    const count = f.calls.length;
    late.resolve({ data: [model('closed')] });
    await drain();
    await f.tick();
    assert.equal(f.calls.length, count);
    assert.deepEqual(f.reloads, []);
    assert.deepEqual(f.runtime.models, []);
    assert.equal(f.runtime.catalogRefreshTimer, null);
    t.mock.timers.reset();
  }
});
