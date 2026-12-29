import test from 'node:test';
import assert from 'node:assert/strict';
import * as esbuild from 'esbuild-wasm';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
async function source(entry) {
  const built = await esbuild.build({ absWorkingDir: root, entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', write: false, external: ['@deepseek-ai/*'] });
  const module = { exports: {} };
  vm.runInThisContext('(function(require,module,exports){' + built.outputFiles[0].text + '\n})')(name => {
    assert.equal(name, '@deepseek-ai/dsh-client-store');
    return { createSnapshotStore: initial => { let value = initial; const listeners = new Set(); return {
      getSnapshot: () => value, set: next => { value = next; for (const fn of listeners) fn(); }, subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); },
    }; } };
  }, module, module.exports);
  return module.exports;
}
const { CodexCardController, matchesRuntime } = await source('src/client/codex-card-controller.ts');
const { normalizeProxyUrl, decodeNetworkDTO, transportReachable } = await source('src/client/network-proxy.ts');
const tick = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); };
const fields = { wslDistribution: 'Ubuntu', wslCodexExecutable: '/bin/codex', wslCodexHome: '/home/mock/.codex', wslDefaultCwd: '/work' };
const defaultUrl = 'http://127.0.0.1:7897';
const result = (url = defaultUrl, classification = 'reachable', status = 200) => ({ mode: 'proxy', proxyUrl: url,
  reachable: ['reachable', 'upstream-authentication-required'].includes(classification), classification, ...(status === undefined ? {} : { status }) });
const dto = (results = [result()], changedAt = 100, applied = { mode: 'inherit' }, pending = false) => ({ runtime: { distribution: 'Ubuntu', changedAt }, results, applied, pending });
const status = (selection = { codexCommand: 'wsl', ...fields }, changedAt = 100) => ({ state: 'connected', changedAt, selectionPending: false, selectionApplied: true, selection,
  runtime: { source: 'wsl', distribution: selection.wslDistribution, codexHome: selection.wslCodexHome, path: selection.wslCodexExecutable, defaultCwd: selection.wslDefaultCwd } });
const cli = { available: true, runtime: { distribution: 'Ubuntu', version: 'mock', executable: '/bin/codex', linuxHome: '/home/mock', codexHome: '/home/mock/.codex' },
  models: [{ id: 'mock', name: 'mock', reasoningEfforts: ['high', 'low'], defaultReasoningEffort: 'high', serviceTiers: [] }],
  config: { model: 'mock', effort: 'high', serviceTier: null, contextWindow: null, autoCompactTokenLimit: null, autoCompactScope: null } };
function fixture(networkCall = async () => ({ ok: true, value: dto() })) {
  let listener, currentStatus = status({ codexCommand: 'wsl', ...fields, wslProxyMode: 'inherit', wslProxyUrl: defaultUrl });
  const host = { status: 'ready', writable: true, value: { codexCommand: 'wsl', ...fields, wslProxyMode: 'inherit', wslProxyUrl: defaultUrl } };
  const calls = [], http = [], mutations = [];
  const scope = { getSnapshot: () => host, subscribe: fn => { listener = fn; return () => {}; }, mutate: async ops => {
    mutations.push(ops); for (const op of ops) host.value[op.path[0]] = op.value;
    listener(); return true;
  } };
  let accountCall = async () => ({ ok: true, value: { pending: null, available: true, state: 'idle' } });
  const controller = new CodexCardController(scope, async url => {
    http.push(url); assert.equal(url, '/api/relay/codex/status'); return { ok: true, json: async () => currentStatus };
  }, { call: async (...args) => {
    calls.push(args);
    if (args[0] === '/relay-codex-network') return networkCall(...args);
    if (args[0] === '/relay-codex-cli') return { ok: true, value: cli };
    assert.equal(args[0], '/relay-codex-account');
    if (args[1] === 'switchStatus') return { ok: true, value: { canSwitch: true } };
    return accountCall(...args);
  } });
  const face = controller.inject();
  return { controller, face, state: () => face.hooks.codexCard.getSnapshot(), host, calls, http, mutations,
    notify: () => listener(), setStatus: next => { currentStatus = next; }, setAccount: next => { accountCall = next; } };
}
async function ready(f) { f.face.loadCli(); await tick(); assert.equal(f.state().runtimeApplied, true); }

for (const [input, expected] of [
  [' HTTP://LOCALHOST:80/ ', 'http://localhost'], ['https://EXAMPLE.COM:443', 'https://example.com'], [defaultUrl, defaultUrl],
  ['http://[::1]:7897/', 'http://[::1]:7897'], ['socks5://localhost:7897', null], ['http://u:p@localhost', null],
  ['http://@localhost', null], ['http://localhost/a', null], ['http://localhost/a/..', null], ['http://localhost?', null],
  ['http://localhost#', null], ['http://localhost/?x=1', null], ['http://localhost\\', null], ['http://localhost\n', null], ['', null], [null, null],
  ['http://localhost:0', null], ['http://localhost:65536', null], ['http://localhost/\u0085', null], ['http://' + 'a'.repeat(2049), null],
]) test('origin normalization: ' + String(input), () => assert.equal(normalizeProxyUrl(input), expected));

for (const [classification, code, reachable] of [
  ['reachable', 200, true], ['reachable', 429, true], ['reachable', 503, true], ['upstream-authentication-required', 401, true], ['upstream-authentication-required', 403, true],
  ['proxy-authentication-required', 407, false], ['dns-failure', undefined, false], ['connection-refused', undefined, false],
  ['timeout', undefined, false], ['tls-failure', undefined, false], ['connect-failure', undefined, false], ['invalid', undefined, false],
]) test('DTO classification table: ' + classification + '/' + code, () => {
  const decoded = decodeNetworkDTO(dto([result(defaultUrl, classification, code)]), 'probe');
  assert.ok(decoded); assert.equal(transportReachable(decoded.results[0]), reachable);
});

test('DTO rejects malformed, contradictory, over-limit and non-canonical responses', () => {
  const candidates = [
    { ...dto(), results: [] }, { ...dto(), runtime: { distribution: 'Ubuntu', changedAt: '100' } }, { ...dto(), pending: 'false' },
    { ...dto(), applied: { mode: 'proxy' } }, dto([result('HTTP://LOCALHOST:80/')]), dto([{ ...result(), status: 407 }]),
    dto([{ ...result(), status: 401 }]), dto([{ ...result(defaultUrl, 'proxy-authentication-required', 407), reachable: true }]),
    dto([{ ...result(), mode: 'direct' }]), dto([{ ...result(), classification: 'secret' }]),
  ];
  for (const candidate of candidates) assert.equal(decodeNetworkDTO(candidate, 'probe'), null);
  assert.equal(decodeNetworkDTO(dto(Array.from({ length: 6 }, (_, i) => result('http://localhost:' + (7900 + i)))), 'detect'), null);
  assert.equal(decodeNetworkDTO(dto([result(), result()]), 'detect'), null);
});

test('runtime acknowledgment includes mode and exact canonical URL; legacy proves only inherit', () => {
  assert.equal(matchesRuntime(status(), fields, 0), true);
  assert.equal(matchesRuntime(status(), fields, 0, { mode: 'proxy', url: defaultUrl }), false);
  assert.equal(matchesRuntime(status(), fields, 0, { mode: 'direct' }), false);
  const proxy = status({ codexCommand: 'wsl', ...fields, wslProxyMode: 'proxy', wslProxyUrl: defaultUrl });
  assert.equal(matchesRuntime(proxy, fields, 0, { mode: 'proxy', url: defaultUrl }, defaultUrl), true);
  assert.equal(matchesRuntime(proxy, fields, 0, { mode: 'proxy', url: 'http://localhost:7897' }), false);
  assert.equal(matchesRuntime({ ...proxy, runtimePending: true }, fields, 0, { mode: 'proxy', url: defaultUrl }), false);
  assert.equal(matchesRuntime({ ...proxy, selectionApplied: false }, fields, 0, { mode: 'proxy', url: defaultUrl }), false);
  assert.equal(matchesRuntime({ ...proxy, selectionApplied: undefined }, fields, 0, { mode: 'proxy', url: defaultUrl }), false);
  const legacy = status(); delete legacy.selectionApplied; assert.equal(matchesRuntime(legacy, fields, 0), true);
  assert.equal(matchesRuntime({ ...proxy, selectionApplied: 'true' }, fields, 0, { mode: 'proxy', url: defaultUrl }), false);
  assert.equal(matchesRuntime(status(), fields, 0, { mode: 'inherit' }, 'http://localhost:7900'), false);
  const direct = status({ codexCommand: 'wsl', ...fields, wslProxyMode: 'direct', wslProxyUrl: 'http://localhost:7898' });
  assert.equal(matchesRuntime(direct, fields, 0, { mode: 'direct' }, defaultUrl), false);
});

test('network saves only two global fields and preserves dirty WSL, CLI and context drafts', async () => {
  const f = fixture(); await ready(f);
  f.face.editWsl('wslDefaultCwd', '/unsaved'); f.face.editCli('effort', 'low'); f.face.editContext('contextWindow', '1000');
  f.face.editNetworkMode('proxy'); assert.equal(f.state().network.canSave, false);
  f.face.probeNetwork(); await tick();
  const call = f.calls.find(args => args[0] === '/relay-codex-network');
  assert.deepEqual(call.slice(0, 3), ['/relay-codex-network', 'probe', { mode: 'proxy', proxyUrl: defaultUrl }]);
  assert.equal(f.state().network.canSave, true);
  f.face.saveNetwork(); await tick();
  assert.deepEqual(f.mutations, [[{ op: 'set', path: ['wslProxyMode'], value: 'proxy' }, { op: 'set', path: ['wslProxyUrl'], value: defaultUrl }]]);
  assert.equal(f.state().wslDefaultCwd, '/unsaved'); assert.equal(f.host.value.wslDefaultCwd, '/work');
  assert.equal(f.state().cliValues.effort, 'low'); assert.equal(f.state().contextValues.contextWindow, '1000'); assert.equal(f.state().cliDirty, true);
  assert.equal(f.state().network.dirty, false); assert.equal(f.state().runtimeApplied, false); assert.deepEqual(f.state().network.applied, { mode: 'inherit' });
  f.face.pauseRuntimeChecks(); f.controller.dispose();
});

for (const code of [401, 403, 407]) test('transport authentication result activation guard ' + code, async () => {
  const f = fixture(async () => ({ ok: true, value: dto([result(defaultUrl, code === 407 ? 'proxy-authentication-required' : 'upstream-authentication-required', code)]) }));
  await ready(f); f.face.detectNetwork(); await tick();
  assert.deepEqual(f.calls.find(args => args[0] === '/relay-codex-network').slice(0, 3), ['/relay-codex-network', 'detect', {}]);
  f.face.useNetworkProxy(defaultUrl); assert.equal(f.state().network.canSave, code !== 407);
  assert.equal(f.state().network.mode, code === 407 ? 'inherit' : 'proxy'); f.controller.dispose();
});

for (const failure of [async () => ({ ok: false, error: { message: 'secret /auth', code: 'DENIED' } }), async () => { throw new Error('secret'); }, async () => ({ ok: true, value: {} })])
  test('network RPC rejection never uses HTTP or leaks messages', async () => {
    const f = fixture(failure); await ready(f); f.face.detectNetwork(); await tick();
    assert.ok(f.state().network.error); assert.equal(f.state().network.results.length, 0);
    assert.ok(f.http.every(url => url === '/api/relay/codex/status')); assert.doesNotMatch(JSON.stringify(f.state().network), /secret|DENIED|\/auth/); f.controller.dispose();
  });

test('rapid URL edits and overlapping probe/detect fence stale responses and abort old requests', async () => {
  const waits = [];
  const f = fixture((...args) => new Promise(resolve => waits.push({ args, resolve }))); await ready(f);
  f.face.editNetworkMode('proxy'); f.face.probeNetwork(); await tick();
  f.face.editNetworkUrl('http://localhost:7898'); assert.equal(waits[0].args[3].aborted, true);
  f.face.probeNetwork(); await tick(); f.face.detectNetwork(); await tick();
  assert.equal(waits[1].args[3].aborted, true);
  waits[2].resolve({ ok: true, value: dto([result('http://localhost:7898')]) }); await tick();
  waits[0].resolve({ ok: true, value: dto() }); waits[1].resolve({ ok: true, value: dto([result('http://localhost:7898', 'timeout', undefined)]) }); await tick();
  assert.equal(f.state().network.results[0].proxyUrl, 'http://localhost:7898'); assert.equal(f.state().network.results[0].classification, 'reachable');
  f.face.useNetworkProxy('http://localhost:7898'); assert.equal(f.state().network.canSave, true);
  f.face.editNetworkUrl(defaultUrl); assert.equal(f.state().network.canSave, false); f.controller.dispose();
});

for (const fence of ['close', 'cancel', 'login', 'reselect']) test('late response cannot survive ' + fence, async () => {
  let resolve, signal; const f = fixture((channel, method, payload, abort) => { signal = abort; return new Promise(r => { resolve = r; }); });
  await ready(f); f.face.detectNetwork(); await tick();
  if (fence === 'close') f.face.pauseRuntimeChecks();
  if (fence === 'cancel') f.face.cancelNetwork();
  if (fence === 'login') f.face.setLoginPending(true);
  if (fence === 'reselect') {
    f.host.value.wslDistribution = 'Debian'; f.notify();
    f.host.value.wslDistribution = 'Ubuntu'; f.notify();
  }
  assert.equal(signal.aborted, true); resolve({ ok: true, value: dto() }); await tick();
  assert.equal(f.state().network.results.length, 0); assert.equal(f.state().network.busy, null); f.controller.dispose();
});

for (const mismatch of ['epoch', 'distribution', 'url', 'applied']) test('DTO ' + mismatch + ' mismatch is never selectable', async () => {
  const value = dto();
  if (mismatch === 'epoch') value.runtime.changedAt = 101;
  if (mismatch === 'distribution') value.runtime.distribution = 'Debian';
  if (mismatch === 'url') value.results[0].proxyUrl = 'http://localhost:7898';
  if (mismatch === 'applied') value.applied = { mode: 'direct' };
  const f = fixture(async () => ({ ok: true, value })); await ready(f); f.face.editNetworkMode('proxy'); f.face.probeNetwork(); await tick();
  assert.equal(f.state().network.error, 'invalid-response'); assert.equal(f.state().network.canSave, false); f.controller.dispose();
});

test('saved URL remains part of the fingerprint even in inherit mode', async () => {
  const f = fixture(); await ready(f); f.face.detectNetwork(); await tick(); assert.equal(f.state().network.results.length, 1);
  f.host.value.wslProxyUrl = 'http://localhost:7900'; f.notify(); await tick();
  assert.equal(f.state().network.results.length, 0); assert.equal(f.state().runtimeApplied, false);
  f.setStatus(status({ ...f.host.value }, 101)); f.face.checkRuntime(); await tick(); assert.equal(f.state().runtimeApplied, true); f.controller.dispose();
});

test('profile one-to-two-to-one reselection fences an outstanding response from the same original profile', async () => {
  let resolve, abort; const f = fixture((channel, method, payload, signal) => { abort = signal; return new Promise(r => { resolve = r; }); });
  const one = { id: 'one', name: 'One', ...fields };
  const two = { id: 'two', name: 'Two', ...fields, wslCodexHome: '/home/two/.codex' };
  f.host.value.wslAccountProfiles = [one, two]; f.host.value.wslActiveAccountProfileId = 'one'; f.notify();
  f.setStatus(status({ ...f.host.value, ...one })); f.face.checkRuntime(); await tick(); assert.equal(f.state().runtimeApplied, true);
  f.face.detectNetwork(); await tick(); f.face.activateProfile('two'); await tick();
  assert.equal(f.host.value.wslActiveAccountProfileId, 'two'); assert.equal(abort.aborted, true);
  f.face.activateProfile('one'); await tick(); assert.equal(f.host.value.wslActiveAccountProfileId, 'one');
  f.setStatus(status({ ...f.host.value, ...one }, 100)); f.face.checkRuntime(); await tick();
  resolve({ ok: true, value: dto() }); await tick(); assert.equal(f.state().network.results.length, 0); assert.equal(f.state().network.busy, null); f.controller.dispose();
});

test('restore is inherit, discard is network-only, save failure preserves all drafts', async () => {
  const f = fixture(); await ready(f);
  f.face.editWsl('wslDefaultCwd', '/draft'); f.face.editContext('contextWindow', '1000');
  f.face.editNetworkMode('direct'); f.face.restoreNetworkInheritance(); assert.equal(f.state().network.mode, 'inherit');
  f.face.editNetworkUrl('http://localhost:7898'); f.face.discardNetwork();
  assert.equal(f.state().wslDefaultCwd, '/draft'); assert.equal(f.state().contextValues.contextWindow, '1000');
  f.face.editNetworkMode('direct'); f.setAccount(async () => ({ ok: false })); f.face.saveNetwork(); await tick();
  assert.equal(f.state().network.error, 'save'); assert.equal(f.state().network.mode, 'direct'); assert.equal(f.mutations.length, 0);
  assert.equal(f.state().wslDefaultCwd, '/draft'); assert.equal(f.state().contextValues.contextWindow, '1000'); f.controller.dispose();
});

test('closing during pre-save account fence prevents mutation; active save disables new actions', async () => {
  const f = fixture(); await ready(f); f.face.editNetworkMode('direct');
  let resolve; f.setAccount(() => new Promise(r => { resolve = r; })); f.face.saveNetwork(); await tick();
  assert.equal(f.state().network.enabled, false); f.face.detectNetwork(); f.face.editNetworkUrl('http://localhost:7898');
  assert.equal(f.state().network.url, defaultUrl); f.face.pauseRuntimeChecks();
  resolve({ ok: true, value: { available: true, state: 'idle', pending: null } }); await tick();
  assert.equal(f.mutations.length, 0); f.controller.dispose();
});

test('connected selection without applied launch proof never acknowledges proxy', async () => {
  const f = fixture(); await ready(f); f.host.value.wslProxyMode = 'proxy'; f.notify();
  f.setStatus({ ...status({ ...f.host.value }, 101), selectionApplied: false }); f.face.checkRuntime(); await tick();
  assert.equal(f.state().runtimeApplied, false); assert.equal(f.state().network.pending, true); assert.equal(f.state().network.enabled, false);
  assert.deepEqual(f.state().network.applied, { mode: 'inherit' });
  f.setStatus(status({ ...f.host.value }, 101)); f.face.checkRuntime(); await tick(); assert.equal(f.state().runtimeApplied, true); f.controller.dispose();
});

test('pending backend status preserves applied-vs-saved distinction until exact acknowledgment', async () => {
  const f = fixture(); await ready(f); f.face.editNetworkMode('direct'); f.face.saveNetwork(); await tick();
  f.setStatus({ ...status({ codexCommand: 'wsl', ...fields, wslProxyMode: 'inherit', wslProxyUrl: defaultUrl }), selectionPending: true, runtimePending: true });
  f.face.checkRuntime(); await tick(); assert.equal(f.state().network.pending, true); assert.equal(f.state().runtimeApplied, false);
  assert.deepEqual(f.state().network.applied, { mode: 'inherit' }); assert.deepEqual(f.state().network.saved, { mode: 'direct' });
  f.setStatus(status({ ...f.host.value }, 101)); f.face.checkRuntime(); await tick();
  assert.equal(f.state().runtimeApplied, true); assert.equal(f.state().network.pending, false); assert.deepEqual(f.state().network.applied, { mode: 'direct' }); f.controller.dispose();
});
