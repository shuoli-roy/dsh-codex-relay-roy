import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import * as esbuild from 'esbuild-wasm';
import { JSDOM } from 'jsdom';
const require = createRequire(import.meta.url);
const built = await esbuild.build({ absWorkingDir: path.resolve(import.meta.dirname, '..'), entryPoints: ['src/client/CliVersionPanel.tsx', 'src/client/cli-maintenance-client.ts', 'src/client/locales.ts'], outdir: 'unused', bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic', write: false, external: ['react', 'react/jsx-runtime', '@deepseek-ai/*'] });
const load = file => { const module = { exports: {} }; vm.runInThisContext('(function(require,module,exports){' + file.text + '\n})')(require, module, module.exports); return module.exports; };
const { CliVersionPanel } = load(built.outputFiles.find(file => file.path.endsWith('CliVersionPanel.js')));
const { decodeCliMaintenance, requestCliMaintenance, maintenanceMessages } = load(built.outputFiles.find(file => file.path.endsWith('cli-maintenance-client.js')));
const { en, zh } = load(built.outputFiles.find(file => file.path.endsWith('locales.js')));
function value(comparison = 'unchecked') {
  return { runtime: { distribution: 'Ubuntu', executable: '/home/mock/.npm/lib/node_modules/@openai/codex/bin/codex.js', fingerprint: 'mock-runtime' },
    current: '0.100.0', probe: 'ready', upgrade: { supported: true, reason: 'supported', prefix: '/home/mock/.npm' }, registry: 'https://registry.npmjs.org',
    latest: comparison === 'unchecked' ? null : '0.170.0', comparison, intent: comparison === 'update' ? { token: 'mock-intent', target: '0.170.0', expiresAt: Date.now() + 120000 } : null };
}
const t = (key, args) => args ? key + ':' + Object.values(args).join(',') : key;
test('maintenance diagnostics cover every admitted server error, redact raw failures and never replay installation', async () => {
  const { MAINTENANCE_SAFE_ERRORS } = await import('../codex-cli-maintenance-route.js');
  for (const code of Object.keys(MAINTENANCE_SAFE_ERRORS)) assert.ok(Object.hasOwn(maintenanceMessages, code),code);
  for (const key of Object.values(maintenanceMessages)) assert.ok(en[key] && zh[key],key);
  for (const [response, expected] of [
    [new Error('transport failure for /relay-codex-maintenance/upgrade: HTTP 403'), 'FORBIDDEN'],
    [new Error('transport failure for /relay-codex-maintenance/check: HTTP 404'), 'ROUTE'],
    [new Error('network failure secret /private'), 'TRANSPORT'],
    [new Error('transport failure for /relay-codex-maintenance/status: HTTP 504'), 'TIMEOUT'],
    [{ok:false,error:{code:'CODEX_MAINTENANCE_DOWNLOAD',message:'secret URL'}},'DOWNLOAD'],
    [{ok:false,error:{code:'CODEX_MAINTENANCE_INTEGRITY'}},'INTEGRITY'],
    [{ok:false,error:{code:'CODEX_MAINTENANCE_SECRET'}},'INTERNAL'],
    [{ok:true,value:{pending:true,jobId:'bad/path'}},'RESPONSE'],[undefined,'RESPONSE'],
  ]) {
    let calls=0;
    const rpc={call: async () => { calls++; if(response instanceof Error) throw response; return response; }};
    await assert.rejects(requestCliMaintenance(rpc,'upgrade',{background:true},new AbortController().signal), {message:'CODEX_MAINTENANCE_'+expected});
    assert.equal(calls,1);
  }
});
test('background status uses only the confirmed receipt and recovers from a transient status transport loss', async () => {
  const calls=[];
  const rpc={call:async(channel,method,payload)=>{
    calls.push([method,payload]);
    if(calls.length===2) throw new Error('dropped response');
    return {ok:true,value:calls.length<4?{pending:true,jobId:'test-id'}:{...value(),current:'0.170.0',latest:'0.170.0',comparison:'current',upgraded:true}};
  }};
  const confirmation={intent:'mock-intent',confirmed:true,background:true};
  const result=await requestCliMaintenance(rpc,'upgrade',confirmation,new AbortController().signal);
  assert.equal(result.upgraded,true);
  assert.deepEqual(calls,[['upgrade',confirmation],...Array(3).fill(['status',{jobId:'test-id'}])]);
});
test('cancelling observation does not resubmit an accepted background upgrade', async () => {
  const abort=new AbortController(); const calls=[];
  const pending=requestCliMaintenance({call:async(_,method)=>{calls.push(method);return {ok:true,value:{pending:true,jobId:'demo'}}}},'upgrade',{background:true},abort.signal);
  await new Promise(resolve=>setImmediate(resolve));abort.abort();
  await assert.rejects(pending, {message:'CODEX_MAINTENANCE_CANCELLED'});assert.deepEqual(calls,['upgrade']);
});
test('client decoder rejects false current, unsafe text and malformed versions/intents', () => {
  for (const payload of [{ ...value(), current: 'latest' }, { ...value('update'), comparison: 'current' }, { ...value(), runtime: { ...value().runtime, executable: 'evil\n/path' } },
    { ...value('update'), intent: { token: 'secret\n', target: '0.170.0', expiresAt: 123 } }, { ...value(), upgrade: { supported: false, reason: 'manual', prefix: '/other' } }]) assert.throws(() => decodeCliMaintenance(payload));
  assert.equal(decodeCliMaintenance(value()).comparison, 'unchecked');
});
test('decoder distinguishes detected method from upgrade support and normalizes pre-method Hosts', () => {
  const data = value('update'), allowed = data.upgrade;
  const manual = { supported: false, reason: 'manual', prefix: null };
  for (const method of ['standalone', 'npm']) {
    assert.equal(decodeCliMaintenance({ ...data, upgrade: { ...allowed, method } }).upgrade.method, method);
    assert.equal(decodeCliMaintenance({ ...data, intent: null, upgrade: { ...manual, method } }).upgrade.method, method);
    assert.throws(() => decodeCliMaintenance({ ...data, upgrade: { ...manual, method } }));
  }
  assert.equal(decodeCliMaintenance(data).upgrade.method, 'npm');
  assert.equal(decodeCliMaintenance({ ...data, intent: null, upgrade: manual }).upgrade.method, null);
  for (const method of [null, undefined, 'cargo']) assert.throws(() => decodeCliMaintenance({ ...data, upgrade: { ...allowed, method } }));
});
test('panel reads actual CLI, separates Check from Upgrade and explicit confirmation/Not now', async () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost', pretendToBeVisual: true });
  for (const key of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'MutationObserver']) globalThis[key] = dom.window[key];
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true }); globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const React = require('react'); const { render, waitFor, fireEvent, act, cleanup } = await import('@testing-library/react');
  const calls = [], busy = []; let expired = false;
  const rpc = { call: async (channel, method, payload) => {
    calls.push([channel, method, payload]);
    const data = method === 'upgrade' ? { ...value(), current: '0.170.0', latest: '0.170.0', comparison: 'current', upgraded: true } : value(method === 'check' ? 'update' : 'unchecked');
    if (expired && data.intent) data.intent.expiresAt = Date.now() - 1;
    return { ok: true, value: data };
  } };
  const props = { rpc, contextKey: 'a', enabled: true, writable: true, onUpgradeBusy: value => busy.push(value), t };
  const ui = render(React.createElement(CliVersionPanel, props));
  try {
    await waitFor(() => assert.match(ui.container.textContent, /0.100.0/));
    assert.equal(calls.length, 1); assert.equal(calls[0][1], 'read'); assert.equal(ui.queryByText('cliVersionUpgrade'), null);
    fireEvent.click(ui.getByText('cliVersionCheck'));
    await waitFor(() => ui.getByText('cliVersionUpgrade'));
    assert.equal(calls.filter(call => call[1] === 'upgrade').length, 0);
    fireEvent.click(ui.getByText('cliVersionUpgrade'));
    assert.match(ui.getByRole('group').textContent, /0.100.0,0.170.0,Ubuntu,\/home\/mock\/.npm/);
    assert.equal(calls.length, 2);
    fireEvent.click(ui.getByRole('group').querySelectorAll('button')[1]);
    assert.equal(ui.queryByRole('group'), null); assert.equal(calls.length, 2); assert.equal(ui.queryByText('cliVersionUpgrade'), null);
    fireEvent.click(ui.getByText('cliVersionCheck')); await waitFor(() => ui.getByText('cliVersionUpgrade'));
    fireEvent.click(ui.getByText('cliVersionUpgrade')); fireEvent.click(ui.getByText('cliVersionConfirmUpgrade:0.170.0'));
    await waitFor(() => ui.getByText('cliVersionUpgraded'));
    assert.deepEqual(calls.at(-1), ['/relay-codex-maintenance', 'upgrade', { intent: 'mock-intent', confirmed: true }]);
    assert.deepEqual(busy, [true, false]); assert.match(ui.container.textContent, /0.170.0/);
    expired = true; fireEvent.click(ui.getByText('cliVersionCheck')); await waitFor(() => ui.getByText('cliVersionUpgrade'));
    fireEvent.click(ui.getByText('cliVersionUpgrade')); assert.equal(document.activeElement, ui.getByRole('group'));
    fireEvent.click(ui.getByText('cliVersionConfirmUpgrade:0.170.0'));
    await waitFor(() => assert.match(ui.getByRole('alert').textContent, /cliVersionStaleError/));
    assert.equal(ui.queryByRole('group'), null); assert.equal(calls.filter(call => call[1] === 'upgrade').length, 1);
    assert.equal(document.activeElement, ui.getByText('cliVersionCheck'));
  } finally { await act(async () => ui.unmount()); cleanup(); dom.window.close(); }
});
for (const [language, dict] of Object.entries({ en, zh })) test(`standalone ${language}: inspect, check, confirm pinned switch, and show manual-only fallback`, async () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost' });
  for (const key of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'MutationObserver']) globalThis[key] = dom.window[key];
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
  const React = require('react'); const { render, waitFor, fireEvent, act, cleanup } = await import('@testing-library/react');
  const t = (key, args = {}) => dict[key].replace(/\{(\w+)\}/g, (_match, name) => { assert.notEqual(args[name], undefined); return args[name]; });
  const prefix = '/home/mock/.codex/packages/standalone', executable = `${prefix}/releases/0.100.0-x86_64-unknown-linux-musl/bin/codex`;
  const calls = []; let supported = true, finish;
  const rpc = { call: async (_channel, method, payload) => {
    calls.push([method, payload]);
    if (method === 'upgrade') return new Promise(resolve => { finish = resolve; });
    const data = value(method === 'check' ? 'update' : 'unchecked');
    data.runtime.executable = executable;
    data.upgrade = { supported, method: 'standalone', reason: supported ? 'supported' : 'permissions', prefix: supported ? prefix : null };
    if (!supported) data.intent = null;
    return { ok: true, value: data };
  } };
  const props = { rpc, contextKey: 'stable entry', enabled: true, writable: true, t };
  const ui = render(React.createElement(CliVersionPanel, props));
  try {
    await waitFor(() => ui.getByText(dict.cliVersionStandalone));
    assert.deepEqual(calls, [['read', {}]]); assert.ok(ui.getByText(dict.cliVersionStandaloneRoot)); assert.equal(ui.queryByText(dict.cliVersionPrefix), null);
    fireEvent.click(ui.getByText(dict.cliVersionCheck)); await waitFor(() => ui.getByText(dict.cliVersionUpgrade));
    fireEvent.click(ui.getByText(dict.cliVersionUpgrade)); const group = ui.getByRole('group');
    assert.ok(group.textContent.includes(t('cliVersionConfirmStandalone', { distribution: 'Ubuntu', current: '0.100.0', target: '0.170.0', prefix })));
    assert.ok(group.textContent.includes(executable)); assert.ok(group.textContent.includes(dict.cliVersionNoRestart)); assert.equal(calls.length, 2);
    fireEvent.click(ui.getByRole('button', { name: t('cliVersionConfirmUpgrade', { target: '0.170.0' }) }));
    await waitFor(() => assert.equal(typeof finish, 'function')); assert.ok(ui.getByText(dict.cliVersionUpgradingStandalone));
    assert.equal(ui.queryByText(dict.cliVersionUpgrade), null); assert.deepEqual(calls.at(-1), ['upgrade', { intent: 'mock-intent', confirmed: true }]);
    // An unrelated installed version is not success, even when the Host says it is current.
    await act(async () => finish({ ok: true, value: { ...value(), current: '1.2.3', latest: '1.2.3', comparison: 'current', upgraded: true } }));
    assert.ok(ui.getByRole('alert').textContent.includes(dict.cliVersionVerifyError)); assert.equal(ui.queryByText(dict.cliVersionUpgraded), null);
    supported = false; ui.rerender(React.createElement(CliVersionPanel, { ...props, contextKey: 'read only install' }));
    await waitFor(() => ui.getByText(dict.cliVersionManualPermissions)); assert.ok(ui.getByText(dict.cliVersionStandalone));
    fireEvent.click(ui.getByText(dict.cliVersionCheck)); await waitFor(() => ui.getByText(dict.cliVersionManualUpdate));
    assert.equal(ui.queryByText(dict.cliVersionUpgrade), null); assert.equal(ui.queryByRole('group'), null);
  } finally { ui.unmount(); cleanup(); dom.window.close(); }
});
test('old upgrade completion cannot clear a newer scope busy owner', async () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost' });
  for (const key of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'MutationObserver']) globalThis[key] = dom.window[key];
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
  const React = require('react'); const { render, waitFor, fireEvent, act, cleanup } = await import('@testing-library/react');
  const finish = [], owners = new Set();
  const rpc = { call: async (_channel, method) => method === 'upgrade' ? new Promise(resolve => finish.push(resolve)) : { ok: true, value: value(method === 'check' ? 'update' : 'unchecked') } };
  const props = { rpc, contextKey: 'a', enabled: true, writable: true, t,
    onUpgradeBusy: (busy, owner) => { if (busy) owners.add(owner); else owners.delete(owner); } };
  const ui = render(React.createElement(CliVersionPanel, props));
  const begin = async () => {
    await waitFor(() => ui.getByText('0.100.0'));
    fireEvent.click(ui.getByText('cliVersionCheck')); await waitFor(() => ui.getByText('cliVersionUpgrade'));
    fireEvent.click(ui.getByText('cliVersionUpgrade')); fireEvent.click(ui.getByText('cliVersionConfirmUpgrade:0.170.0'));
    await act(async () => Promise.resolve());
  };
  try {
    await begin(); assert.equal(owners.size, 1);
    ui.rerender(React.createElement(CliVersionPanel, { ...props, contextKey: 'b' }));
    await begin(); assert.equal(owners.size, 2);
    await act(async () => finish[0]({ ok: true, value: value() }));
    assert.equal(owners.size, 1, 'old completion removes only its own busy owner');
    await act(async () => finish[1]({ ok: true, value: value() })); assert.equal(owners.size, 0);
  } finally { ui.unmount(); cleanup(); dom.window.close(); }
});
test('late check and confirmation cannot survive context switch, disable, unmount or RPC refusal', async () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost' });
  for (const key of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'MutationObserver']) globalThis[key] = dom.window[key];
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
  const React = require('react'); const { render, waitFor, fireEvent, act, cleanup } = await import('@testing-library/react');
  let finish, fail = false; const calls = [];
  const rpc = { call: (_channel, method, payload, signal) => {
    calls.push({ method, payload, signal });
    if (fail) return Promise.resolve({ ok: false, error: { code: 'CODEX_MAINTENANCE_BUSY', message: 'secret token /path' } });
    if (method === 'check') return new Promise(resolve => { finish = resolve; });
    return Promise.resolve({ ok: true, value: value() });
  } };
  const props = { rpc, contextKey: 'a', enabled: true, writable: true, t };
  const ui = render(React.createElement(CliVersionPanel, props));
  try {
    await waitFor(() => ui.getByText('0.100.0'));
    fireEvent.click(ui.getByText('cliVersionCheck')); await waitFor(() => assert.equal(typeof finish, 'function'));
    const old = calls.at(-1); ui.rerender(React.createElement(CliVersionPanel, { ...props, contextKey: 'b' }));
    assert.equal(old.signal.aborted, true);
    await act(async () => finish({ ok: true, value: value('update') }));
    assert.equal(ui.queryByText('cliVersionUpgrade'), null);
    fireEvent.click(ui.getByText('cliVersionCheck')); await act(async () => { await Promise.resolve(); finish({ ok: true, value: value('update') }); });
    await waitFor(() => ui.getByText('cliVersionUpgrade')); fireEvent.click(ui.getByText('cliVersionUpgrade'));
    ui.rerender(React.createElement(CliVersionPanel, { ...props, contextKey: 'b', enabled: false }));
    assert.equal(ui.queryByRole('group'), null); assert.equal(calls.filter(call => call.method === 'upgrade').length, 0);
    fail = true; ui.rerender(React.createElement(CliVersionPanel, { ...props, contextKey: 'c' }));
    await waitFor(() => ui.getByRole('alert')); assert.doesNotMatch(ui.container.textContent, /secret|token|\/path/);
    fail = false; ui.rerender(React.createElement(CliVersionPanel, { ...props, contextKey: 'd' }));
    await waitFor(() => ui.getByText('0.100.0')); fireEvent.click(ui.getByText('cliVersionCheck')); await waitFor(() => assert.equal(calls.at(-1).method, 'check'));
    const last = calls.at(-1); ui.unmount(); assert.equal(last.signal.aborted, true);
    await act(async () => finish({ ok: true, value: value('update') }));
    assert.equal(ui.container.textContent, '');
  } finally { cleanup(); dom.window.close(); }
});
