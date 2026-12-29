import test from 'node:test';
import assert from 'node:assert/strict';
import { CodexRelayAuth } from '../codex-relay-auth.mjs';
import { parseAccountQuota, readAccountQuota } from '../account-quota-client.mjs';

function fixture() {
  let account = { type: 'chatgpt', email: 'a@example.com' };
  let changedAt = 1;
  let notification, reload;
  const calls = [];
  let quota = async () => ({ rateLimits: { limitId: 'codex', primary: { windowDurationMins: 300, usedPercent: 31, resetsAt: 1700000000 }, credits: 'secret' } });
  const runtime = {
    status: () => ({ state: 'connected', changedAt }), isNativeRuntime: () => true,
    subscribeNotification: callback => { notification = callback; return () => {}; },
    subscribeReload: callback => { reload = callback; return () => {}; },
    request: async (method, params) => {
      calls.push([method, params]);
      if (method === 'account/read') return { account };
      if (method === 'configRequirements/read') return { requirements: null };
      if (method === 'account/rateLimits/read') return quota();
      throw new Error('Unexpected native operation');
    },
  };
  const auth = new CodexRelayAuth({ runtime });
  return { auth, calls, setAccount: value => { account = value; }, setQuota: value => { quota = value; }, switchAccount: () => { account = { type: 'chatgpt', email: 'b@example.com' }; notification({ method: 'account/updated' }); }, reload: () => { changedAt++; reload(); } };
}

test('account quota uses safe Linux reader and never refreshes credentials', async () => {
  const f = fixture();
  const snapshot = await f.auth.read();
  const result = await f.auth.quota({ accountFence: snapshot.accountFence });
  assert.deepEqual(result.quota, { fiveHour: { usedPercent: 31, remainingPercent: 69, resetsAt: 1700000000 } });
  assert.equal(result.snapshot.accountFence, snapshot.accountFence);
  assert.ok(f.calls.filter(([method]) => method === 'account/read').every(([, params]) => params.refreshToken === false));
  assert.deepEqual(f.calls.find(([method]) => method === 'account/rateLimits/read')[1], { excludeResetCreditDetails: true });
  assert.doesNotMatch(JSON.stringify(result), /secret|credits/);
  await f.auth.dispose();
});

test('API-key and signed-out accounts never issue quota RPC', async () => {
  for (const account of [null, { type: 'apiKey' }]) {
    const f = fixture(); f.setAccount(account);
    const snapshot = await f.auth.read();
    assert.deepEqual((await f.auth.quota({ accountFence: snapshot.accountFence })).quota, { available: false });
    assert.equal(f.calls.filter(([method]) => method === 'account/rateLimits/read').length, 0);
    await f.auth.dispose();
  }
});

test('mocked explicit credential refresh retains original confirmation and validation flow', async () => {
  const f = fixture();
  await assert.rejects(f.auth.refresh({}), { code: 'CODEX_AUTH_INPUT_INVALID' });
  await f.auth.refresh({ refreshToken: true });
  const reads = f.calls.filter(([method]) => method === 'account/read');
  assert.deepEqual(reads.map(([, params]) => params.refreshToken), [false, true]);
  assert.equal(f.calls.filter(([method]) => method === 'account/rateLimits/read').length, 0);
  const snapshot = await f.auth.read();
  await f.auth.quota({ accountFence: snapshot.accountFence });
  assert.equal(f.calls.filter(([, params]) => params.refreshToken === true).length, 1);
  await f.auth.dispose();
});

test('explicit quota fetch bypasses old cache, native failures remain unknown not zero', async () => {
  const f = fixture(); const snapshot = await f.auth.read();
  await f.auth.quota({ accountFence: snapshot.accountFence });
  f.setQuota(async () => { throw new Error('token=secret'); });
  assert.deepEqual((await f.auth.quota({ accountFence: snapshot.accountFence })).quota, { available: false });
  await f.auth.dispose();
});

for (const change of ['switchAccount', 'reload']) test(`late quota cannot cross ${change} fence`, async () => {
  const f = fixture(); const snapshot = await f.auth.read();
  let resolve, entered;
  const started = new Promise(r => { entered = r; });
  f.setQuota(() => { entered(); return new Promise(r => { resolve = r; }); });
  const pending = f.auth.quota({ accountFence: snapshot.accountFence });
  await started; f[change]();
  resolve({ rateLimits: { primary: { windowDurationMins: 300, usedPercent: 99 } } });
  assert.deepEqual((await pending).quota, { available: false });
  await assert.rejects(f.auth.quota({ accountFence: snapshot.accountFence }), { code: 'CODEX_AUTH_RUNTIME_CHANGED' });
  await f.auth.dispose();
});

test('client strictly sanitizes quota percentages, reset seconds and account fence', () => {
  const snapshot = { accountFence: 'fence' };
  const parse = quota => parseAccountQuota({ snapshot, quota }, 'fence');
  assert.deepEqual(parse({ available: false }).quota, { available: false });
  assert.deepEqual(parse({ fiveHour: { usedPercent: 0, remainingPercent: 100, resetsAt: 1700000000 }, token: 'secret' }).quota,
    { fiveHour: { usedPercent: 0, remainingPercent: 100, resetsAt: 1700000000 } });
  assert.throws(() => parse({ fiveHour: { usedPercent: NaN, remainingPercent: 0 } }));
  assert.throws(() => parse({ weekly: { usedPercent: 5, remainingPercent: 20 } }));
  assert.throws(() => parseAccountQuota({ snapshot, quota: { available: false } }, 'old-fence'));
});

test('client uses injected official RPC and never retries denied RPC via HTTP', async () => {
  let http = 0;
  const signal = new AbortController().signal;
  const result = await readAccountQuota({ accountFence: 'fence', signal, fetcher: () => { http++; }, rpc: { call: async (channel, method, payload) => {
    assert.equal(channel, '/relay-codex-account'); assert.equal(method, 'quota'); assert.deepEqual(payload, { accountFence: 'fence' });
    return { ok: true, value: { snapshot: { accountFence: 'fence' }, quota: { available: false } } };
  } } });
  assert.deepEqual(result.quota, { available: false }); assert.equal(http, 0);
  await assert.rejects(readAccountQuota({ accountFence: 'fence', signal, fetcher: () => { http++; }, rpc: { call: async () => ({ ok: false }) } }));
  assert.equal(http, 0);
});
