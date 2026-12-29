import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { CodexSessionRuntime } from '../session-runtime.mjs';
import { CodexRuntimeController } from '../plugin.mjs';
import { CodexCliSettings } from '../codex-cli-settings.mjs';
import { createCodexCliSettingsHandler } from '../codex-cli-settings-route.js';
import { Readable } from 'node:stream';

const account = { account: { type: 'chatgpt', email: 'mock@example.invalid', planType: 'test' } };
const model = id => ({ id, displayName: id, supportedReasoningEfforts: [{ reasoningEffort: 'high' }], serviceTiers: [] });
function fixture(request) {
  const client = new EventEmitter();
  client.request = request;
  const runtime = new CodexSessionRuntime({ client });
  runtime.connectionStatus = { state: 'connected', changedAt: 1 };
  runtime.models = [model('old')];
  return { runtime, client };
}

test('explicit refresh paginates, deduplicates and atomically updates cache', async () => {
  const calls = [];
  const { runtime } = fixture(async (method, params) => {
    calls.push([method, params]);
    if (method === 'account/read') return account;
    return params.cursor === null ? { data: [model('a')], nextCursor: 'next' }
      : { data: [model('a'), model('b')], nextCursor: null };
  });
  assert.deepEqual(await runtime.refreshModels(), { state: 'ready', count: 2 });
  assert.deepEqual(runtime.models.map(m => m.id), ['a', 'b']);
  assert.deepEqual(calls.map(([method]) => method), ['account/read', 'model/list', 'model/list', 'account/read']);
  assert.equal(calls[1][1].limit, 50);
  assert.equal(calls[2][1].cursor, 'next');
  assert.ok(calls.filter(([method]) => method === 'account/read').every(([, params]) => params.refreshToken === false));
});

test('refresh respects hidden models and only displays server-returned IDs', async () => {
  const {runtime}=fixture(async method=>method==='account/read'?account:{data:[model('gpt-6.1-sol'),{...model('hidden-test'),hidden:true}],nextCursor:null});
  assert.deepEqual(await runtime.refreshModels(),{state:'ready',count:1});
  assert.deepEqual(runtime.models.map(m=>m.id),['gpt-6.1-sol']);
});

for (const [name, page, code] of [
  ['malformed data', { data: null }, 'MALFORMED'],
  ['malformed model', { data: [{ id: '' }] }, 'MALFORMED'],
  ['malformed cursor', { data: [], nextCursor: 4 }, 'MALFORMED'],
  ['repeated cursor', { data: [model('new')], nextCursor: 'same' }, 'CURSOR_REPEATED'],
]) test(name + ' refuses partial cache publication', async () => {
  const { runtime } = fixture(async method => method === 'account/read' ? account : page);
  await assert.rejects(runtime.refreshModels(), { code: `CODEX_CLI_MODELS_${code}` });
  assert.equal(runtime.models[0].id, 'old');
});

test('page cap refuses unbounded unique cursors', async () => {
  let pages = 0;
  const { runtime } = fixture(async method => method === 'account/read' ? account
    : { data: [], nextCursor: String(++pages) });
  await assert.rejects(runtime.refreshModels(), { code: 'CODEX_CLI_MODELS_PAGE_LIMIT' });
  assert.equal(pages, 100);
  assert.equal(runtime.models[0].id, 'old');
});

test('empty is a successful authoritative catalog, not malformed/unavailable', async () => {
  const { runtime } = fixture(async method => method === 'account/read' ? account : { data: [], nextCursor: null });
  assert.deepEqual(await runtime.refreshModels(), { state: 'empty', count: 0 });
  assert.deepEqual(runtime.models, []);
});

test('signed out never requests model list or logs in', async () => {
  const calls = [];
  const { runtime } = fixture(async method => { calls.push(method); return { account: null }; });
  await assert.rejects(runtime.refreshModels(), { code: 'CODEX_CLI_MODELS_ACCOUNT_REQUIRED' });
  assert.deepEqual(calls, ['account/read']);
});

test('late account notification rejects in-flight page and clears old account catalog', async () => {
  let resolve;
  const { runtime, client } = fixture(async method => method === 'account/read' ? account
    : new Promise(r => { resolve = r; }));
  const pending = runtime.refreshModels();
  await new Promise(r => setImmediate(r));
  client.emit('notification', { method: 'account/updated', params: {} });
  resolve({ data: [model('late')] });
  await assert.rejects(pending, { code: 'CODEX_CLI_MODELS_STALE' });
  assert.deepEqual(runtime.models, []);
});

test('silent account identity change rejects final response', async () => {
  let reads = 0;
  const { runtime } = fixture(async method => method === 'account/read'
    ? ++reads === 1 ? account : { account: { ...account.account, email: 'other@example.invalid' } }
    : { data: [model('new')] });
  await assert.rejects(runtime.refreshModels(), { code: 'CODEX_CLI_MODELS_STALE' });
  assert.equal(runtime.models[0].id, 'old');
});

test('controller selection fence rejects late page without directory notification', async () => {
  let resolve;
  const { runtime, client } = fixture(async method => method === 'account/read' ? account
    : new Promise(r => { resolve = r; }));
  const controller = new CodexRuntimeController();
  controller.current = { command: 'wsl', runtime, client };
  controller.desiredCommand = 'wsl';
  let notifications = 0;
  controller.onReload = () => notifications++;
  const pending = controller.refreshModels();
  await new Promise(r => setImmediate(r));
  controller.desiredCommand = 'other';
  resolve({ data: [model('late')] });
  await assert.rejects(pending, { code: 'CODEX_CLI_RUNTIME_CHANGED' });
  assert.equal(runtime.models[0].id, 'old');
  assert.equal(notifications, 0);
});

test('successful controller refresh notifies model directory exactly once', async () => {
  const { runtime, client } = fixture(async method => method === 'account/read' ? account : { data: [model('actual')] });
  const controller = new CodexRuntimeController();
  controller.current = { command: 'wsl', runtime, client };
  controller.desiredCommand = 'wsl';
  const notifications = [];
  controller.onReload = payload => notifications.push(payload.models.map(m => m.id));
  await controller.refreshModels();
  assert.deepEqual(controller.listModels().map(m => m.id), ['actual']);
  assert.deepEqual(notifications, [['actual']]);
});

test('route GET cannot trigger fetch; explicit POST action does not write CLI config', async () => {
  const calls = [];
  const settings = { read: async () => { calls.push('read'); return { available: true }; },
    write: async changes => { calls.push(changes); return {}; },
    refreshModels: async () => { calls.push('fetch'); return { catalog: { state: 'empty' } }; } };
  const handler = createCodexCliSettingsHandler(settings);
  async function invoke(method, body = '') {
    const request = Readable.from([body]);
    Object.assign(request, { method, socket: { remoteAddress: '127.0.0.1' }, headers: { host: 'localhost', 'content-type': 'application/json' } });
    const response = { writeHead(status) { this.status = status; }, end(body) { this.body = JSON.parse(body); } };
    await handler(request, response);
    return response;
  }
  assert.equal((await invoke('GET')).status, 200);
  assert.deepEqual(calls, ['read']);
  assert.equal((await invoke('POST', JSON.stringify({ action: 'refreshModels' }))).status, 200);
  assert.deepEqual(calls, ['read', 'fetch']);
  await invoke('POST', JSON.stringify({ model: 'actual' }));
  assert.deepEqual(calls[2], { model: 'actual' });
});

test('closed runtime and replaced connection reject delayed catalog', async () => {
  for (const change of [runtime => { runtime.closed = true; }, runtime => {
    runtime.connectionStatus = { state: 'connected', changedAt: 2 };
  }]) {
    let resolve;
    const { runtime } = fixture(async method => method === 'account/read' ? account
      : new Promise(r => { resolve = r; }));
    const pending = runtime.refreshModels();
    await new Promise(r => setImmediate(r));
    change(runtime);
    resolve({ data: [model('late')] });
    await assert.rejects(pending, { code: 'CODEX_CLI_MODELS_STALE' });
    assert.equal(runtime.models[0].id, 'old');
  }
});

test('superseded refresh cannot overwrite a newer catalog', async () => {
  let resolve, pages = 0;
  const { runtime } = fixture(async method => method === 'account/read' ? account
    : ++pages === 1 ? new Promise(r => { resolve = r; }) : { data: [model('newer')] });
  const pending = runtime.refreshModels();
  await new Promise(r => setImmediate(r));
  await runtime.refreshModels();
  resolve({ data: [model('late')] });
  await assert.rejects(pending, { code: 'CODEX_CLI_MODELS_STALE' });
  assert.equal(runtime.models[0].id, 'newer');
});

test('CLI writes retain allowlist edits and reloadUserConfig false', async () => {
  const calls = [];
  let current = 'old';
  const runtime = { isNativeRuntime: () => true, status: () => ({ changedAt: 1, runtime: {} }),
    listModels: () => [model('old'), model('actual')], request: async (method, params) => {
      calls.push([method, params]);
      if (method === 'config/read') return { config: { model: current, model_reasoning_effort: 'high' } };
      current = 'actual'; return { status: 'ok' };
    } };
  const settings = new CodexCliSettings({ runtime });
  const result = await settings.write({ model: 'actual', effort: 'high', contextWindow: 1000 });
  assert.equal(result.config.model, 'actual');
  assert.deepEqual(calls[1], ['config/batchWrite', { reloadUserConfig: false, edits: [
    { keyPath: 'model', value: 'actual', mergeStrategy: 'replace' },
    { keyPath: 'model_reasoning_effort', value: 'high', mergeStrategy: 'replace' },
    { keyPath: 'model_context_window', value: 1000, mergeStrategy: 'replace' },
  ] }]);
});

test('CLI write rejects late confirmation after account/runtime fence changes', async () => {
  let generation = 0;
  const runtime = { isNativeRuntime: () => true, status: () => ({ changedAt: 1, runtime: {} }),
    listModels: () => [model('old')], settingsFence: () => {
      const selected = generation; return () => { if (selected !== generation) throw Object.assign(new Error('changed'),
        { code: 'CODEX_CLI_RUNTIME_CHANGED', statusCode: 409 }); };
    }, request: async method => {
      if (method === 'config/read') return { config: { model: 'old' } };
      generation++; return { status: 'ok' };
    } };
  await assert.rejects(new CodexCliSettings({ runtime }).write({ effort: 'high' }),
    { code: 'CODEX_CLI_RUNTIME_CHANGED', statusCode: 409 });
});

test('advanced effort is explicit, validated against the target and checked on effective readback', async () => {
  const advanced = { ...model('latest'), supportedReasoningEfforts:['high','ultra','persistent'] };
  let config = {model:'latest',model_reasoning_effort:'persistent'};
  let writes = 0;
  const settings = new CodexCliSettings({runtime:{ isNativeRuntime:()=>true, status:()=>({changedAt:1}),
    listModels:()=>[model('old'),advanced], request:async (method,params)=>{
      if (method==='config/read') return {config};
      assert.equal(method,'config/batchWrite');writes++;
      if (writes===2) config={model:'latest',model_reasoning_effort:'ultra'};
      return {status:'ok'};
    }}});
  await assert.rejects(settings.write({model:'old'}),{code:'CODEX_CLI_INPUT_INVALID'});
  await assert.rejects(settings.write({model:'old',effort:'persistent'}),{code:'CODEX_CLI_INPUT_INVALID'});
  assert.equal(writes,0);
  await assert.rejects(settings.write({effort:'ultra'}),{code:'CODEX_CLI_OVERRIDDEN'});
  assert.equal((await settings.write({effort:'ultra'})).config.effort,'ultra');
});

test('settings refresh serializes with CLI writes and never batchWrites', async () => {
  const methods = [];
  const runtime = { isNativeRuntime: () => true, status: () => ({ runtime: {} }), listModels: () => [],
    request: async method => { methods.push(method); return { config: {} }; },
    refreshModels: async () => ({ state: 'empty', count: 0 }) };
  const settings = new CodexCliSettings({ runtime });
  const result = await settings.refreshModels();
  assert.equal(result.catalog.state, 'empty');
  assert.deepEqual(methods, ['config/read']);
});
