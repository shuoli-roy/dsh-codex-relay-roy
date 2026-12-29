import test from 'node:test';
import assert from 'node:assert/strict';
import * as esbuild from 'esbuild-wasm';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const built = await esbuild.build({ absWorkingDir: fileURLToPath(new URL('..', import.meta.url)),
  entryPoints: ['src/client/codex-card-controller.ts'], bundle: true, platform: 'node', format: 'cjs', write: false,
  external: ['@deepseek-ai/*'] });
const module = { exports: {} };
vm.runInThisContext('(function(require,module,exports){' + built.outputFiles[0].text + '\n})')(
  name => { assert.equal(name, '@deepseek-ai/dsh-client-store'); return { createSnapshotStore: initial => {
    let value = initial; return { getSnapshot: () => value, set: next => { value = next; }, subscribe: () => () => {} };
  } }; }, module, module.exports);
const { CodexCardController } = module.exports;
const tick = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); };
const fields = { wslDistribution: 'Ubuntu', wslCodexExecutable: '/bin/codex', wslCodexHome: '/home/mock/.codex', wslDefaultCwd: '/work' };
const model = id => ({ id, name: id, reasoningEfforts: ['high'], defaultReasoningEffort: 'high', serviceTiers: [] });
const cli = models => ({ available: true, runtime: { distribution: 'Ubuntu', version: 'mock', executable: '/bin/codex',
  linuxHome: '/home/mock', codexHome: '/home/mock/.codex' }, models, config: { model: 'old', effort: 'high',
  serviceTier: null, contextWindow: null, autoCompactTokenLimit: null, autoCompactScope: null } });
function fixture(refresh) {
  let listener;
  const host = { status: 'ready', writable: true, value: { codexCommand: 'wsl', ...fields } };
  const calls = [];
  const controller = new CodexCardController({ getSnapshot: () => host, subscribe: fn => { listener = fn; return () => {}; } },
    async (url) => {
      assert.equal(url, '/api/relay/codex/status');
      return { ok: true, json: async () => ({ state: 'connected', runtime: {
        source: 'wsl', distribution: 'Ubuntu', codexHome: '/home/mock/.codex', path: '/bin/codex', defaultCwd: '/work' } }) };
    }, { call: async (channel, method, payload) => {
      assert.equal(channel, '/relay-codex-cli');
      calls.push([method, payload]);
      if (method === 'refreshModels') return refresh(payload);
      assert.equal(method, 'read');
      return { ok: true, value: cli([model('old')]) };
    } });
  const face = controller.inject();
  const state = () => face.hooks.codexCard.getSnapshot();
  return { controller, face, state, calls, change: () => { host.value.wslCodexHome = '/home/other/.codex'; listener(); } };
}

test('explicit client RPC refresh preserves dirty CLI/context baseline and drafts', async () => {
  const f = fixture(async payload => { assert.deepEqual(payload, {});
    return { ok: true, value: cli([model('old'), model('actual')]) }; });
  f.face.loadCli(); await tick();
  assert.equal(f.state().runtimeApplied, true);
  assert.equal(f.calls.filter(([method]) => method === 'refreshModels').length, 0);
  f.face.editCli('model', 'actual'); f.face.editContext('contextWindow', '1000');
  assert.equal(f.state().cliDirty, true);
  f.face.refreshModels(); await tick();
  assert.equal(f.state().modelsRefreshStatus, 'ready');
  assert.equal(f.state().cliValues.model, 'actual');
  assert.equal(f.state().contextValues.contextWindow, '1000');
  assert.equal(f.state().cli.config.model, 'old');
  assert.equal(f.state().cliDirty, true);
  assert.equal(f.state().cliInvalid, false);
  f.controller.dispose();
});

test('native refresh provenance and all advertised levels survive without auto-selecting the newest model', async () => {
  const levels = ['low','medium','high','xhigh','max','ultra','persistent'];
  const latest = { ...model('gpt-6.3-astra'), reasoningEfforts: levels };
  let refresh = 'native-updated';
  const f = fixture(async () => ({ ok: true, value: { ...cli([latest, model('old')]), catalog: { refresh } } }));
  try {
    f.face.loadCli(); await tick();
    f.face.refreshModels(); await tick();
    assert.equal(f.state().modelsRefreshSource, 'native-updated');
    assert.equal(f.state().cliValues.model, 'old');
    assert.equal(f.state().cliDirty, false);
    assert.deepEqual(f.state().cli.models[0].reasoningEfforts, levels);
    f.face.editCli('model', latest.id); f.face.editCli('effort', 'persistent');
    assert.equal(f.state().cliInvalid, false);
    refresh = 'native-cache'; f.face.refreshModels(); await tick();
    assert.equal(f.state().modelsRefreshSource, 'native-cache');
    assert.equal(f.state().cliValues.effort, 'persistent');
    assert.equal(f.state().cli.config.model, 'old');
    assert.ok(f.calls.every(([method]) => method !== 'write'));
  } finally { f.controller.dispose(); }
});

test('client shows authoritative empty separately from fetch failure', async () => {
  let failed = false;
  const f = fixture(async () => failed ? { ok: false, error: { code: 'CODEX_CLI_MODELS_ACCOUNT_REQUIRED', message: 'secret', details: { secret: true } } }
    : { ok: true, value: cli([]) });
  f.face.loadCli(); await tick();
  f.face.refreshModels(); await tick();
  assert.equal(f.state().modelsRefreshStatus, 'empty');
  assert.equal(f.state().cli.models.length, 0);
  failed = true;
  f.face.refreshModels(); await tick();
  assert.equal(f.state().modelsRefreshStatus, 'failed');
  assert.equal(f.state().modelsRefreshing, false);
  assert.deepEqual(f.state().cliRequestError, { operation: 'refreshModels', code: 'CODEX_CLI_MODELS_ACCOUNT_REQUIRED' });
  f.controller.dispose();
});

test('client runtime generation rejects delayed catalog from previous selection', async () => {
  let resolve;
  const f = fixture(() => new Promise(r => { resolve = r; }));
  f.face.loadCli(); await tick();
  f.face.refreshModels();
  assert.equal(f.state().modelsRefreshing, true);
  f.change();
  resolve({ ok: true, value: cli([model('late')]) });
  await tick();
  assert.equal(f.state().modelsRefreshing, false);
  assert.equal(f.state().modelsRefreshStatus, 'idle');
  assert.equal(f.state().cli, null);
  f.controller.dispose();
});

test('login start fences an outstanding explicit catalog response', async () => {
  let resolve;
  const f = fixture(() => new Promise(r => { resolve = r; }));
  f.face.loadCli(); await tick();
  f.face.refreshModels(); f.face.setLoginPending(true);
  resolve({ ok: true, value: cli([model('late')]) });
  await tick();
  assert.equal(f.state().modelsRefreshStatus, 'idle');
  assert.deepEqual(f.state().cli.models.map(m => m.id), ['old']);
  f.controller.dispose();
});
