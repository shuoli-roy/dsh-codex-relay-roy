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
const model = { id: 'mock', name: 'mock', reasoningEfforts: ['high', 'low'], defaultReasoningEffort: 'high', serviceTiers: [] };
const cli = { available: true, runtime: { distribution: 'Ubuntu', version: 'mock', executable: '/bin/codex',
  linuxHome: '/home/mock', codexHome: '/home/mock/.codex' }, models: [model], config: { model: 'mock', effort: 'high',
  serviceTier: null, contextWindow: null, autoCompactTokenLimit: null, autoCompactScope: null } };
function fixture(rpc) {
  const httpCalls = [], rpcCalls = [];
  const scope = { getSnapshot: () => ({ status: 'ready', writable: true, value: { codexCommand: 'wsl', ...fields } }), subscribe: () => () => {} };
  const controller = new CodexCardController(scope, async (url, init) => {
    httpCalls.push([url, init]);
    if (url.endsWith('/status')) return { ok: true, json: async () => ({ state: 'connected', runtime: {
      source: 'wsl', distribution: 'Ubuntu', codexHome: '/home/mock/.codex', path: '/bin/codex', defaultCwd: '/work' } }) };
    return { ok: true, json: async () => cli };
  }, rpc === undefined ? undefined : { call: async (...args) => { rpcCalls.push(args); return rpc(...args); } });
  const face = controller.inject();
  return { controller, face, httpCalls, rpcCalls, state: () => face.hooks.codexCard.getSnapshot() };
}

test('injected official caller handles read, refreshModels and write, with no settings HTTP', async () => {
  const f = fixture(async () => ({ ok: true, value: cli }));
  f.face.loadCli(); await tick();
  f.face.refreshModels(); await tick();
  f.face.editCli('effort', 'low'); f.face.saveCli(); await tick();
  assert.deepEqual(f.rpcCalls, [
    ['/relay-codex-cli', 'read', {}], ['/relay-codex-cli', 'refreshModels', {}], ['/relay-codex-cli', 'write', { effort: 'low' }],
  ]);
  assert.ok(f.httpCalls.every(([url]) => url === '/api/relay/codex/status'));
  assert.equal(f.state().cliDirty, false);
  assert.equal(f.state().modelsRefreshErrorCode, null);
  f.controller.dispose();
});

test('missing CLI recovers through API refresh; invalid effort resets to null and errors clear on reread', async () => {
  let phase='error'; const saved=[];
  const value={...cli,apiProfile:true,catalog:{refresh:'api-online',total:12,native:3,checkedAt:Date.now()},
    models:[{...model,id:'plain',reasoningEfforts:[],defaultReasoningEffort:null}]};
  const f=fixture(async (_,method,payload)=>{
    if(phase==='error')return {ok:false,error:{code:'CODEX_CLI_API_DENIED'}};
    if(method==='write')saved.push(payload);
    return {ok:true,value};
  });
  try {
    f.face.loadCli(); await tick(); assert.equal(f.state().cliFailed,true);
    phase='ok'; f.face.refreshModels(); await tick(); assert.equal(f.state().cliFailed,false);
    assert.equal(f.state().modelsRefreshSource,'api-online');
    f.face.editCli('model','plain');assert.equal(f.state().cliInvalid,true);
    f.face.editCli('effort','');assert.equal(f.state().cliInvalid,false);
    f.face.saveCli();await tick();assert.deepEqual(saved,[{model:'plain',effort:null}]);
    phase='error';f.face.refreshModels(); await tick();assert.equal(f.state().modelsRefreshStatus,'failed');
    phase='ok';f.face.loadCli();await tick();assert.equal(f.state().modelsRefreshStatus,'idle');
    assert.equal(f.state().cliRequestError,null);
  } finally {f.controller.dispose();}
});

test('only explicit absence of injected RPC permits legacy ordinary-web HTTP', async () => {
  const f = fixture();
  f.face.loadCli(); await tick();
  f.face.refreshModels(); await tick();
  f.face.editCli('effort', 'low'); f.face.saveCli(); await tick();
  assert.deepEqual(f.rpcCalls, []);
  const calls = f.httpCalls.filter(([url]) => url.endsWith('/cli-settings'));
  assert.equal(calls.length, 3);
  assert.equal(calls[0][1].method, undefined);
  assert.deepEqual(JSON.parse(calls[1][1].body), { action: 'refreshModels' });
  assert.deepEqual(JSON.parse(calls[2][1].body), { effort: 'low' });
  f.controller.dispose();
});

for (const [name, failedReply, code] of [
  ['admission rejection', async () => ({ ok: false, error: { code: 'CODEX_CLI_FORBIDDEN', message: 'secret RPC TOML /path', details: { token: 'secret' } } }), 'CODEX_CLI_FORBIDDEN'],
  ['native account rejection', async () => ({ ok: false, error: { code: 'CODEX_CLI_MODELS_ACCOUNT_REQUIRED', message: 'secret' } }), 'CODEX_CLI_MODELS_ACCOUNT_REQUIRED'],
  ['transport throw', async () => { throw Object.assign(new Error('secret token /path'), { code: 'CODEX_CLI_FORBIDDEN' }); }, 'CODEX_CLI_RPC_FAILED'],
  ['unknown code', async () => ({ ok: false, error: { code: 'CODEX_CLI_SECRET_TOKEN', message: 'secret' } }), 'CODEX_CLI_RPC_FAILED'],
  ['malformed reply', async () => ({}), 'CODEX_CLI_RESPONSE_INVALID'],
]) test(name + ' never falls back and preserves draft/baseline with code-only diagnostics', async () => {
  let fail = false;
  const f = fixture(async (...args) => fail ? failedReply(...args) : { ok: true, value: cli });
  f.face.loadCli(); await tick();
  f.face.editCli('effort', 'low'); f.face.editContext('contextWindow', '1000');
  fail = true;
  f.face.refreshModels(); await tick();
  assert.equal(f.state().modelsRefreshStatus, 'failed');
  assert.equal(f.state().modelsRefreshErrorCode, code);
  assert.deepEqual(f.state().cliRequestError, { operation: 'refreshModels', code });
  assert.equal(f.state().cli.config.effort, 'high');
  assert.equal(f.state().cliValues.effort, 'low');
  assert.equal(f.state().contextValues.contextWindow, '1000');
  assert.equal(f.state().cliDirty, true);
  assert.doesNotMatch(JSON.stringify(f.state().cliRequestError), /secret|token|TOML|\/path/);
  assert.ok(f.httpCalls.every(([url]) => url.endsWith('/status')));
  fail = false; f.face.refreshModels(); await tick();
  assert.equal(f.state().modelsRefreshErrorCode, null);
  f.controller.dispose();
});

test('RPC read rejection and write refusal never trigger HTTP and write keeps edits', async () => {
  let fail = true;
  const f = fixture(async () => fail ? { ok: false, error: { code: 'CODEX_CLI_WRITE_BUSY' } } : { ok: true, value: cli });
  f.face.loadCli(); await tick();
  assert.equal(f.state().cliFailed, true);
  assert.deepEqual(f.state().cliRequestError, { operation: 'read', code: 'CODEX_CLI_WRITE_BUSY' });
  fail = false; f.face.loadCli(); await tick();
  f.face.editCli('effort', 'low'); fail = true; f.face.saveCli(); await tick();
  assert.equal(f.state().cliDirty, true);
  assert.equal(f.state().cliValues.effort, 'low');
  assert.deepEqual(f.state().cliRequestError, { operation: 'write', code: 'CODEX_CLI_WRITE_BUSY' });
  assert.ok(f.httpCalls.every(([url]) => url.endsWith('/status')));
  f.controller.dispose();
});
