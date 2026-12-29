import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import * as esbuild from 'esbuild-wasm';
import { JSDOM } from 'jsdom';
const require = createRequire(import.meta.url);

test('settings refresh publishes account summary and real quota together without quota polling', async () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost', pretendToBeVisual: true });
  for (const key of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'MutationObserver']) globalThis[key] = dom.window[key];
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const built = await esbuild.build({ absWorkingDir: path.resolve(import.meta.dirname, '..'), entryPoints: ['src/client/CodexRelayLogin.tsx'], bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic', write: false, external: ['react', 'react/jsx-runtime', '@deepseek-ai/*'], plugins: [{ name: 'css-mock', setup(build) { build.onLoad({ filter: /\.module\.css$/ }, () => ({ loader: 'js', contents: 'export default {}' })); } }] });
  const module = { exports: {} };
  vm.runInThisContext('(function(require,module,exports){' + built.outputFiles[0].text + '\n})')(require, module, module.exports);
  const React = require('react');
  const { render, waitFor, fireEvent, act, cleanup } = await import('@testing-library/react');
  let fence = 'old', quotaResolve;
  const calls = [];
  const snapshot = () => ({ available: true, signedIn: true, account: { type: 'chatgpt', email: fence + '@example.com' }, allowedMethods: ['browser'], pending: null, state: 'signedIn', canRefresh: true, canLogout: true, nativeSessions: { supported: false, sessions: [] }, accountFence: fence, rateLimitsRevision: 0 });
  const rpc = { call: async (_channel, method, payload) => {
    calls.push([method, payload]);
    if (method === 'refresh') { assert.deepEqual(payload, { refreshToken: true }); fence = 'new'; return { ok: true, value: snapshot() }; }
    if (method === 'status') return { ok: true, value: snapshot() };
    if (method === 'quota') return new Promise(resolve => { quotaResolve = resolve; });
    throw new Error('Unexpected account action');
  } };
  const ui = render(React.createElement(module.exports.CodexRelayLogin, { enabled: true, accountRpc: rpc, t: (key, args) => args ? key + ':' + Object.values(args).join(',') : key }));
  try {
    await waitFor(() => assert.match(ui.container.textContent, /old@example.com/));
    assert.equal(calls.filter(([method]) => method === 'quota').length, 0);
    assert.equal(ui.container.querySelector('progress'), null);
    fireEvent.click(ui.getByText('authRefresh'));
    await waitFor(() => assert.equal(typeof quotaResolve, 'function'));
    assert.match(ui.container.textContent, /old@example.com/, 'summary waits for quota transaction');
    await act(async () => quotaResolve({ ok: true, value: { snapshot: snapshot(), quota: { fiveHour: { usedPercent: 23, remainingPercent: 77, resetsAt: 1700000000 } } } }));
    await waitFor(() => assert.match(ui.container.textContent, /new@example.com/));
    assert.equal(ui.container.querySelector('progress').value, 77);
    assert.match(ui.container.textContent, /relayRemaining:77/);
    assert.equal(calls.filter(([method]) => method === 'quota').length, 1);
    fireEvent.click(ui.getByText('authRefresh'));
    assert.equal(ui.container.querySelector('progress'), null, 'old cached bar disappears synchronously at refresh');
    await waitFor(() => assert.equal(calls.filter(([method]) => method === 'quota').length, 2));
    ui.unmount();
    await act(async () => quotaResolve({ ok: true, value: { snapshot: snapshot(), quota: { available: false } } }));
    assert.equal(ui.container.querySelector('progress'), null, 'late response cannot revive disposed state');
  } finally { cleanup(); dom.window.close(); }
});
