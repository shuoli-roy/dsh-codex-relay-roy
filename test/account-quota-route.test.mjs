import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createCodexRelayAuthHandler, createCodexRelayAccountRpcHandler, CODEX_RELAY_QUOTA_PATH } from '../codex-relay-auth-route.js';

async function run(handler, body, headers = {}, address = '127.0.0.1') {
  const req = Readable.from([JSON.stringify(body)]);
  req.method = 'POST'; req.socket = { remoteAddress: address };
  req.headers = { host: 'localhost:19387', origin: 'http://localhost:19387', 'content-type': 'application/json', ...headers };
  let status, result, responseHeaders;
  await handler(req, { writeHead: (s, h) => { status = s; responseHeaders = h; }, end: text => { result = JSON.parse(text); } });
  return { status, result, responseHeaders };
}
const service = quota => ({ read() {}, start() {}, cancel() {}, quota });

test('quota HTTP retains strict same-origin, peer, input and no-store boundary', async () => {
  let calls = 0;
  const handler = createCodexRelayAuthHandler(service(async () => { calls++; return { quota: { available: false } }; }), CODEX_RELAY_QUOTA_PATH);
  assert.equal((await run(handler, { accountFence: 'fence' }, { origin: undefined })).status, 403);
  assert.equal((await run(handler, { accountFence: 'fence' }, {}, '192.168.1.2')).status, 403);
  assert.equal((await run(handler, { accountFence: 'fence', refreshToken: true })).status, 400);
  const result = await run(handler, { accountFence: 'fence' });
  assert.equal(result.status, 200); assert.equal(result.responseHeaders['cache-control'], 'no-store'); assert.equal(calls, 1);
});

test('quota RPC requires framework Operator admission and exact envelope; errors redacted', async () => {
  const operator = { principal: { kind: 'owner' }, interactions: 'answer', signal: new AbortController().signal };
  let admitted = false, calls = 0;
  const connection = { admit: () => admitted ? { peer: operator } : { rejection: 401 } };
  const handler = createCodexRelayAccountRpcHandler(service(async () => { calls++; throw Object.assign(new Error('token=secret'), { code: 'CODEX_AUTH_UNAVAILABLE' }); }), connection, 'quota');
  const body = { type: 'client-request', rpcId: 'Q1', method: 'quota', payload: { accountFence: 'fence' } };
  assert.equal((await run(handler, body, { origin: undefined })).status, 401);
  admitted = true;
  const invalid = await run(handler, { ...body, payload: { accountFence: 'fence', model: 'private' } }, { origin: undefined });
  assert.equal(invalid.result.result.ok, false); assert.equal(calls, 0);
  const result = await run(handler, body, { origin: undefined });
  assert.equal(result.status, 200); assert.equal(result.result.result.ok, false); assert.equal(calls, 1);
  assert.doesNotMatch(JSON.stringify(result), /secret|token=/);
});
