import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild-wasm';
import { JSDOM } from 'jsdom';
const require = createRequire(import.meta.url), React = require('react');
const root = fileURLToPath(new URL('..', import.meta.url));
const built = await esbuild.build({ absWorkingDir: root, stdin: { contents: `export { CodexCard } from './src/client/CodexCard.tsx';
  export { CodexCardController } from './src/client/codex-card-controller.ts'; export { en, zh } from './src/client/locales.ts';`, resolveDir: root, loader: 'ts' },
  bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic', write: false, external: ['react', 'react/jsx-runtime', '@deepseek-ai/*'],
  plugins: [{ name: 'isolated-ui', setup(b) {
    b.onLoad({ filter: /(CodexRelayLogin|CodexAccountProfiles)\.tsx$/ }, a => ({ loader: 'js', contents: `export const ${a.path.includes('CodexRelayLogin') ? 'CodexRelayLogin' : 'CodexAccountProfiles'} = () => null;` }));
    b.onLoad({ filter: /\.module\.css$/ }, a => ({ loader: 'js', contents: 'export default ' + fs.readFileSync(a.path + '.classes.json', 'utf8') }));
  } }],
});
const module = { exports: {} };
vm.runInThisContext('(function(require,module,exports){' + built.outputFiles[0].text + '\n})')(name => {
  if (name === '@deepseek-ai/dsh-client-ui-primitives') return { IconChevronDownOutlineRegular: () => null };
  if (name === '@deepseek-ai/dsh-client-store') return { createSnapshotStore: initial => {
    let snapshot = initial; const listeners = new Set(); return { getSnapshot: () => snapshot, set: next => { snapshot = next; listeners.forEach(fn => fn()); },
      subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); } };
  } };
  return require(name);
}, module, module.exports);
const { CodexCard, CodexCardController, en, zh } = module.exports;
const defaultUrl = 'http://127.0.0.1:7897';
const fields = { wslDistribution: 'Ubuntu', wslCodexExecutable: '/bin/codex', wslCodexHome: '/home/mock/.codex', wslDefaultCwd: '/work' };
const cli = { available: true, runtime: { distribution: 'Ubuntu', version: 'mock', executable: '/bin/codex', linuxHome: '/home/mock', codexHome: '/home/mock/.codex' },
  models: [{ id: 'mock', name: 'mock', reasoningEfforts: ['high', 'low'], defaultReasoningEffort: 'high', serviceTiers: [] }],
  config: { model: 'mock', effort: 'high', serviceTier: 'default', contextWindow: null, autoCompactTokenLimit: null, autoCompactScope: null } };
async function fixture(locale = en) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost', pretendToBeVisual: true });
  for (const k of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'MutationObserver']) globalThis[k] = dom.window[k];
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true }); globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const testing = await import('@testing-library/react');
  let listener, epoch = 100, networkReply, networkWait;
  const host = { status: 'ready', writable: true, value: { codexCommand: 'wsl', ...fields, wslProxyMode: 'inherit', wslProxyUrl: defaultUrl } };
  const mutations = [], calls = [];
  const status = () => ({ state: 'connected', changedAt: epoch, selectionPending: false, selectionApplied: true, selection: { ...host.value },
    runtime: { source: 'wsl', distribution: 'Ubuntu', codexHome: fields.wslCodexHome, path: fields.wslCodexExecutable, defaultCwd: fields.wslDefaultCwd } });
  const response = (classification = 'reachable', code = 200) => ({ ok: true, value: { runtime: { distribution: 'Ubuntu', changedAt: epoch },
    results: [{ mode: 'proxy', proxyUrl: defaultUrl, reachable: ['reachable', 'upstream-authentication-required'].includes(classification), classification, ...(code ? { status: code } : {}) }],
    applied: { mode: host.value.wslProxyMode, ...(host.value.wslProxyMode === 'proxy' ? { url: host.value.wslProxyUrl } : {}) }, pending: false } });
  networkReply = response();
  const controller = new CodexCardController({ getSnapshot: () => host, subscribe: fn => { listener = fn; return () => {}; }, mutate: async ops => {
    mutations.push(ops); for (const op of ops) host.value[op.path[0]] = op.value; epoch++; listener(); return true;
  } }, async url => { assert.equal(url, '/api/relay/codex/status'); return { ok: true, json: async () => status() }; }, { call: async (...args) => {
    calls.push(args); if (args[0] === '/relay-codex-cli') return { ok: true, value: cli };
    if (args[0] === '/relay-codex-account') return { ok: true, value: { available: true, pending: null, state: 'idle' } };
    assert.equal(args[0], '/relay-codex-network'); return networkWait ? networkWait(...args) : networkReply;
  } });
  const face = controller.inject();
  const t = (key, params) => Object.entries(params ?? {}).reduce((s, [k, v]) => s.replaceAll('{' + k + '}', String(v)), locale[key]);
  const props = { ...face, t, useCodexCard: selector => selector(React.useSyncExternalStore(face.hooks.codexCard.subscribe, face.hooks.codexCard.getSnapshot)) };
  const ui = testing.render(React.createElement(CodexCard, props));
  const settle = async () => testing.act(async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); });
  testing.fireEvent.click(ui.getByRole('tab', { name: new RegExp('^' + locale.studioNetwork) })); await settle();
  return { ...testing, ui, controller, face, host, mutations, calls, settle, t, response,
    setReply: value => { networkReply = value; }, setWait: value => { networkWait = value; }, notify: () => listener(),
    panel: () => testing.within(ui.getByRole('region', { name: locale.networkTitle })),
    finish: () => { testing.cleanup(); controller.dispose(); dom.window.close(); } };
}

for (const [language, locale] of [['en', en], ['zh', zh]]) test('real React panel: selectable 401/403 transport, truthful ' + language + ' text, global save preserves drafts', async () => {
  const f = await fixture(locale);
  try {
    const p = f.panel();
    const regions = Array.from(f.ui.container.querySelectorAll('section')).map(node => node.getAttribute('aria-label'));
    assert.deepEqual(regions, [locale.cliSettingsTitle, locale.networkTitle, locale.wslConnectionTitle]);
    assert.equal(f.ui.container.querySelector('#relay-codex-cli-model').parentElement.parentElement.querySelectorAll('select').length, 3);
    const css = JSON.parse(fs.readFileSync(root + '/src/client/CodexCard.module.css.classes.json', 'utf8'));
    const panelCss = JSON.parse(fs.readFileSync(root + '/src/client/NetworkProxyPanel.module.css.classes.json', 'utf8'));
    assert.ok(p.getByRole('button', { name: locale.networkDetect }).classList.contains(panelCss.secondary));
    assert.equal(p.getByRole('button', { name: locale.runtimeSave }).disabled, true);
    f.fireEvent.change(f.ui.container.querySelector('#relay-codex-cli-effort'), { target: { value: 'low' } });
    f.fireEvent.change(f.ui.container.querySelector('#relay-codex-context-window'), { target: { value: '1000' } });
    f.fireEvent.change(f.ui.container.querySelector('#relay-codex-wslDefaultCwd'), { target: { value: '/unsaved' } });
    f.setReply(f.response('upstream-authentication-required', language === 'en' ? 401 : 403));
    f.fireEvent.click(p.getByRole('button', { name: locale.networkDetect })); await f.settle();
    assert.ok(p.getByText(new RegExp(language === 'en' ? 'authorization are not confirmed' : '不代表账号或模型授权成功')));
    const use = p.getByRole('button', { name: locale.networkUseProxy }); assert.equal(use.disabled, false); assert.ok(use.classList.contains(css.save));
    f.fireEvent.click(use); assert.equal(p.getByLabelText(locale.networkMode).value, 'proxy');
    assert.equal(p.getByRole('button', { name: locale.runtimeSave }).disabled, false);
    f.fireEvent.click(p.getByRole('button', { name: locale.runtimeSave })); await f.settle();
    assert.deepEqual(f.mutations[0].map(op => op.path[0]), ['wslProxyMode', 'wslProxyUrl']);
    assert.equal(f.ui.container.querySelector('#relay-codex-wslDefaultCwd').value, '/unsaved');
    assert.equal(f.ui.container.querySelector('#relay-codex-cli-effort').value, 'low');
    assert.equal(f.ui.container.querySelector('#relay-codex-context-window').value, '1000');
    assert.equal(f.face.hooks.codexCard.getSnapshot().network.applied.mode, 'proxy');
    if (language === 'en') assert.doesNotMatch(p.getByRole('heading').parentElement.textContent, /[\u4e00-\u9fff]/);
  } finally { f.finish(); }
});

test('real panel displays failures and 407 as unusable, rejects invalid URLs, restores inherit without clearing other drafts', async () => {
  const f = await fixture();
  try {
    const p = f.panel();
    f.setReply(f.response('proxy-authentication-required', 407)); f.fireEvent.click(p.getByRole('button', { name: en.networkDetect })); await f.settle();
    assert.equal(p.getByRole('button', { name: en.networkUseProxy }).disabled, true); assert.ok(p.getByText(/proxy requires authentication/));
    f.setReply({ ok: false, error: { message: 'secret backend auth payload' } });
    f.fireEvent.click(p.getByRole('button', { name: en.networkDetect })); await f.settle(); assert.equal(p.getByRole('alert').textContent, en.networkRequestFailed);
    assert.doesNotMatch(f.ui.getByRole('region', { name: en.networkTitle }).textContent, /secret/);
  } finally { f.finish(); }
});

test('real panel invalid input and discard operate only on network drafts; disabled controls are inert', async () => {
  const f = await fixture();
  try {
    const p = f.panel();
    f.fireEvent.change(f.ui.container.querySelector('#relay-codex-wslDefaultCwd'), { target: { value: '/unsaved' } });
    f.fireEvent.change(p.getByLabelText(en.networkAddress), { target: { value: 'http://user:pass@localhost:7897' } });
    assert.equal(p.getByLabelText(en.networkAddress).getAttribute('aria-invalid'), 'true'); assert.equal(p.getByRole('alert').textContent, en.networkInvalid);
    assert.equal(p.getByRole('button', { name: en.networkTest }).disabled, true); assert.equal(p.getByRole('button', { name: en.runtimeSave }).disabled, true);
    f.fireEvent.click(p.getByRole('button', { name: en.runtimeDiscard })); assert.equal(p.getByLabelText(en.networkAddress).value, defaultUrl);
    assert.equal(f.ui.container.querySelector('#relay-codex-wslDefaultCwd').value, '/unsaved');
    f.fireEvent.change(p.getByLabelText(en.networkMode), { target: { value: 'direct' } });
    f.fireEvent.click(p.getByRole('button', { name: en.networkRestoreInheritance })); assert.equal(p.getByLabelText(en.networkMode).value, 'inherit');
    f.act(() => f.face.setLoginPending(true));
    const count = f.calls.length; assert.equal(p.getByRole('button', { name: en.networkDetect }).disabled, true);
    f.fireEvent.click(p.getByRole('button', { name: en.networkDetect })); assert.equal(f.calls.length, count);
    f.act(() => { f.face.setLoginPending(false); f.host.writable = false; f.notify(); });
    assert.equal(p.getByLabelText(en.networkMode).disabled, true); assert.equal(p.getByLabelText(en.networkAddress).disabled, true);
  } finally { f.finish(); }
});

test('leaving settings cancels panel detection and ignores response even when sender resolves late', async () => {
  const f = await fixture();
  try {
    let resolve, abort;
    f.setWait((channel, method, payload, signal) => { abort = signal; return new Promise(r => { resolve = r; }); });
    f.fireEvent.click(f.panel().getByRole('button', { name: en.networkDetect })); await f.settle();
    assert.equal(f.panel().getByRole('button', { name: en.networkDetecting }).disabled, true);
    f.ui.unmount(); assert.equal(abort.aborted, true);
    resolve(f.response()); await f.settle();
    assert.equal(f.ui.container.querySelector('[role="tabpanel"]'), null);
    assert.equal(f.face.hooks.codexCard.getSnapshot().network.results.length, 0);
  } finally { f.finish(); }
});
