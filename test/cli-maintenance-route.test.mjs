import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createCodexMaintenanceHandler, createCodexMaintenanceTool, registerCodexMaintenanceRoutes, CODEX_MAINTENANCE_CHANNEL, CODEX_MAINTENANCE_PATH } from '../codex-cli-maintenance-route.js';
const browserPeer = { principal: { kind: 'owner' }, interactions: 'answer', signal: new AbortController().signal };
function fixture({ rpc = true, method = 'check', connection = { admit: () => ({ peer: browserPeer }) } } = {}) {
  const calls = [];
  const service = Object.fromEntries(['read', 'check', 'upgrade', 'status'].map(action => [action, async (...args) => { calls.push([action, ...args]); return { action }; }]));
  const handler = createCodexMaintenanceHandler(service, connection, rpc ? method : undefined, { rpc });
  const invoke = async (body = rpc ? { type: 'client-request', rpcId: 'mock-1', method, payload: method === 'upgrade' ? { intent: 'mock-intent', confirmed: true } : {} } : { action: method }, overrides = {}) => {
    const request = Readable.from([typeof body === 'string' ? body : JSON.stringify(body)]);
    Object.assign(request, { method: 'POST', socket: { remoteAddress: '127.0.0.1' }, headers: { host: 'localhost:14043', 'content-type': 'application/json' }, ...overrides });
    const response = { writeHead(status, headers) { this.status = status; this.headers = headers; }, end(body) { this.body = JSON.parse(body); } };
    await handler(request, response); return response;
  };
  return { calls, service, invoke };
}
test('official unary and HTTP call same service with browser authority, empty read/check DTO', async () => {
  for (const rpc of [true, false]) for (const method of ['read', 'check', 'upgrade']) {
    const f = fixture({ rpc, method });
    const body = !rpc && method === 'upgrade' ? { action: 'upgrade', intent: 'mock-intent', confirmed: true } : undefined;
    const result = await f.invoke(body);
    assert.equal(result.status, 200); assert.equal(f.calls.length, 1); assert.equal(f.calls[0][0], method);
    assert.equal(f.calls[0][2].browser, true); assert.ok(f.calls[0][2].signal instanceof AbortSignal);
    if (rpc) assert.deepEqual(result.body, { type: 'server-response', rpcId: 'mock-1', result: { ok: true, value: { action: method } } });
  }
});
test('API peers, unsigned loopback, admission throws, remote Host/Origin and cross-site cannot authorize', async () => {
  for (const rpc of [true, false]) {
    for (const connection of [{ browserPeer, admit: () => ({ peer: {} }) }, { browserPeer, admit: () => ({ rejection: 401 }) }, { browserPeer, admit: () => { throw Error('private'); } }]) {
      const f = fixture({ rpc, connection }); assert.ok([401, 403].includes((await f.invoke()).status)); assert.deepEqual(f.calls, []);
    }
    for (const overrides of [{ socket: { remoteAddress: '10.0.0.2' } }, ...['http://evil.invalid', 'http://localhost:1', 'null', 'http://localhost:14043/'].map(origin => ({ headers: { host: 'localhost:14043', origin } })), { headers: { host: 'evil.invalid' } }, { headers: { host: 'localhost:14043', 'sec-fetch-site': 'cross-site' } }]) {
      const f = fixture({ rpc }); assert.equal((await f.invoke(undefined, overrides)).status, 403); assert.equal(f.calls.length, 0);
    }
  }
});
test('untrusted client cannot choose package, version, repo, action or extra envelope fields', async () => {
  for (const payload of [{ target: '1.2.3' }, { package: 'evil' }, { repo: 'evil' }, { action: 'upgrade' }, null]) {
    const f = fixture(); const result = await f.invoke({ type: 'client-request', rpcId: 'mock-1', method: 'check', payload });
    assert.equal(result.body.result.error.code, 'CODEX_MAINTENANCE_INPUT'); assert.equal(f.calls.length, 0);
  }
  const f = fixture({ method: 'upgrade' });
  for (const payload of [{ confirmed: false, intent: 'mock' }, { confirmed: true, intent: 'mock', version: '1.2.3' }]) {
    assert.equal((await f.invoke({ type: 'client-request', rpcId: 'mock-1', method: 'upgrade', payload })).body.result.error.code, 'CODEX_MAINTENANCE_INPUT');
  }
  assert.equal((await f.invoke('x'.repeat(4097))).status, 413);
  assert.equal((await f.invoke('invalid JSON')).status, 400);
  assert.equal((await f.invoke(undefined, { headers: { host: 'localhost:14043', 'content-type': 'text/plain' } })).status, 400);
  assert.equal((await f.invoke(undefined, { method: 'DELETE' })).status, 405);
  assert.equal(f.calls.length, 0);
});
test('background upgrade and status require the same local admission and exact payloads', async () => {
  for (const rpc of [true, false]) {
    const f = fixture({ rpc, method: 'status' });
    const request = (method, payload) => rpc ? { type: 'client-request', rpcId: 'test', method, payload } : { action: method, ...payload };
    const status = request('status', {jobId:'opaque-1'});
    const ok = await f.invoke(status);
    assert.equal(ok.status, 200); assert.equal(f.calls[0][0], 'status'); assert.equal(f.calls[0][2].browser, true);
    assert.equal((await f.invoke(status, {socket:{remoteAddress:'10.0.0.99'}})).status,403);
    for (const payload of [{}, {jobId:'bad receipt'}, {jobId:'opaque',confirmed:true}, {jobId:'opaque',intent:'token'}]) {
      const reply = await f.invoke(request('status',payload));
      assert.equal((rpc ? reply.body.result.error : reply.body).code,'CODEX_MAINTENANCE_INPUT');
    }
    assert.equal(f.calls.length,1);
    const g = fixture({rpc,method:'upgrade'});
    const approved = {intent:'check-1',confirmed:true,background:true};
    assert.equal((await g.invoke(request('upgrade',approved))).status,200);
    for (const payload of [{...approved,background:'yes'},{...approved,background:false},{...approved,confirmed:false},{...approved,jobId:'id'}]) {
      const reply = await g.invoke(request('upgrade',payload));
      assert.equal((rpc ? reply.body.result.error : reply.body).code,'CODEX_MAINTENANCE_INPUT');
    }
    assert.equal(g.calls.length,1); assert.deepEqual(g.calls[0][1],approved);
  }
});

test('unexpected maintenance exceptions never expose details or impersonate an unavailable installation', async () => {
  const f = fixture();
  for (const code of ['EHOSTDOWN', ['CODEX_MAINTENANCE_TIMEOUT','token-secret'], null]) {
    f.service.check = async () => { throw Object.assign(new Error('secret /home/private'),{code}); };
    const reply = await f.invoke(); assert.equal(reply.body.result.error.code,'CODEX_MAINTENANCE_INTERNAL');
    assert.doesNotMatch(JSON.stringify(reply.body),/EHOSTDOWN|secret|\/home\/private/);
  }
});

test('routes never expose native errors/logs/paths even for allowlisted failures', async () => {
  const f = fixture(); f.service.check = async () => { throw Object.assign(Error('token secret /real/path'), { code: 'CODEX_MAINTENANCE_INSTALL', statusCode: 502, details: { token: 'secret' } }); };
  const value = await f.invoke(); assert.equal(value.body.result.error.code, 'CODEX_MAINTENANCE_INSTALL'); assert.deepEqual(value.body.result.error.details, {});
  assert.doesNotMatch(JSON.stringify(value.body), /secret|\/real|token/);
});
test('agent Tool shares read/check semantics but cannot obtain/authorize mutation', async () => {
  const calls = [], service = { read: async (...args) => { calls.push(['read', ...args]); return { current: '0.1.0' }; }, check: async (...args) => { calls.push(['check', ...args]); return { latest: '0.2.0', intent: null }; }, upgrade: () => { throw Error('must not call'); } };
  const tool = createCodexMaintenanceTool(service), signal = new AbortController().signal;
  assert.deepEqual(tool.parameters.properties.action.enum, ['read', 'check']);
  await tool.execute({ action: 'read' }, { signal }); await tool.execute({ action: 'check' }, { signal });
  assert.deepEqual(calls, [['read', {}, { signal }], ['check', {}, { signal }]]);
  for (const args of [{ action: 'upgrade' }, { action: 'check', browser: true }, { action: 'read', confirmed: true }]) await assert.rejects(tool.execute(args, { signal }), { code: 'CODEX_MAINTENANCE_INPUT' });
  assert.equal(calls.length, 2);
});
test('one registered service owns all routes/tool and disposal unregisters everything', () => {
  const routes = [], removed = []; let tool;
  const service = { dispose() { removed.push('service'); } };
  const cleanup = registerCodexMaintenanceRoutes({ connection: { admit: () => ({ peer: browserPeer }) }, webServer: { register(route) { routes.push(route.path); return () => removed.push(route.path); } }, tools: { register(value) { tool = value; return () => removed.push('tool'); } } }, { service });
  assert.deepEqual(routes, ['read', 'check', 'upgrade', 'status'].map(method => `${CODEX_MAINTENANCE_CHANNEL}/${method}`).concat(CODEX_MAINTENANCE_PATH));
  assert.equal(tool.name, 'relay_codex_cli'); cleanup(); assert.equal(removed.length, 7);
});
