import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { CodexRelayAuth } from '../codex-relay-auth.mjs';
import { createCodexRelayAccountRpcHandler } from '../codex-relay-auth-route.js';
import { resolveWslLaunch } from '../wsl-runtime.mjs';
import { CodexAppServerClient } from '../app-server-client.mjs';
import { CodexRuntimeController } from '../plugin.mjs';

// Generated per run. No reusable credential, command-line argument or network.
const synthetic = () => ['sk', randomUUID()].join('-');
function fixture() {
  const state = { calls: [], busy: false, safe: true, account: null, policy: null, locks: 0,
    config: { model_provider: 'openai', openai_base_url: 'https://api.openai.com/v1', cli_auth_credentials_store: 'file' } };
  const runtime = {
    isNativeRuntime: () => true, status: () => ({ state: 'connected', changedAt: 1 }),
    subscribeNotification(fn) { state.notify = fn; }, isApiKeyProfile: () => true,
    isApiKeyProfileSafe: () => state.safe, isOperationSafe: () => !state.busy,
    acquireReloadLock() { state.locks++; return () => state.locks--; },
    async request(method, params) {
      if (method === 'account/read') return { account: state.account, requiresOpenaiAuth: true };
      if (method === 'config/read') return { config: state.config };
      if (method === 'configRequirements/read') return { requirements: state.policy };
      state.calls.push(method);
      assert.equal(state.locks, 1);
      if (method === 'account/logout') { assert.equal(params, null); state.account = null; return {}; }
      assert.equal(method, 'account/login/start');
      assert.ok(params.apiKey === state.expected && params.type === 'apiKey');
      if (state.fail) throw Object.assign(new Error(params.apiKey), { code: params.apiKey });
      state.account = { type: 'apiKey', extra: params.apiKey };
      return state.account;
    },
  };
  return { state, auth: new CodexRelayAuth({ runtime }) };
}

test('native key sign-in, confirmed account-only disconnect and replay fence', async () => {
  const { auth, state } = fixture();
  const first = await auth.read();
  assert.equal(first.canLoginApiKey, true);
  state.expected = synthetic();
  const input = { apiKey: state.expected, accountFence: first.accountFence };
  const result = await auth.apiKey(input);
  assert.deepEqual(result.account, { type: 'apiKey' });
  assert.equal(result.canRefresh, false); assert.equal(result.canLogout, false);
  assert.ok(!JSON.stringify(result).includes(state.expected));
  await assert.rejects(auth.apiKey(input));
  await assert.rejects(auth.logout({ confirm: true }));
  const next = await auth.read();
  assert.equal(next.canDisconnectApiKey, true);
  state.account = { type: 'chatgpt' };
  await assert.rejects(auth.disconnectApiKey({ confirm: true, accountFence: next.accountFence }));
  state.account = { type: 'apiKey' };
  const disconnected = await auth.disconnectApiKey({ confirm: true, accountFence: next.accountFence });
  assert.equal(disconnected.account, null);
  assert.deepEqual(state.calls, ['account/login/start', 'account/logout']);
  assert.equal(state.locks, 0);
});

test('recheck raw account, policy, activity, WSL proof and endpoint after entry', async () => {
  for (const update of [{ account: { type: 'chatgpt' } }, { account: { type: 'apiKey' } }, { account: undefined },
    { account: { type: 'amazonBedrock' } }, { busy: true }, { safe: false }, { policy: { allowedLoginMethods: ['chatgpt'] } },
    ...[{ forced_login_method: 'chatgpt' }, { model_provider: 'other' }, { openai_base_url: 'https://example.invalid' },
      { cli_auth_credentials_store: 'keyring' }, { model_providers: { openai: {} } }].map(config => ({ config }))]) {
    const { auth, state } = fixture();
    const { accountFence } = await auth.read();
    if (update.config) Object.assign(state.config, update.config); else Object.assign(state, update);
    await assert.rejects(auth.apiKey({ apiKey: synthetic(), accountFence }));
    assert.ok(!(await auth.read()).canLoginApiKey);
    assert.equal(state.locks, 0); assert.deepEqual(state.calls, []);
  }
});

test('owner-only RPC checks exact payload and never reflects native errors', async () => {
  const { auth, state } = fixture();
  const owner = { principal: { kind: 'owner' }, interactions: 'answer', signal: new AbortController().signal };
  const connection = { allowsRemoteAuthorities: false, admit: () => ({ peer: owner }) };
  const handler = createCodexRelayAccountRpcHandler(auth, connection, 'apiKey');
  state.expected = synthetic(); state.fail = true;
  const payload = { apiKey: state.expected, accountFence: (await auth.read()).accountFence };
  async function submit(extra = {}, address = '127.0.0.1', origin) {
    const request = Readable.from([JSON.stringify({ type: 'client-request', rpcId: 'A1', method: 'apiKey', payload: { ...payload, ...extra } })]);
    request.method = 'POST'; request.socket = { remoteAddress: address };
    request.headers = { host: 'localhost:1234', 'content-type': 'application/json', origin };
    let status;
    await handler(request, { writeHead(code, headers) { status = code; assert.equal(headers['cache-control'], 'no-store'); },
      end(data) { assert.ok(!data.includes(state.expected)); assert.notEqual(JSON.parse(data).result?.ok, true); } });
    return status;
  }
  assert.equal(await submit({}, '192.0.2.1'), 403);
  assert.equal(await submit({}, undefined, 'https://example.invalid'), 403);
  connection.admit = () => ({ peer: { ...owner, interactions: 'none' } }); assert.equal(await submit(), 403);
  connection.admit = () => ({ peer: owner });
  await submit({ url: 'https://example.invalid' }); await submit({ apiKey: state.expected + '\n' });
  assert.equal(state.calls.length, 0); assert.equal(await submit(), 200); assert.equal(state.calls.length, 1);
});

test('dedicated launch pins endpoint and strips environment; no arbitrary flags; logs redacted', async () => {
  const home = '/mock/.codex-relay-api';
  const resolve = config => resolveWslLaunch({ wslDistribution: 'Ubuntu', wslCodexHome: home, ...config }, { platform: 'win32', env: {},
    run: async (_, args) => ({ code: 0, stdout: args.includes('--list') ? 'Ubuntu\n' : args.includes('--version') ? 'codex-cli 0.177.3' :
      args.includes('--help') ? 'codex app-server' : args.includes('/usr/bin/python3') ? '1:2:3' : `/mock\0/mock/bin/codex\0/mock\0${home}\0` }) });
  await assert.rejects(resolve({}));
  const launch = await resolve({ apiKeyProfileId: 'api' });
  const client = new CodexAppServerClient({ command: 'wsl' });
  client.launch = launch; client.applyLaunch(launch);
  assert.ok(client.args.includes('--unset=OPENAI_BASE_URL') && client.args.includes('openai_base_url="https://api.openai.com/v1"'));
  assert.throws(() => new CodexAppServerClient({ command: 'wsl', args: ['app-server'] }).applyLaunch(launch));
  const key = synthetic(); const observed = [];
  client.on('diagnostic', data => observed.push(data)); client.on('notification', data => observed.push(data));
  client.handleLine(key); client.handleLine(JSON.stringify({ method: 'error', params: { message: key } }));
  client.handleLine(JSON.stringify({ method: 'item/completed', params: { id: 'task-1234567890123456' } }));
  assert.equal(observed.at(-1).params.id, 'task-1234567890123456');
  assert.ok(!JSON.stringify(observed).includes(key));
});

test('turn and key mutation exclude each other in both directions', async () => {
  const runtime = new CodexRuntimeController();
  const turn = runtime.acquireReloadLock('codex:sendMessage');
  assert.throws(() => runtime.acquireReloadLock('codex-auth-api-key'));
  turn(); const unlock = runtime.acquireReloadLock('codex-auth-api-key');
  assert.throws(() => runtime.acquireReloadLock('codex:sendMessage')); unlock();
  await runtime.close();
});
