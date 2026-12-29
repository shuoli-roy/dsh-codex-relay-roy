import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import * as esbuild from 'esbuild-wasm';
import { JSDOM } from 'jsdom';
import './native-peer-mocks.mjs';
import { CodexRelayAuth } from '../codex-relay-auth.mjs';

// API-key profiles have no ChatGPT rate-limit windows. These tests keep the
// API-key path quota-free while preserving the existing ChatGPT quota behavior.
const { CodexRelayControl } = await import('../codex-relay-control.mjs');

const root = path.resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
const React = require('react');

function controlFixture({ apiKey = false } = {}) {
  const calls = [];
  const agent = { session: { events: [], seq: 0 } };
  const runtime = {
    isNativeRuntime: () => true,
    isApiKeyProfile: () => apiKey,
    status: () => ({ state: 'connected', changedAt: 10 }),
    listModels: () => [{ id: 'model-a', serviceTiers: [{ id: 'priority' }] }],
    getSession: () => null,
    request: async (method, params) => {
      calls.push([method, params]);
      if (method === 'config/read') return { config: { service_tier: 'default' } };
      if (method === 'account/rateLimits/read') {
        return { rateLimits: { limitId: 'codex', primary: {
          windowDurationMins: 300, usedPercent: 21, resetsAt: 1700000000,
        } } };
      }
      throw new Error('Unexpected RPC: ' + method);
    },
  };
  const adapter = {
    servesAgent: () => true,
    configuration: () => ({ model: 'model-a' }),
    bindingForSession: () => null,
    pendingThreads: new Set(),
    activeRootTurns: new Map(),
  };
  const control = new CodexRelayControl({ runtime, adapter, getAgent: () => agent });
  return { control, calls };
}

function authFixture({ apiKeyProfile = true, account = { type: 'apiKey' } } = {}) {
  const calls = [];
  const runtime = {
    isNativeRuntime: () => true,
    isApiKeyProfile: () => apiKeyProfile,
    status: () => ({ state: 'connected', changedAt: 1 }),
    subscribeNotification: () => () => {},
    request: async method => {
      calls.push(method);
      if (method === 'account/read') return { account };
      if (method === 'configRequirements/read') return { requirements: null };
      if (method === 'account/rateLimits/read') {
        return { rateLimits: { primary: { windowDurationMins: 300, usedPercent: 50 } } };
      }
      throw new Error('Unexpected RPC: ' + method);
    },
  };
  return { auth: new CodexRelayAuth({ runtime }), calls };
}

test('API-key profile snapshots skip rate-limit RPC and report unavailable quota', async () => {
  const f = controlFixture({ apiKey: true });
  const view = await f.control.snapshot('session-a', 'model-a');
  assert.deepEqual(view.quota, { available: false });
  assert.deepEqual(view.fast, { available: true, enabled: false });
  assert.equal(f.calls.some(([method]) => method === 'account/rateLimits/read'), false,
    'API mode must not call account/rateLimits/read');
  assert.equal(f.calls.filter(([method]) => method === 'config/read').length, 1,
    'the fast-tier config read stays available in API mode');
});

test('ChatGPT profile snapshots still read and return weekly/5-hour quota', async () => {
  const f = controlFixture({ apiKey: false });
  const view = await f.control.snapshot('session-a', 'model-a');
  assert.deepEqual(view.quota, { fiveHour: { usedPercent: 21, remainingPercent: 79, resetsAt: 1700000000 } });
  assert.equal(f.calls.filter(([method]) => method === 'account/rateLimits/read').length, 1);
});

test('API-key account quota returns unavailable without a rate-limit RPC', async () => {
  const f = authFixture({ apiKeyProfile: true, account: { type: 'apiKey' } });
  try {
    const snapshot = await f.auth.read();
    assert.equal(snapshot.signedIn, false);
    const result = await f.auth.quota({ accountFence: snapshot.accountFence });
    assert.deepEqual(result.quota, { available: false });
    assert.equal(f.calls.filter(method => method === 'account/rateLimits/read').length, 0);
  } finally { await f.auth.dispose(); }
});

test('dedicated API profile quota stays unavailable even if a stale account read reports ChatGPT', async () => {
  const f = authFixture({ apiKeyProfile: true, account: { type: 'chatgpt', email: 'stale@example.com' } });
  try {
    const snapshot = await f.auth.read();
    assert.equal(snapshot.signedIn, true);
    assert.equal(snapshot.canRefresh, false, 'API profile never offers ChatGPT quota/token refresh');
    const readsBeforeRefresh = f.calls.filter(method => method === 'account/read').length;
    await assert.rejects(f.auth.refresh({ refreshToken: true }), error => error.code === 'CODEX_AUTH_REFRESH_DENIED'
      && !String(error.message).includes('stale@example.com'));
    assert.equal(f.calls.filter(method => method === 'account/read').length, readsBeforeRefresh,
      'refresh is rejected before any account RPC');
    const result = await f.auth.quota({ accountFence: snapshot.accountFence });
    assert.deepEqual(result.quota, { available: false });
    assert.equal(f.calls.filter(method => method === 'account/rateLimits/read').length, 0);
  } finally { await f.auth.dispose(); }
});

// Compile only the components under test in memory; no shared artifacts are written.
const built = await esbuild.build({
  absWorkingDir: root,
  stdin: {
    contents: `export { CodexRelayLogin } from './src/client/CodexRelayLogin.tsx';
      export { CodexRelayControls } from './src/client/CodexRelayControls.tsx';
      export { zh, en } from './src/client/locales.ts';`,
    resolveDir: root, loader: 'ts',
  },
  bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic', write: false,
  external: ['react', 'react-dom', 'react/jsx-runtime', '@deepseek-ai/*'],
  plugins: [{ name: 'css-test', setup(build) {
    build.onLoad({ filter: /\.module\.css$/ }, args => ({
      loader: 'js', contents: 'export default ' + fs.readFileSync(args.path + '.classes.json', 'utf8'),
    }));
  } }],
});
const loaded = { exports: {} };
const primitives = { Tooltip: ({ children }) => children };
vm.runInThisContext('(function(require,module,exports){' + built.outputFiles[0].text + '\n})')(
  id => id === '@deepseek-ai/dsh-client-ui-primitives' ? primitives : require(id), loaded, loaded.exports,
);
const { CodexRelayLogin, CodexRelayControls, zh, en } = loaded.exports;
const { render, fireEvent, waitFor, cleanup } = await import('@testing-library/react');

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost', pretendToBeVisual: true });
const previousGlobals = new Map();
for (const key of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'MutationObserver', 'navigator', 'fetch', 'IS_REACT_ACT_ENVIRONMENT']) {
  previousGlobals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
}
for (const key of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'MutationObserver']) globalThis[key] = dom.window[key];
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

after(() => {
  cleanup();
  dom.window.close();
  for (const [key, descriptor] of previousGlobals) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  }
});

const localize = (locale, key, args = {}) => String(locale[key]).replace(/\{(\w+)\}/g, (_, name) => String(args[name]));

test('zh/en API-key notes state pay-as-you-go billing and that no API quota is shown', () => {
  for (const phrase of ['按量计费', '与 ChatGPT 订阅分开', '不显示账号周额度或 API 剩余额度']) {
    assert.ok(zh.authApiKeyActive.includes(phrase), `zh.authApiKeyActive must include ${phrase}`);
  }
  for (const phrase of ['pay-as-you-go', 'billed separately from ChatGPT', 'weekly account quota and API remaining balance are not shown']) {
    assert.ok(en.authApiKeyActive.includes(phrase), `en.authApiKeyActive must include ${phrase}`);
  }
  assert.match(zh.authApiReady, /不显示账号周额度或 API 剩余额度/);
  assert.match(en.authApiReady, /weekly account quota and API remaining balance are not shown/);
  assert.match(zh.authApiBilling, /本模式不显示 API 额度或余额/);
  assert.match(en.authApiBilling, /no API quota or balance is shown in this mode/);
  // ChatGPT OAuth quota copy and keys stay intact.
  assert.equal(zh.relayWeekly, '7 天');
  assert.equal(zh.relayFiveHour, '5 小时');
  assert.equal(zh.relayRemaining, '剩余 {percent}%');
  assert.equal(en.relayWeekly, '7d');
  assert.equal(en.relayFiveHour, '5h');
  assert.equal(en.relayRemaining, '{percent}% remaining');
});

test('API-key Account panel states billing/no quota and never renders a quota bar or quota error', async () => {
  const calls = [];
  const snapshot = {
    available: true, signedIn: false, account: { type: 'apiKey' }, allowedMethods: [],
    pending: null, state: 'idle', canRefresh: false, canLogout: false,
    nativeSessions: { supported: false, sessions: [] }, accountFence: 'api-fence',
    rateLimitsRevision: 0, canLoginApiKey: false, canDisconnectApiKey: true, accountBusy: false,
  };
  const rpc = { call: async (_channel, method, payload) => {
    calls.push({ method, payload });
    if (method === 'status') return { ok: true, value: snapshot };
    throw new Error('Unexpected account action: ' + method);
  } };
  const t = (key, args) => localize(en, key, args);
  const ui = render(React.createElement(CodexRelayLogin, { enabled: true, keyPanel: true, accountRpc: rpc, t }));
  try {
    await waitFor(() => assert.ok(ui.container.textContent.includes(en.authApiKeyActive)));
    assert.equal(ui.container.querySelector('progress'), null, 'no quota progress bar');
    assert.equal(ui.container.querySelector('.roy-relay-quota'), null, 'no account quota section');
    assert.equal(ui.queryByText(en.relayFastReadError), null, 'no quota error');
    assert.equal(ui.queryByText(en.authRefresh), null, 'no quota refresh action');
    assert.equal(ui.queryByRole('alert'), null);
    fireEvent.click(ui.getByRole('button', { name: en.authRetry }));
    await waitFor(() => assert.equal(calls.filter(call => call.method === 'status').length, 2));
    assert.equal(calls.filter(call => call.method === 'quota').length, 0, 'status refresh never requests quota');
  } finally { cleanup(); }
});

test('API-key composer controls show the fast toggle without a quota bar or quota error', async () => {
  let reads = 0;
  globalThis.fetch = async (url, options) => {
    reads++;
    assert.match(String(url), /^\/api\/relay\/codex\/telemetry\?/);
    assert.equal(options.method, 'GET');
    return { ok: true, json: async () => ({
      model: 'gpt-6.1-sol',
      fast: { available: true, enabled: false },
      quota: { available: false },
      context: { kind: 'unavailable' },
    }) };
  };
  const directoryState = { current: { provider: 'relay-codex', model: 'gpt-6.1-sol' } };
  const directory = {
    getSnapshot: () => directoryState,
    subscribe: () => () => {},
  };
  const ui = render(React.createElement(CodexRelayControls, {
    directory, sessionId: 'S', t: key => key,
    useSessions: select => select({ byId: { S: { agentPreset: 'relay-codex' } } }),
    useProjection: () => null,
  }));
  try {
    await waitFor(() => assert.ok(ui.container.querySelector('[data-relay-codex-fast-mode="off"]')));
    assert.equal(reads, 1);
    assert.equal(ui.container.querySelector('[data-relay-codex-quota]'), null, 'no quota bar');
    assert.equal(ui.container.querySelector('progress'), null);
    assert.equal(ui.container.querySelector('[role="alert"]'), null, 'no quota error');
    assert.doesNotMatch(ui.container.textContent, /relayRemaining|relayFastReadError/);
  } finally { cleanup(); }
});
