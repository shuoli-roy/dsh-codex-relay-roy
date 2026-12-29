import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createCodexCliRpcHandler, registerCodexCliSettingsRoute, CODEX_CLI_RPC_CHANNEL } from '../codex-cli-settings-route.js';

const operator = { principal: { kind: 'owner' }, interactions: 'answer', signal: new AbortController().signal };
const admitted = { admit: () => ({ peer: operator }) };
function fixture(method = 'refreshModels', connection = admitted, options) {
  const calls = [];
  const settings = Object.fromEntries(['read', 'refreshModels', 'write'].map(name => [name, async (...args) => {
    calls.push([name, ...args]); return { available: true, models: [] };
  }]));
  const handler = createCodexCliRpcHandler(settings, connection, method, options);
  return { calls, settings, invoke: async (overrides = {}, body = { type: 'client-request', rpcId: 'mock-1', method, payload: {} }) => {
    const request = Readable.from([typeof body === 'string' ? body : JSON.stringify(body)]);
    Object.assign(request, { method: 'POST', socket: { remoteAddress: '127.0.0.1' },
      headers: { host: 'localhost:19387', 'content-type': 'application/json' }, ...overrides });
    const response = { writeHead(status, headers) { this.status = status; this.headers = headers; },
      end(text) { this.body = JSON.parse(text); } };
    await handler(request, response); return response;
  } };
}

test('desktop absent-Origin operator admission uses official unary reply and exact DTO methods', async () => {
  for (const method of ['read', 'refreshModels', 'write']) {
    const f = fixture(method);
    const payload = method === 'write' ? { model: 'mock' } : {};
    const r = await f.invoke({}, { type: 'client-request', rpcId: 'mock-1', method, payload });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { type: 'server-response', rpcId: 'mock-1', result: { ok: true, value: { available: true, models: [] } } });
    assert.deepEqual(f.calls, method === 'write' ? [[method, payload]] : [[method]]);
  }
});

test('isolated API lookup requires a local owner, disallows forwarded requests and returns only known codes', async () => {
  const owner={principal:{kind:'owner'},interactions:'answer',signal:new AbortController().signal};
  const connection={allowsRemoteAuthorities:false,admit:()=>({peer:owner})};
  const f=fixture('refreshModels',connection); f.settings.runtime={isApiKeyProfile:()=>true};
  assert.equal((await f.invoke()).body.result.ok,true);
  connection.allowsRemoteAuthorities=true;
  assert.equal((await f.invoke()).body.result.error.code,'CODEX_CLI_FORBIDDEN'); connection.allowsRemoteAuthorities=false;
  assert.equal((await f.invoke({headers:{host:'localhost','content-type':'application/json','x-forwarded-for':'localhost'}})).body.result.error.code,'CODEX_CLI_FORBIDDEN');
  assert.equal(f.calls.length,1);
  f.settings.refreshModels=async()=>{throw Object.assign(new Error('private data'),{code:'CODEX_CLI_API_DENIED'})};
  const result=(await f.invoke()).body.result;
  assert.equal(result.error.code,'CODEX_CLI_API_DENIED'); assert.doesNotMatch(JSON.stringify(result),/private data/);
});

test('loopback alone, arbitrary peer, failed/throwing admission never authorizes CLI', async () => {
  for (const connection of [
    { admit: () => ({ rejection: 401 }) },
    { admit: () => ({ peer: {} }) },
    { admit: () => { throw new Error('secret token'); } },
  ]) {
    const f = fixture('refreshModels', connection);
    const r = await f.invoke({ headers: { host: 'localhost:19387', cookie: 'forged', authorization: 'Bearer forged' } });
    assert.ok([401, 403].includes(r.status));
    assert.equal(r.body.code, 'CODEX_CLI_FORBIDDEN');
    assert.deepEqual(f.calls, []);
    assert.doesNotMatch(JSON.stringify(r.body), /forged|secret/);
  }
});

test('admitted operator still requires loopback, local Host and strict Origin/cross-site fences', async () => {
  for (const overrides of [
    { socket: { remoteAddress: '10.0.0.2' } },
    ...['http://localhost:19388', 'https://localhost:19387', 'null', 'http://user@localhost:19387', 'http://localhost:19387/'].map(origin => ({ headers: { host: 'localhost:19387', origin } })),
    { headers: { host: 'evil.invalid:19387' } },
    { headers: { host: 'localhost:19387', 'sec-fetch-site': 'cross-site' } },
  ]) {
    const f = fixture(); assert.equal((await f.invoke(overrides)).status, 403); assert.deepEqual(f.calls, []);
  }
  const f = fixture();
  assert.equal((await f.invoke({ headers: { host: 'localhost:19387', origin: 'http://localhost:19387', 'content-type': 'application/json' } })).status, 200);
});

test('invalid DTO and envelope reply with safe failure envelope when rpcId is usable', async () => {
  for (const input of [
    { type: 'client-request', rpcId: 'mock-1', method: 'refreshModels', payload: { action: 'refreshModels' } },
    { type: 'client-request', rpcId: 'mock-1', method: 'read', payload: {} },
    { type: 'client-request', rpcId: 'mock-1', method: 'refreshModels', payload: null },
    { type: 'client-request', rpcId: 'mock-1', method: 'refreshModels', payload: {}, secret: 'TOML' },
  ]) {
    const f = fixture(); const r = await f.invoke({}, input);
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { type: 'server-response', rpcId: 'mock-1', result: { ok: false, error: {
      code: 'CODEX_CLI_INPUT_INVALID', message: 'Invalid Codex CLI settings request.', details: {},
    } } });
    assert.deepEqual(f.calls, []);
  }
  const f = fixture('write');
  assert.equal((await f.invoke()).body.result.error.code, 'CODEX_CLI_INPUT_INVALID');
  assert.equal((await f.invoke({}, { type: 'client-request', rpcId: 'mock-1', method: 'write', payload: { instructions: 'secret' } })).body.result.error.code, 'CODEX_CLI_INPUT_INVALID');
});

test('method, JSON, declared and streamed body limits fail before operations', async () => {
  const f = fixture('refreshModels', admitted, { maxBodyBytes: 128 });
  assert.equal((await f.invoke({ method: 'GET' })).status, 405);
  assert.equal((await f.invoke({}, 'not JSON')).status, 400);
  assert.equal((await f.invoke({ headers: { host: 'localhost:19387', 'content-type': 'text/plain' } })).status, 400);
  assert.equal((await f.invoke({ headers: { host: 'localhost:19387', 'content-type': 'application/json', 'content-length': '129' } })).status, 413);
  assert.equal((await f.invoke({}, ' '.repeat(129))).status, 413);
  assert.deepEqual(f.calls, []);
});

test('native failures are code-allowlisted without raw RPC, TOML, paths or details', async () => {
  for (const code of ['CODEX_CLI_MODELS_STALE', 'CODEX_CLI_WRITE_FAILED', 'CODEX_CLI_SECRET_TEXT', 'arbitrary']) {
    const f = fixture();
    f.settings.refreshModels = async () => { throw Object.assign(new Error('token TOML /secret/path'), { code, details: { secret: 'RPC' }, statusCode: 409 }); };
    const r = await f.invoke();
    assert.equal(r.status, 200);
    assert.equal(r.body.result.ok, false);
    assert.equal(r.body.result.error.code, ['CODEX_CLI_MODELS_STALE', 'CODEX_CLI_WRITE_FAILED'].includes(code) ? code : 'CODEX_CLI_UNAVAILABLE');
    assert.deepEqual(r.body.result.error.details, {});
    assert.doesNotMatch(JSON.stringify(r.body), /token|TOML|\/secret|RPC/);
  }
});

const runtime = { request: async () => ({ config: {} }), listModels: () => [], isNativeRuntime: () => true,
  status: () => ({ runtime: {} }) };
test('all routes share settings instance and unregister even if one cleanup fails', async () => {
  const routes = [], removed = [];
  const cleanup = registerCodexCliSettingsRoute({ connection: admitted, webServer: { register: route => {
    const index = routes.push(route) - 1;
    return () => { removed.push(index); if (index === 2) throw new Error('cleanup mock'); };
  } } }, { runtime });
  assert.deepEqual(routes.map(r => r.path), [`${CODEX_CLI_RPC_CHANNEL}/read`, `${CODEX_CLI_RPC_CHANNEL}/refreshModels`, `${CODEX_CLI_RPC_CHANNEL}/write`, '/api/relay/codex/cli-settings']);
  assert.throws(cleanup, AggregateError);
  assert.deepEqual(removed, [3, 2, 1, 0]);
  cleanup(); // idempotent
});

test('RPC and HTTP routes serialize on the same settings instance', async () => {
  let resolveCatalog;
  const routes = [];
  const localRuntime = { ...runtime, refreshModels: () => new Promise(resolve => { resolveCatalog = resolve; }) };
  const cleanup = registerCodexCliSettingsRoute({ connection: admitted, webServer: { register: route => {
    routes.push(route); return () => {};
  } } }, { runtime: localRuntime });
  const invoke = async (path, body) => {
    const request = Readable.from([JSON.stringify(body)]);
    Object.assign(request, { method: 'POST', socket: { remoteAddress: '127.0.0.1' },
      headers: { host: 'localhost:19387', 'content-type': 'application/json' } });
    const response = { writeHead(status) { this.status = status; }, end(text) { this.body = JSON.parse(text); } };
    await routes.find(route => route.path === path).handler(request, response); return response;
  };
  const pending = invoke(`${CODEX_CLI_RPC_CHANNEL}/refreshModels`, { type: 'client-request', rpcId: 'mock-shared', method: 'refreshModels', payload: {} });
  await new Promise(resolve => setImmediate(resolve));
  const blocked = await invoke('/api/relay/codex/cli-settings', { contextWindow: 1000 });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.code, 'CODEX_CLI_WRITE_BUSY');
  resolveCatalog({ state: 'empty', count: 0 });
  assert.equal((await pending).body.result.ok, true);
  cleanup();
});

test('partial registration failure rolls back every registered route despite cleanup errors', () => {
  const removed = []; let index = 0;
  assert.throws(() => registerCodexCliSettingsRoute({ connection: admitted, webServer: { register: () => {
    const selected = index++;
    if (selected === 3) throw new Error('registration mock');
    return () => { removed.push(selected); if (selected === 1) throw new Error('cleanup mock'); };
  } } }, { runtime }), /registration mock/);
  assert.deepEqual(removed, [2, 1, 0]);
});
