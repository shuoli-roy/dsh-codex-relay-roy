import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import * as esbuild from 'esbuild-wasm';
import { JSDOM } from 'jsdom';
const require = createRequire(import.meta.url);
const React = require('react');

// Real plugin components, in-memory only: no lib/build artifacts or live IO.
async function loadSource() {
  const built = await esbuild.build({
    absWorkingDir: path.resolve(import.meta.dirname, '..'),
    stdin: { contents: `export * from './src/client/process-presentation.tsx'; export * from './src/client/CodexProcessView.tsx'; export * from './src/client/codex-process.ts'; export * from './src/client/process-presence.ts'; export { GroupedCodexToolActivityView } from './src/client/CodexActivityView.tsx';`, resolveDir: path.resolve(import.meta.dirname, '..'), loader: 'tsx' },
    bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic', write: false,
    external: ['react', 'react/jsx-runtime', '@deepseek-ai/*'],
    plugins: [{ name: 'css-mock', setup(build) { build.onLoad({ filter: /\.module\.css$/ }, () => ({ loader: 'js', contents: 'export default {}' })); } }],
  });
  const primitives = {
    DisclosureRow: ({ title, open, expandable, onToggle, children }) => React.createElement('section', null,
      React.createElement('button', { type: 'button', 'aria-expanded': open, onClick: expandable ? onToggle : undefined }, title), open ? children : null),
    StateDot: () => null,
  };
  const module = { exports: {} };
  vm.runInThisContext('(function(require,module,exports){' + built.outputFiles[0].text + '\n})')(
    name => name === '@deepseek-ai/dsh-client-ui-primitives' ? primitives : require(name), module, module.exports);
  return module.exports;
}
function policyStore() {
  let value = Object.freeze({ mode: 'standard', stepGrouping: 'none', foldCompletedTurns: false, liveProcessDetail: true, settledReasoningPreview: false });
  const listeners = new Set();
  return { getSnapshot: () => value, subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); }, set: next => { value = Object.freeze({ ...value, ...next }); for (const fn of listeners) fn(); }, get count() { return listeners.size; } };
}
function nativeHarness(store) {
  // Deliberately a mocked native leaf/Hook contract, NOT the actual DSH UI.
  function Assistant({ blocks, presentation }) {
    const policy = React.useSyncExternalStore(presentation.subscribe, presentation.getSnapshot, presentation.getSnapshot);
    const [open, setOpen] = React.useState(true);
    return React.createElement('article', null,
      React.createElement('button', { 'aria-expanded': open, onClick: () => setOpen(v => !v) }, 'Native process'),
      React.createElement('div', { hidden: !open || policy.stepGrouping === 'collapsed', 'data-native-commentary': true }, blocks.filter(b => b.phase !== 'final_answer').map(b => React.createElement('p', { key: b.text }, b.text))),
      blocks.filter(b => b.phase === 'final_answer').map(b => React.createElement('p', { key: b.text }, b.text)));
  }
  function Context() { return React.createElement('p', null, 'Native context'); }
  const face = () => ({ hooks: { presentation: store } });
  const official = [
    { options: { name: 'conversation.chat.node', key: 'assistant-step', priority: 0 }, locale: 'chat', component: Assistant, inject: face },
    { options: { name: 'conversation.chat.node', key: 'context', priority: 0 }, locale: 'chat', component: Context },
  ];
  const registrations = [], definitions = [];
  const ctx = { uiConversation: { events: { register: d => { definitions.push(d); } } }, slots: {
    entries: () => official, subscribe: () => () => {}, inject: (_slot, cb) => cb(),
    register: (options, component) => { registrations.push({ options, component }); return () => {}; },
  } };
  return { ctx, official, registrations, definitions, face, Assistant, Context };
}

test('completed multi-block messages remain native-owned and fold controls reopen (mock native Hook)', async () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost', pretendToBeVisual: true });
  for (const key of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'MutationObserver']) globalThis[key] = dom.window[key];
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const { render, fireEvent, act, cleanup } = await import('@testing-library/react');
  const source = await loadSource();
  const store = policyStore();
  const native = nativeHarness(store);
  const savedPolicy = store.getSnapshot();
  const blocks = Object.freeze([
    Object.freeze({ type: 'text', text: 'Commentary one', phase: 'commentary' }),
    Object.freeze({ type: 'text', text: 'Commentary two', phase: 'commentary' }),
    Object.freeze({ type: 'text', text: 'Final answer retained', phase: 'final_answer' }),
  ]);
  const persisted = Object.freeze({ type: 'assistant/message', seq: 1, time: 100, data: Object.freeze({ turn: 7, step: 0, message: Object.freeze({ source: Object.freeze({ provider: 'relay-codex', replayState: { response: { codexPresentation: { version: 1, blocks: blocks.map((b, index) => ({ index, itemId: String(index), phase: b.phase })) } } } }), content: blocks }) }) });
  const before = JSON.stringify(persisted);
  const state = source.replayCodexProcess([persisted, { type: 'turn/end', seq: 2, time: 200, data: { turn: 7, reason: { kind: 'completed' } } }]);
  assert.equal(state.status, 'completed');
  assert.equal(state.takeoverSafe, true, 'proven projection still cannot own native rendering');
  source.installProcessPresentation(native.ctx, { subscribe: () => () => {}, getSnapshot: () => false });
  assert.deepEqual(native.registrations, [], 'no assistant-step, context, or process slot shadows');
  assert.deepEqual(native.definitions, [], 'no process projection installed');
  assert.equal(native.official[0].inject, native.face, 'native hook injection identity unchanged');
  assert.equal(store.getSnapshot(), savedPolicy, 'global presentation policy untouched');
  const release = source.mountProcess('installedRoy4', 7);
  assert.equal(source.canTakeOverCodexProcess(state), false);
  assert.equal(source.useProcessPresence('installedRoy4', 7), false);
  function Scene({ status }) {
    return React.createElement(React.Fragment, null,
      React.createElement(native.Assistant, { blocks, presentation: store, status }),
      React.createElement(native.Context),
      React.createElement(source.CodexProcessView, { node: { data: state } }));
  }
  const ui = render(React.createElement(Scene, { status: 'running' }));
  try {
    ui.rerender(React.createElement(Scene, { status: 'completed' }));
    for (const b of blocks) assert.ok(ui.getByText(b.text));
    const commentary = ui.container.querySelector('[data-native-commentary]');
    assert.equal(commentary.hidden, false);
    for (let i = 0; i < 3; i++) {
      fireEvent.click(ui.getByText('Native process')); assert.equal(commentary.hidden, true);
      assert.ok(ui.getByText('Final answer retained'));
      fireEvent.click(ui.getByText('Native process')); assert.equal(commentary.hidden, false);
    }
    await act(async () => store.set({ stepGrouping: 'collapsed' }));
    assert.equal(commentary.hidden, true);
    await act(async () => store.set({ stepGrouping: 'none' }));
    assert.equal(commentary.hidden, false);
    assert.equal(ui.container.querySelector('[data-codex-native-assistant],[data-codex-internal-context],[data-codex-process-turn]'), null);
    assert.equal(ui.getAllByText('Final answer retained').length, 1, 'no duplicated body');
    assert.equal(JSON.stringify(persisted), before, 'persisted message content untouched');
  } finally { release(); cleanup(); assert.equal(store.count, 0); dom.window.close(); }
});

test('installer fails open without consulting unknown SDK or policy interfaces', async () => {
  const source = await loadSource();
  const forbidden = new Proxy({}, { get() { throw new Error('Unknown SDK interface must not be consulted'); } });
  assert.doesNotThrow(() => source.installProcessPresentation(forbidden, forbidden));
  assert.equal(source.canTakeOverCodexProcess(undefined), false);
  assert.equal(source.canTakeOverCodexProcess({ owned: true, takeoverSafe: true, firstVisibleSeq: 1 }), false);
});

test('real native activity toolview stays visible/expandable even with old process ownership', async () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost', pretendToBeVisual: true });
  for (const key of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'MutationObserver']) globalThis[key] = dom.window[key];
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
  const { render, fireEvent, cleanup } = await import('@testing-library/react');
  const source = await loadSource();
  const legacyState = { owned: true, takeoverSafe: true, firstVisibleSeq: 1, turn: 7, segments: [{ callId: 'call-1' }] };
  const snapshot = { nodes: new Map([['tool', { kind: 'tool-call', id: 'call-1', location: { kind: 'turn', turn: { data: new Map([['relay-codex-process', legacyState]]) } } }]]) };
  const release = source.mountProcess('installedRoy4', 7);
  const ui = render(React.createElement(source.GroupedCodexToolActivityView, { sessionId: 'installedRoy4', callId: 'call-1', useChat: select => select(snapshot), block: { phase: 'start', argsRaw: '{}', subCalls: [] } }));
  try {
    assert.ok(ui.getByText(/Codex activity/));
    assert.equal(ui.container.querySelector('[data-codex-grouped-call]'), null);
    // Unknown payload remains native-visible, without requiring runtime methods.
    assert.equal(ui.container.querySelector('[hidden]'), null);
    fireEvent.click(ui.getByText(/Codex activity/));
    assert.ok(ui.getByText(/Codex activity/));
    const payload = { version: 1, threadId: 'thread-1', turnId: 'turn-1', itemId: 'item-1', phase: 'completed', activity: { type: 'commandExecution', title: 'Inspect files', status: 'completed', input: 'dir', output: 'Retained native output' } };
    ui.rerender(React.createElement(source.GroupedCodexToolActivityView, { sessionId: 'installedRoy4', callId: 'call-1', useChat: select => select(snapshot), block: { kind: 'result', isError: false, meta: { codexActivity: payload }, subCalls: [] } }));
    const toggle = ui.getByRole('button');
    for (let i = 0; i < 3; i++) {
      fireEvent.click(toggle);
      assert.equal(toggle.getAttribute('aria-expanded'), 'true');
      assert.match(ui.container.textContent, /Retained native output/);
      fireEvent.click(toggle);
      assert.equal(toggle.getAttribute('aria-expanded'), 'false');
      assert.doesNotMatch(ui.container.textContent, /Retained native output/);
    }
  } finally { release(); cleanup(); dom.window.close(); }
});
