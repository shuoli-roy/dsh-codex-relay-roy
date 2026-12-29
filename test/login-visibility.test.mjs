import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import * as esbuild from 'esbuild-wasm';
import { JSDOM } from 'jsdom';

const require = createRequire(import.meta.url);
const React = require('react');
// Compile only this component in memory; do not write or rebuild shared artifacts.
const built = await esbuild.build({
  absWorkingDir: path.resolve(import.meta.dirname, '..'),
  entryPoints: ['src/client/CodexRelayLogin.tsx'],
  bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic', write: false,
  external: ['react', 'react/jsx-runtime', '@deepseek-ai/*'],
});
const componentModule = { exports: {} };
vm.runInThisContext('(function(require,module,exports){' + built.outputFiles[0].text + '\n})')(
  require, componentModule, componentModule.exports,
);
const { CodexRelayLogin } = componentModule.exports;

const signedOut = () => ({
  available: true, signedIn: false, account: null, allowedMethods: ['browser', 'deviceCode'],
  pending: null, state: 'idle', canRefresh: false, canLogout: false,
});
const signedIn = () => ({
  ...signedOut(), signedIn: true, state: 'signedIn',
  account: { type: 'chatgpt', email: 'mock@example.com' },
});
const pending = () => ({
  ...signedOut(), state: 'pending', pending: {
    flowId: '11111111-1111-4111-8111-111111111111', method: 'deviceCode',
    verificationUrl: 'https://example.com/device', userCode: 'MOCK-CODE',
  },
});

async function fixture(context, transport, initiallyHidden = false, options = {}) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', {
    url: 'http://localhost', pretendToBeVisual: true,
  });
  const globals = new Map();
  for (const key of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'MutationObserver', 'navigator', 'fetch', 'IS_REACT_ACT_ENVIRONMENT']) {
    globals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
  }
  for (const key of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'MutationObserver']) globalThis[key] = dom.window[key];
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.fetch = () => { throw new Error('Real network is forbidden in login visibility tests'); };
  let hidden = initiallyHidden;
  Object.defineProperty(dom.window.document, 'hidden', { configurable: true, get: () => hidden });
  Object.defineProperty(dom.window.document, 'visibilityState', { configurable: true, get: () => hidden ? 'hidden' : 'visible' });
  const { render, act, fireEvent, cleanup } = await import('@testing-library/react');
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const calls = [], pendingChanges = [];
  const enqueue = (method, payload, signal) => new Promise((resolve, reject) => {
    calls.push({
      method, payload, signal, reject,
      fail: code => resolve({ ok: false, error: { code, message: 'private data', details: { path: 'private/path' } } }),
      respond: value => resolve(transport === 'rpc'
        ? { ok: true, value }
        : { ok: true, json: async () => value }),
    });
  });
  const rpc = transport === 'rpc' ? { call: (channel, method, payload, signal) => {
    assert.equal(channel, '/relay-codex-account');
    assert.ok(['status', 'start', 'cancel', 'refresh', 'logout', 'apiKey', 'disconnectApiKey', 'revealApiKey'].includes(method));
    return enqueue(method, payload, signal);
  } } : undefined;
  const fetcher = (url, options) => {
    assert.equal(transport, 'fetch', 'official RPC must not fall back to HTTP');
    assert.equal(options.credentials, 'same-origin');
    assert.equal(options.cache, 'no-store');
    const methods = {
      '/api/relay/codex/account': 'status', '/api/relay/codex/account/login': 'start',
      '/api/relay/codex/account/login/cancel': 'cancel', '/api/relay/codex/account/refresh': 'refresh',
      '/api/relay/codex/account/logout': 'logout',
    };
    assert.ok(Object.hasOwn(methods, url), 'only mocked account endpoints are allowed');
    assert.equal(options.method, methods[url] === 'status' ? 'GET' : 'POST');
    return enqueue(methods[url], options.body ? JSON.parse(options.body) : {}, options.signal);
  };
  const props = {
    enabled: true, keyPanel: true, accountRpc: rpc, fetchImpl: fetcher, t: key => key,
    onLoginPendingChange: value => pendingChanges.push(value), ...options,
  };
  const ui = render(React.createElement(CodexRelayLogin, props));
  const settle = async (run = () => {}) => act(async () => {
    run();
    await new Promise(resolve => setImmediate(resolve));
  });
  const visibility = value => act(() => {
    hidden = value;
    dom.window.document.dispatchEvent(new dom.window.Event('visibilitychange'));
  });
  return {
    ui, calls, pendingChanges, fireEvent, visibility, settle,
    reply: (index, value) => settle(() => calls[index].respond(value)),
    tick: milliseconds => settle(() => context.mock.timers.tick(milliseconds)),
    enable: enabled => act(() => ui.rerender(React.createElement(CodexRelayLogin, { ...props, enabled }))),
    finish: () => {
      cleanup();
      context.mock.timers.reset();
      dom.window.close();
      for (const [key, descriptor] of globals) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else delete globalThis[key];
      }
    },
  };
}

test('isolated owner key uses password-only RPC, clears input, confirms disconnect', async context => {
  const f = await fixture(context, 'rpc');
  try {
    const ready = { ...signedOut(), allowedMethods: [], accountFence: 'first', canLoginApiKey: true };
    await f.reply(0, ready);
    const click = key => f.fireEvent.click(f.ui.getByText(key));
    const field = () => f.ui.container.querySelector('input[type=password]');
    assert.equal(field(), null);
    click('authApiOpen');
    const old = field();
    assert.equal(old.autocomplete, 'off');
    old.value = 'invalid'; click('authApiConnect');
    assert.equal(old.value, ''); assert.equal(f.calls.length, 1);
    old.value = 'not-a-key'; f.visibility(true); assert.equal(old.value, ''); f.visibility(false);
    click('authApiOpen');
    const input = field(); const secret = ['sk', crypto.randomUUID()].join('-');
    input.value = secret; click('authApiConnect');
    assert.ok(input.value === '' && !f.ui.container.innerHTML.includes(secret));
    assert.equal(f.calls[1].method, 'apiKey'); assert.ok(f.calls[1].payload.apiKey === secret);
    await f.reply(1, null); await f.reply(2, { ...signedOut(), account: { type: 'apiKey' }, accountFence: 'next', canDisconnectApiKey: true });
    click('authApiDisconnect'); assert.equal(f.calls.length, 3); click('authApiConfirm');
    assert.equal(f.calls[3].method, 'disconnectApiKey'); assert.deepEqual(f.calls[3].payload, { accountFence: 'next', confirm: true });
  } finally { f.finish(); }
});

test('read-only reveal clears on hide, focus loss, visibility, timeout, teardown, and ignores a late RPC', async context => {
  const f = await fixture(context, 'rpc');
  try {
    const key = ['sk', crypto.randomUUID()].join('-');
    await f.reply(0, { ...signedOut(), account: { type: 'apiKey' }, accountFence: 'active',
      allowedMethods: [], accountBusy: true, canDisconnectApiKey: true, canRevealApiKey: true });
    assert.equal(f.ui.queryByText('authApiDisconnect'), null);
    const show = () => f.fireEvent.click(f.ui.getByText('authApiReveal'));
    const field = f.ui.container.querySelector('textarea');
    assert.ok(field.readOnly && field.hidden); assert.equal(f.calls.length, 1);
    const reveal = async () => {
      show(); const call = f.calls.at(-1);
      assert.equal(call.method, 'revealApiKey'); assert.deepEqual(call.payload, { accountFence: 'active', confirm: true });
      await f.reply(f.calls.length - 1, { apiKey: key });
      assert.ok(!field.hidden && field.value === key && !f.ui.container.innerHTML.includes(key));
    };
    await reveal(); f.fireEvent.click(f.ui.getByText('authApiHide')); assert.ok(!field.value);
    await reveal(); f.fireEvent.blur(window); assert.ok(!field.value);
    await reveal(); f.visibility(true); f.visibility(false); assert.ok(!field.value);
    await reveal(); await f.tick(29999); assert.ok(field.value); await f.tick(1); assert.ok(!field.value);
    show(); f.fireEvent.blur(window); assert.ok(f.calls.at(-1).signal.aborted);
    await f.reply(f.calls.length - 1, { apiKey: key }); assert.ok(!field.value);
    await reveal(); f.ui.unmount(); assert.ok(!field.value);
  } finally { f.finish(); }
});

test('manual status is local only and reports completion, unavailable, error and timeout with a timestamp', async context => {
  const f = await fixture(context, 'rpc');
  try {
    const ready = { ...signedOut(), account: {type:'apiKey'}, allowedMethods:[], accountFence:'mock' };
    await f.reply(0, ready);
    const retry = () => f.fireEvent.click(f.ui.getByRole('button', {name:'authRetry'}));
    const marker = () => f.ui.container.querySelector('[data-local-read]');
    assert.equal(marker(),null); retry(); assert.ok(f.ui.getByText('authLoading'));
    assert.ok(f.ui.getByRole('button', {name:'authRetry'}).disabled);
    await f.reply(1,ready); assert.equal(marker().dataset.localRead,'success');
    assert.match(marker().textContent,/authReadSuccess/); assert.ok(Date.parse(marker().querySelector('time').dateTime));
    retry(); await f.reply(2,{...ready,available:false}); assert.equal(marker().dataset.localRead,'failed');
    assert.match(marker().textContent,/authReadFailed/);
    retry(); await f.settle(()=>f.calls[3].reject(new Error('sensitive data')));
    assert.equal(marker().dataset.localRead,'failed'); assert.doesNotMatch(f.ui.container.textContent,/sensitive data/);
    retry(); await f.tick(20000); assert.equal(marker().dataset.localRead,'failed');
    assert.match(marker().textContent,/authReadTimeout/);
    assert.equal(f.calls[4].signal.aborted,true); await f.reply(4,ready); assert.equal(marker().dataset.localRead,'failed');
    retry(); await f.reply(5,ready); assert.equal(marker().dataset.localRead,'success');
    assert.ok(f.calls.every(c=>c.method==='status' && !Object.keys(c.payload).length));
  } finally { f.finish(); }
});

test('first status read times out safely and ignores a late success', async context => {
  const f = await fixture(context, 'rpc');
  try {
    await f.tick(20_000);
    assert.ok(f.calls[0].signal.aborted);
    assert.match(f.ui.getByRole('alert').textContent, /authReadTimeout/);
    await f.reply(0, signedIn());
    assert.equal(f.ui.queryByText('authAccountActive'), null);
    f.fireEvent.click(f.ui.getByRole('button', { name: 'authRetry' }));
    await f.reply(1, signedOut());
    assert.equal(f.ui.queryByRole('alert'), null);
  } finally { f.finish(); }
});

test('one shared authorization failure leaves a working retry without a second alert', async context => {
  let retries = 0;
  const f = await fixture(context, 'rpc', false, { visibleFailure: 'authOwnerRequired', onStatusRetry: () => retries++ });
  try {
    await f.settle(() => f.calls[0].fail('CODEX_AUTH_FORBIDDEN'));
    assert.equal(f.ui.queryByRole('alert'), null);
    f.fireEvent.click(f.ui.getByRole('button', { name: 'authRetry' }));
    assert.equal(retries, 1);
    await f.reply(1, signedOut());
    assert.match(f.ui.container.textContent, /authReadSuccess/);
  } finally { f.finish(); }
});

test('RPC diagnostics distinguish admission, native read failure and invalid responses without leaking text', async context => {
  const f = await fixture(context, 'rpc');
  const rejectTransport = status => f.settle(() => f.calls.at(-1).reject(
    new Error(`transport failure for /relay-codex-account/status: HTTP ${status}`)));
  const retry = () => f.fireEvent.click(f.ui.getByRole('button', { name: 'authRetry' }));
  const alert = () => f.ui.getByRole('alert').textContent;
  try {
    await rejectTransport(403);
    assert.match(alert(), /authOwnerRequired/);
    assert.doesNotMatch(f.ui.container.textContent, /authUnavailable|authReadFailed|transport failure/);
    retry(); await rejectTransport(401); assert.match(alert(), /authSessionExpired/);
    retry(); await rejectTransport(503); assert.match(alert(), /authServiceError/);
    retry(); await f.settle(() => f.calls.at(-1).fail('CODEX_AUTH_UNAVAILABLE'));
    assert.match(alert(), /authNativeError/);
    assert.doesNotMatch(f.ui.container.textContent, /private|CODEX_AUTH/);
    retry(); await f.reply(4, { path: 'private' }); assert.match(alert(), /authStatusInvalid/);
    retry(); await f.reply(5, signedOut());
    assert.equal(f.ui.queryByRole('alert'), null);
    assert.ok(f.calls.every(c => c.method === 'status'));
  } finally { f.finish(); }
});

for (const transport of ['rpc', 'fetch']) {
  test(`${transport}: hidden mount makes no calls, first visibility reads once with observable loading`, async context => {
    const f = await fixture(context, transport, true);
    try {
      assert.equal(f.calls.length, 0);
      assert.equal(f.ui.getByRole('status').textContent, 'authLoading', 'no-snapshot view must not be blank while waiting for visibility');
      await f.tick(10_000);
      assert.equal(f.calls.length, 0, 'hidden initial state never polls');
      f.visibility(false);
      assert.deepEqual(f.calls.map(call => call.method), ['status']);
      assert.equal(f.ui.getByRole('status').textContent, 'authLoading');
      f.visibility(false);
      f.visibility(true);
      f.visibility(false);
      assert.equal(f.calls.length, 1, 'visibility events share the in-flight first read');
      await f.reply(0, signedOut());
      assert.equal(f.ui.getByRole('status').textContent, 'authSignedOut');
      assert.ok(f.ui.getByRole('button', { name: 'authDeviceCode' }));
    } finally { f.finish(); }
  });

  test(`${transport}: visible initial read exposes loading; settled nonpending state does not poll`, async context => {
    const f = await fixture(context, transport);
    try {
      assert.deepEqual(f.calls.map(call => call.method), ['status']);
      assert.equal(f.ui.getByRole('status').textContent, 'authLoading');
      await f.reply(0, signedOut());
      for (let index = 0; index < 3; index++) {
        f.visibility(true);
        f.visibility(false);
        await f.tick(10_000);
      }
      assert.equal(f.calls.length, 1, 'ordinary signed-out state is not visibility polling');
    } finally { f.finish(); }
  });

  test(`${transport}: failed first read shows one safe error and retry without a misleading WSL warning`, async context => {
    const f = await fixture(context, transport);
    try {
      await f.settle(() => f.calls[0].reject(new Error('untrusted native credentials')));
      assert.equal(f.ui.queryByRole('status'), null);
      assert.match(f.ui.getByRole('alert').textContent, transport === 'rpc' ? /authServiceError/ : /authReadError/);
      assert.doesNotMatch(f.ui.container.textContent, /untrusted native credentials/);
      f.fireEvent.click(f.ui.getByRole('button', { name: 'authRetry' }));
      assert.equal(f.calls.length, 2);
      assert.equal(f.ui.getByRole('status').textContent, 'authLoading');
      f.visibility(false);
      assert.equal(f.calls.length, 2, 'retry and visibility cannot duplicate reads');
      await f.reply(1, signedOut());
      assert.equal(f.ui.queryByRole('alert'), null);
      assert.equal(f.ui.getByRole('status').textContent, 'authSignedOut');
    } finally { f.finish(); }
  });

  test(`${transport}: unmount aborts the Web read and ignores a late response without canceling Host login`, async context => {
    const f = await fixture(context, transport);
    try {
      const signal = f.calls[0].signal;
      f.ui.unmount();
      assert.equal(signal.aborted, true);
      const callbacksAfterUnmount = [...f.pendingChanges];
      await f.reply(0, pending()); // Sender deliberately ignores abort.
      f.visibility(false);
      await f.tick(10_000);
      assert.equal(f.ui.container.textContent, '');
      assert.deepEqual(f.pendingChanges, callbacksAfterUnmount, 'disposed response cannot publish pending state');
      assert.deepEqual(f.calls.map(call => call.method), ['status'], 'unmount never sends a native cancel action');
      assert.equal(f.pendingChanges.at(-1), false);
    } finally { f.finish(); }
  });

  test(`${transport}: a disposed scope cannot overwrite the newer scope when its response arrives last`, async context => {
    const f = await fixture(context, transport);
    try {
      f.enable(false);
      assert.equal(f.calls[0].signal.aborted, true);
      f.enable(true);
      assert.equal(f.calls.length, 2);
      await f.reply(1, signedIn());
      assert.match(f.ui.container.textContent, /mock@example\.com/);
      await f.reply(0, pending());
      assert.match(f.ui.container.textContent, /mock@example\.com/);
      assert.doesNotMatch(f.ui.container.textContent, /MOCK-CODE/);
      assert.equal(f.pendingChanges.at(-1), false);
      await f.tick(10_000);
      assert.equal(f.calls.length, 2);
    } finally { f.finish(); }
  });

  test(`${transport}: pending polling pauses in background and resumes once on visibility, then stops when complete`, async context => {
    const f = await fixture(context, transport);
    try {
      await f.reply(0, pending());
      assert.match(f.ui.getByRole('status').textContent, /authPendingDevice/);
      assert.equal(f.pendingChanges.at(-1), true);
      await f.tick(2_500);
      assert.equal(f.calls.length, 2);
      await f.reply(1, pending());
      f.visibility(true);
      await f.tick(10_000);
      assert.equal(f.calls.length, 2, 'backgrounding clears the pending timer');
      f.visibility(false);
      f.visibility(false);
      assert.equal(f.calls.length, 3, 'foreground pending refresh is single-flight');
      await f.reply(2, signedIn());
      assert.match(f.ui.container.textContent, /mock@example\.com/);
      assert.equal(f.pendingChanges.at(-1), false);
      await f.tick(10_000);
      f.visibility(true);
      f.visibility(false);
      assert.equal(f.calls.length, 3, 'completed login no longer polls');
    } finally { f.finish(); }
  });

  test(`${transport}: visibility does not race an in-flight login action or its authoritative status read`, async context => {
    const f = await fixture(context, transport);
    try {
      await f.reply(0, signedOut());
      f.fireEvent.click(f.ui.getByRole('button', { name: 'authDeviceCode' }));
      assert.deepEqual(f.calls.map(call => call.method), ['status', 'start']);
      assert.deepEqual(f.calls[1].payload, { method: 'deviceCode' });
      f.visibility(true);
      f.visibility(false);
      assert.equal(f.calls.length, 2);
      await f.reply(1, undefined);
      assert.deepEqual(f.calls.map(call => call.method), ['status', 'start', 'status']);
      f.visibility(true);
      f.visibility(false);
      assert.equal(f.calls.length, 3);
      await f.reply(2, pending());
      assert.match(f.ui.container.textContent, /MOCK-CODE/);
      f.ui.unmount();
      await f.tick(10_000);
      assert.deepEqual(f.calls.map(call => call.method), ['status', 'start', 'status'], 'closing settings preserves Host login and clears polling');
    } finally { f.finish(); }
  });
}
