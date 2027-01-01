import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild-wasm';
import { JSDOM } from 'jsdom';
import { CODEX_REFERENCE_REASON_LOCALES, codexReferenceReasonLocale, createCodexStatsSelectionTracker, formatDshStatisticalRate, maskCodexSessionStats } from '../src/client/codex-stats-display.mjs';
import { deriveRoyCodexPerformance } from '../codex-performance.mjs';
const require = createRequire(import.meta.url);
const React = require('react');
const root = fileURLToPath(new URL('../', import.meta.url));
// Optional read-only desktop SDK references are NOT shipped in this MIT plugin.
// Full real-stock/registry checks run locally when the official files are present;
// the independent pure guard/fence contracts below always run.
const refs = new URL('../.verification/references/', import.meta.url);
const hasOfficialRefs = ['client-ui-chat.js', 'stats-sdk-dsh__node_modules__@deepseek-ai__dsh-client-ui-slots__lib__index.js',
  'stats-sdk-dsh__node_modules__@deepseek-ai__dsh-client-ui-renderer__lib__client.js'].every(name => fs.existsSync(new URL(name, refs)));
const officialOnly = { skip: hasOfficialRefs ? false : 'Official SDK references are optional and not redistributed.' };
const DOCK = 'conversation.composer.dock';
const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: 'http://localhost', pretendToBeVisual: true });
for (const key of ['window','document','HTMLElement','Element','Node']) globalThis[key] = dom.window[key];
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { render, fireEvent, cleanup, act } = await import('@testing-library/react');
// Register root cleanup before any test can start across the SDK import await.
test.after(() => { cleanup(); dom.window.close(); });
const primitives = new Proxy({
  Tooltip: ({ children, label }) => React.createElement('span', { 'data-tooltip': label }, children),
  // Some stock-reference dialogs still use this supported rc.5 primitive.
  // Roy-owned dialogs are exercised without borrowing its dismissal behavior.
  useDismissOnOutsidePointer: (anchor, open, setOpen, panel) => React.useEffect(() => {
    if (!open) return;
    const dismiss = event => { if (!anchor.current?.contains(event.target) && !panel.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [anchor, open, setOpen, panel]),
}, { get(target, key) { return key in target ? target[key] : String(key).startsWith('Icon') ? () => React.createElement('svg', { 'aria-hidden': true }) : undefined; } });
function store(value) {
  const listeners = new Set();
  return { getSnapshot: () => value, subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener); },
    set(next) { value = next; for (const listener of [...listeners]) listener(); }, get listenerCount() { return listeners.size; } };
}
function useStore(source, select = value => value) { return select(React.useSyncExternalStore(source.subscribe, source.getSnapshot, source.getSnapshot)); }
function loadOfficial(name, resolve, extra = '') {
  const source = fs.readFileSync(new URL(name, refs), 'utf8');
  let exports;
  window.__ModuleLoader__ = { load: entry => { exports = entry.factory(resolve); } };
  // Test-only access to the shipped PRIVATE stock component: production uses the PUBLIC ledger.
  vm.runInThisContext(source.replace('return module.exports;', extra + '\nreturn module.exports;'), { filename: name });
  return exports;
}
const stock = hasOfficialRefs ? loadOfficial('client-ui-chat.js', name => name === '@deepseek-ai/dsh-client-store'
  ? { createSnapshotStore: store } : name === '@deepseek-ai/dsh-client-ui-primitives' ? primitives : require(name),
  'exports.__StatsPills=StatsPills; exports.__zh=zh; exports.__en=en;') : null;
async function bundle(entry) {
  const built = await esbuild.build({ absWorkingDir: root, entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic', write: false,
    external: ['react','react-dom','react/jsx-runtime','@deepseek-ai/*'], plugins: [{ name: 'css', setup(build) {
      build.onLoad({ filter: /\.module\.css$/ }, args => ({ loader: 'js', contents: 'export default ' + fs.readFileSync(args.path + '.classes.json', 'utf8') }));
    } }] });
  const module = { exports: {} };
  vm.runInThisContext('(function(require,module,exports){' + built.outputFiles[0].text + '\n})')(name => name === '@deepseek-ai/dsh-client-ui-primitives' ? primitives : require(name), module, module.exports);
  return module.exports;
}
const uiModule = await bundle('src/client/CodexStatsPills.tsx');
const installer = await bundle('src/client/install-codex-stats.mjs');
const locales = await bundle('src/client/locales.ts');
const common = { 'number.thousand': '{value}K', 'number.million': '{value}M' };
const translate = dictionary => (key, params = {}) => String(dictionary[key] ?? common[key] ?? key).replace(/\{(\w+)\}/g, (_, key) => String(params[key] ?? `{${key}}`));
const oldStats = Object.freeze({ turns: 206, steps: 1969, llmMs: (13 * 60 + 58) * 1000, toolMs: (79 * 60 + 17) * 1000, ttftMs: 41_600 * 3, ttftSteps: 3, decodeMs: 1000, decodeTokens: 548 });
const billing = Object.freeze({ uncachedInputTokens: 7_700_000, cacheReadTokens: 102_300_000, cacheWriteTokens: 0, outputTokens: 4_000_000 });
const A = Object.freeze({ provider: 'relay-codex', model: 'gpt-5.4' });
const B = Object.freeze({ provider: 'openai-codex', model: 'gpt-5.3-codex' });
const nonCodex = Object.freeze({ provider: 'deepseek', model: 'deepseek-chat' });
function view(epoch = 10, route = A) { return { version: 2, sessionId: 'S', epoch, route, turn: 206, step: 1969, decode: { state: 'unknown', reason: 'no-generation-clock' },
  statistical: { state: 'available', kind: 'dsh-observed-output', reason: 'dsh-observed-output-reference',
    outputTokens: 1400, observedDurationMs: 1000, tokensPerSecond: 1400 },
  reference: { state: 'available', kind: 'end-to-end-nonreasoning', reason: 'end-to-end-reference', tokens: 1200, durationMs: 2000, tokensPerSecond: 600 },
  coverage: { matchedSteps: 2, timedSteps: 2, knownOutputSteps: 1 } }; }
function fixture(locale = 'zh', route = A, initialPerformance) {
  const directory = store({ current: route, pending: null });
  const projections = { agentPreset: store('standard'), sessionStats: store(oldStats), tokenUsage: store(billing), royCodexPerformance: store(initialPerformance) };
  const chat = store({ order: [], nodes: { values: () => [] } }); const mode = store('detailed');
  const props = { sessionId: 'S', useChat: selector => useStore(chat, selector), useProjection: key => useStore(projections[key]), usePerformanceUsage: selector => useStore(mode, selector),
    t: translate(stock[locale === 'zh' ? '__zh' : '__en']), stockComponent: stock.__StatsPills, royStatsDirectory: directory, royStatsLabel: translate(locales[locale]) };
  return { props, directory, projections, chat, mode, allStores: [directory, ...Object.values(projections), chat, mode] };
}

for (const locale of ['zh','en']) test(`real stock StatsPills ${locale}: masks historical 548, retains time/count/billing/cache, scoped dialog`, officialOnly, async () => {
  const f = fixture(locale); const originalSnapshot = JSON.stringify({ oldStats, billing });
  const rendered = render(React.createElement(uiModule.CodexStatsPills, f.props));
  try {
    assert.doesNotMatch(document.body.textContent, /548/);
    assert.match(rendered.container.textContent, /206.*1969/);
    assert.match(rendered.container.textContent, /114M/); assert.match(rendered.container.textContent, /93%/);
    assert.equal(rendered.container.querySelectorAll('[data-composer-stats]').length, 1);
    const stockButtons = rendered.container.querySelector('[data-composer-stats]').querySelectorAll('button');
    fireEvent.click(stockButtons[0]);
    assert.match(document.querySelector('[data-session-stats-details]').textContent, locale === 'zh' ? /13分58秒.*79分17秒/ : /13m58s.*79m17s/);
    assert.match(document.querySelector('[data-session-stats-details]').textContent, /41\.6/);
    assert.doesNotMatch(document.querySelector('[data-session-stats-details]').textContent, /548|TPS|tok\/s/);
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(stockButtons[1]); assert.match(document.querySelector('[data-session-stats-usage]').textContent, /93%/);
    assert.match(document.body.textContent, /114,000,000/);
    fireEvent.keyDown(document, { key: 'Escape' });
    const rateButton = rendered.container.querySelector('.royStats_pill'); fireEvent.click(rateButton);
    const panel = document.querySelector('.royStats_panel'); assert.ok(panel); assert.equal(panel.parentElement, document.body);
    assert.ok(panel.hasAttribute('data-roy-relay-anchored-dialog'));
    assert.equal(rateButton.getAttribute('aria-controls'), panel.id);
    assert.equal(document.activeElement, panel);
    assert.match(panel.textContent, /relay-codex/); assert.match(panel.textContent, /gpt-5\.4/);
    assert.match(panel.textContent, locale === 'zh' ? /DSH-Codex Relay（relay-codex）/ : /Dsh-Codex Relay \(relay-codex\)/);
    assert.doesNotMatch(panel.textContent, /Roy relay/);
    assert.match(panel.textContent, locale === 'zh' ? /第 未知 轮 \/ 第 未知 步/ : /Turn Unknown \/ step Unknown/);
    assert.match(panel.textContent, locale === 'zh' ? /不是模型生成速度/ : /not model generation speed/);
    fireEvent.pointerDown(panel); assert.equal(document.querySelector('.royStats_panel'), panel);
    fireEvent.keyDown(document, { key: 'Escape' }); assert.equal(document.querySelector('.royStats_panel'), null); assert.equal(document.activeElement, rateButton);
    fireEvent.click(rateButton); fireEvent.pointerDown(document.body); assert.equal(document.querySelector('.royStats_panel'), null);
    assert.equal(JSON.stringify({ oldStats, billing }), originalSnapshot, 'shared projections must never be changed');
    rendered.unmount(); assert.ok(f.allStores.every(source => source.listenerCount === 0), 'no stale subscriptions after unmount');
  } finally { cleanup(); }
});

test('scoped reference is labelled honestly; provider/model/session/epoch changes cannot borrow it', officialOnly, async () => {
  const f = fixture('en', A, view()); const rendered = render(React.createElement(uiModule.CodexStatsPills, f.props));
  const readPanel = () => { fireEvent.click(rendered.container.querySelector('.royStats_pill')); return document.querySelector('.royStats_panel'); };
  try {
    assert.match(rendered.container.querySelector('.royStats_pill').textContent, /DSH 1400 tok\/s \(reference\)/);
    assert.doesNotMatch(rendered.container.querySelector('.royStats_pill').textContent, /600|generation rate unknown/);
    let panel = readPanel(); assert.equal(panel.querySelector('[data-roy-stats-statistical-value]').textContent, '1400 tok/s');
    assert.match(panel.textContent, /600 tok\/s \(reference\)/); assert.match(panel.textContent, /Turn 206 \/ step 1969/); assert.match(panel.textContent, /Hardware generation\/decode speedUnknown/);
    fireEvent.keyDown(document, { key: 'Escape' });
    // React batches these two notifications, but the subscription observes BOTH route boundaries.
    await act(() => { f.directory.set({ current: B, pending: null }); f.directory.set({ current: A, pending: null }); });
    panel = readPanel(); assert.doesNotMatch(panel.textContent, /600|1400/); assert.match(panel.textContent, /Turn Unknown \/ step Unknown/);
    fireEvent.keyDown(document, { key: 'Escape' });
    await act(() => f.projections.royCodexPerformance.set(view(11)));
    panel = readPanel(); assert.match(panel.textContent, /600 tok\/s \(reference\)/); fireEvent.keyDown(document, { key: 'Escape' });
    // Same-model user selection is still a new generation, even if no route strings change.
    await act(() => { f.directory.set({ current: A, pending: { ...A } }); f.directory.set({ current: A, pending: null }); });
    panel = readPanel(); assert.doesNotMatch(panel.textContent, /600|1400/); fireEvent.keyDown(document, { key: 'Escape' });
    await act(() => f.projections.royCodexPerformance.set({ ...view(12), sessionId: 'OTHER' }));
    panel = readPanel(); assert.doesNotMatch(panel.textContent, /600|1400/); fireEvent.keyDown(document, { key: 'Escape' });
    await act(() => f.directory.set({ current: B, pending: null }));
    panel = readPanel(); assert.match(panel.textContent, /Codex Connect/); assert.match(panel.textContent, /gpt-5\.3-codex/); assert.doesNotMatch(panel.textContent, /600|1400/);
    assert.equal(f.projections.royCodexPerformance.getSnapshot().sessionId, 'OTHER', 'Connect is display-only, no DTO writes');
  } finally { cleanup(); assert.ok(f.allStores.every(source => source.listenerCount === 0)); }
});

test('non-Codex is the exact stock component DOM/props; Codex switch back restores stock 548', officialOnly, async () => {
  const f = fixture('en', nonCodex); const { stockComponent, royStatsDirectory, royStatsLabel, ...stockProps } = f.props;
  const direct = render(React.createElement(stock.__StatsPills, stockProps)); const expected = direct.container.innerHTML; cleanup();
  const rendered = render(React.createElement(uiModule.CodexStatsPills, f.props));
  try {
    assert.equal(rendered.container.innerHTML, expected); assert.match(rendered.container.textContent, /548 tok\/s/);
    await act(() => f.directory.set({ current: A, pending: null })); assert.doesNotMatch(rendered.container.textContent, /548/);
    fireEvent.click(rendered.container.querySelector('.royStats_pill')); assert.ok(document.querySelector('.royStats_panel'));
    await act(() => f.directory.set({ current: nonCodex, pending: null }));
    assert.equal(document.querySelector('.royStats_panel'), null); assert.equal(rendered.container.innerHTML, expected);
  } finally { cleanup(); assert.ok(f.allStores.every(source => source.listenerCount === 0)); }
});

test('fallback helper exists, but DSH 0.4 activity reads only the sessionStats projection', officialOnly, async () => {
  const f = fixture();
  const legacyNodes = [{ kind: 'assistant', turn: 3, timing: { stepStartTime: 100, firstTokenTime: 110, completedTime: 1110 }, usage: { outputTokens: 548 } },
    { kind: 'tool-result', callTime: 100, time: 2100 }];
  // The pure helper keeps its historical math for direct callers/tests.
  const stats = maskCodexSessionStats(undefined, legacyNodes);
  assert.deepEqual(stats, { turns: 1, steps: 1, llmMs: 1010, toolMs: 2000, ttftMs: 10, ttftSteps: 1, decodeMs: 0, decodeTokens: 0 });
  // The component must not read the removed ChatSnapshot.legacy slice. With no
  // sessionStats projection, activity figures stay hidden (token usage may remain).
  f.projections.sessionStats.set(undefined); f.chat.set({ order: [], nodes: { values: () => [] } });
  render(React.createElement(uiModule.CodexStatsPills, f.props));
  try { assert.doesNotMatch(document.body.textContent, /548/); assert.doesNotMatch(document.body.textContent, /1 轮 1 步/); } finally { cleanup(); }
});

test('selection before first performance frame consumes a conservative baseline', () => {
  const tracker = createCodexStatsSelectionTracker(); const directory = {};
  tracker.observe({ current: A }, { directory, sessionId: 'S', view: undefined });
  tracker.observe({ current: B }, { directory, sessionId: 'S', view: undefined });
  tracker.observe({ current: A }, { directory, sessionId: 'S', view: undefined });
  assert.equal(tracker.select(view(10), { sessionId: 'S', route: A }).reference.state, 'unknown');
  assert.equal(tracker.select(view(11), { sessionId: 'S', route: A }).reference.state, 'available');
});

// The ACTUAL shipped SlotRegistry and SlotCore (not a made-up ctx.slots.core) govern these tests.
const slotCore = hasOfficialRefs ? await import(new URL('stats-sdk-dsh__node_modules__@deepseek-ai__dsh-client-ui-slots__lib__index.js', refs).href) : null;
class Service { constructor(ctx, name) { this.ctx = ctx; ctx[name] = this; } }
const officialRegistry = hasOfficialRefs ? loadOfficial('stats-sdk-dsh__node_modules__@deepseek-ai__dsh-client-ui-renderer__lib__client.js', name => name === '@deepseek-ai/cordis'
  ? { Service } : name === '@deepseek-ai/dsh-client-ui-slots' ? slotCore : require(name), 'exports.__createSlotRenderer=createSlotRenderer;') : null;
const hasSessionSourceRefs = hasOfficialRefs && ['dsh-client-ui-session.js',
  'stats-sdk-dsh__node_modules__@deepseek-ai__dsh-client-ui-model-selection__lib__client.js']
  .every(name => fs.existsSync(new URL(name, refs)));
const sessionSourceOnly = { skip: hasSessionSourceRefs ? false : 'Official UiSession/ModelDirectory references are optional and not redistributed.' };
const officialSourceResolve = name => name === '@deepseek-ai/cordis' ? { Service }
  : name === '@deepseek-ai/dsh-client-ui-slots' ? slotCore
    : name === '@deepseek-ai/dsh-client-store' ? { createSnapshotStore: store,
      notifySubscribers: listeners => { for (const listener of [...listeners]) listener(); } }
      : name === '@deepseek-ai/dsh-client-ui-primitives' ? primitives : require(name);
const officialSession = hasSessionSourceRefs ? loadOfficial('dsh-client-ui-session.js', officialSourceResolve) : null;
const officialModels = hasSessionSourceRefs ? loadOfficial('stats-sdk-dsh__node_modules__@deepseek-ai__dsh-client-ui-model-selection__lib__client.js', officialSourceResolve) : null;
function registryContext() {
  let owningEffects; const allEffects = [];
  const ctx = { emit() {}, locale: { bind: () => translate(locales.en) }, modelDirectories: { directoryFor() { throw new Error('No business/model RPC or directory read at activation'); } },
    effect(callback) {
      const owned = [], parent = owningEffects; owningEffects = owned;
      let result;
      try { result = callback(); } finally { owningEffects = parent; }
      let disposed = false;
      const dispose = () => { if (disposed) return; disposed = true; if (typeof result === 'function') result(); for (const child of owned.reverse()) child(); };
      (parent ?? allEffects).push(dispose); return dispose;
    }, inject(names, callback) { const dispose = this.effect(() => callback(this)); return { dispose }; },
    dispose() { for (const dispose of allEffects.reverse()) dispose(); },
  };
  const slots = new officialRegistry.SlotRegistry(ctx);
  return { ctx, slots };
}
const ticks = async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); };
function declare(slots, name = DOCK) { return slots.register({ name: 'root', children: { [name]: { kind: 'list', scope: 'root' } } }, () => null); }
function addStock(slots, component = stock.__StatsPills) { return slots.register({ name: DOCK, id: 'stats', order: 0, locale: 'chat', inject: () => ({ hooks: { performanceUsage: store('detailed') } }) }, component); }

test('official list selector does NOT abdicate: return-null would consume the stock cell', officialOnly, async () => {
  const { ctx, slots } = registryContext(); slots.install(officialRegistry.__createSlotRenderer());
  slots.installScope('session', { current: store(undefined) });
  slots.register({ name: 'root', children: { [DOCK]: { kind: 'list', scope: 'root' } } }, props => props.renderSlot(DOCK, {}));
  slots.register({ name: DOCK, id: 'stats', order: 0 }, () => React.createElement('b', null, 'original'));
  slots.register({ name: DOCK, id: 'stats', order: 0, priority: -1, select: () => null }, () => null);
  render(slots.renderSlot('root', {}));
  try { assert.doesNotMatch(document.body.textContent, /original/); } finally { cleanup(); ctx.dispose(); }
});

test('public ledger wrapper handles late declaration, stock replacement, higher priorities, collapse/redeclare and repeated unload', officialOnly, async () => {
  const { ctx, slots } = registryContext(); const plugin = installer.installCodexStats(ctx);
  assert.equal(slots.entries(DOCK).length, 0);
  let removeDeclaration = declare(slots); const removeStock = addStock(slots); await ticks();
  let rows = slots.entries(DOCK); assert.equal(rows.length, 2); assert.equal(slots.entriesOfSlot(DOCK)[0].options.priority, -1);
  const original = rows.find(row => (row.options.priority ?? 0) === 0); const firstBridge = rows.find(row => row.options.priority === -1);
  assert.equal(original.component, stock.__StatsPills); assert.equal(firstBridge.locale, original.locale); assert.equal(firstBridge.options.order, 0);
  assert.equal(original.options.priority, undefined, 'official stock registration remains untouched');
  const removeCompetitor = slots.register({ name: DOCK, id: 'stats', priority: -2 }, () => null); await ticks();
  assert.equal(slots.entries(DOCK).some(row => row.component === firstBridge.component), false, 'must retreat instead of fighting another provider');
  removeCompetitor(); await ticks(); assert.equal(slots.entries(DOCK).filter(row => row.options.priority === -1).length, 1);
  removeStock(); await ticks(); assert.equal(slots.entries(DOCK).length, 0, 'never retain a captured, disposed component');
  const replacement = React.memo(() => null); addStock(slots, replacement); await ticks();
  assert.equal(slots.entriesOfSlot(DOCK)[0].options.priority, -1);
  removeDeclaration(); await ticks(); assert.equal(slots.entries(DOCK).length, 0);
  removeDeclaration = declare(slots); addStock(slots); await ticks();
  assert.equal(slots.entries(DOCK).length, 2, 'new declaration gets exactly one fresh bridge');
  plugin.dispose(); plugin.dispose(); await ticks();
  assert.equal(slots.entries(DOCK).length, 1); assert.equal(slots.entriesOfSlot(DOCK)[0].component, stock.__StatsPills);
  // Public subscribe remains alive for the control test; internal record introspection below is test-only leak accounting.
  assert.equal(slots._core.records.get(DOCK).listeners.size, 0);
  assert.equal(slots._core.records.get(DOCK).declarationListeners.size, 0);
  removeDeclaration(); ctx.dispose();
});

test('bridge crash abdication does not create an infinite re-registration loop or swallow stock', officialOnly, async () => {
  const { ctx, slots } = registryContext(); declare(slots); addStock(slots); const plugin = installer.installCodexStats(ctx); await ticks();
  const bridge = slots.entriesOfSlot(DOCK)[0]; assert.equal(bridge.options.priority, -1);
  slots._core.reportEntryError(DOCK, bridge, new Error('test failure'), { abdicate: true }); await ticks();
  assert.equal(slots.entries(DOCK).length, 1); assert.equal(slots.entriesOfSlot(DOCK)[0].component, stock.__StatsPills);
  plugin.dispose(); ctx.dispose();
});

test('missing public ledger API fails closed without modifying stock or claiming a fix', () => {
  let warning = '', registered = 0; const warn = console.warn; console.warn = value => { warning = value; };
  try { installer.installCodexStats({ locale: { bind: () => () => '' }, slots: { register() { registered++; } }, modelDirectories: {}, inject(_names, callback) { callback(this); return { dispose() {} }; } });
    assert.equal(registered, 0); assert.match(warning, /unavailable.*public SlotRegistry/);
  } finally { console.warn = warn; }
});

test('pure mask preserves every non-rate stock field and token usage remains outside its scope', () => {
  const stats = Object.freeze({ ...oldStats, extraOfficialMetric: { retained: true } });
  const masked = maskCodexSessionStats(stats, []);
  assert.notEqual(masked, stats); assert.equal(masked.decodeMs, 0); assert.equal(masked.decodeTokens, 0);
  for (const key of Object.keys(stats)) if (!['decodeMs', 'decodeTokens'].includes(key)) assert.equal(masked[key], stats[key], key);
  assert.equal(oldStats.decodeTokens, 548); assert.equal(billing.cacheReadTokens, 102_300_000);
});

test('invalid legacy scalar and forged decode DTO never render as current-model rate', officialOnly, async () => {
  const f = fixture('en', A, { tokensPerSecond: 548 });
  const rendered = render(React.createElement(uiModule.CodexStatsPills, f.props));
  try {
    fireEvent.click(rendered.container.querySelector('.royStats_pill'));
    assert.doesNotMatch(document.body.textContent, /548/); assert.match(document.body.textContent, /Hardware generation\/decode speedUnknown/);
    const forged = { ...view(), decode: { state: 'available', tokensPerSecond: 548 }, reference: { ...view().reference, tokensPerSecond: 548 } };
    await act(() => f.projections.royCodexPerformance.set(forged));
    // React-owned CSS is non-visible text (e.g. font-weight:600), not a rendered rate.
    const content = document.body.cloneNode(true);
    content.querySelectorAll('style,script').forEach(node => node.remove());
    assert.doesNotMatch(content.textContent, /548|600/);
    assert.match(document.body.textContent, /not hardware first-token generation/);
    assert.match(document.body.textContent, /provider billing scope; may include tool calls/);
  } finally { cleanup(); }
});

test('actual renderer forwards original injection once per binding and leaves no duplicate hook subscriptions', officialOnly, async () => {
  const { ctx, slots } = registryContext(); const f = fixture('en'); let injections = 0, directoryReads = 0;
  const face = { hooks: { performanceUsage: f.mode } };
  ctx.modelDirectories.directoryFor = sessionId => { assert.equal(sessionId, 'S'); directoryReads++; return { store: f.directory }; };
  slots.install(officialRegistry.__createSlotRenderer());
  const binding = { key: 'S', ctx: {}, hooks: { chat: f.chat }, keyedHooks: { projection: key => f.projections[key] }, props: { sessionId: 'S' } };
  slots.installScope('session', { current: store(binding), renderArea: (_binding, props) => props.children, bindingSource: () => store(binding) });
  const locale = store({ revision: 0 });
  slots.installLocale({ getSnapshot: locale.getSnapshot, subscribe: locale.subscribe, bind: namespace => namespace === 'chat' ? f.props.t : f.props.royStatsLabel });
  slots.register({ name: 'root', children: { [DOCK]: { kind: 'list', scope: 'session' } } }, props => props.renderSlot(DOCK, {}));
  slots.register({ name: DOCK, id: 'stats', order: 0, locale: 'chat', inject: (...args) => { injections++; assert.deepEqual(args, ['S']); return face; } }, stock.__StatsPills);
  const plugin = installer.installCodexStats(ctx); await ticks();
  assert.equal(injections, 0); assert.equal(directoryReads, 0, 'no model directory call at activation');
  render(slots.renderSlot('root', {}));
  try {
    assert.equal(injections, 1); assert.equal(directoryReads, 1);
    assert.doesNotMatch(document.body.textContent, /548/); assert.match(document.body.textContent, /114M/);
    await act(() => f.mode.set('compact'));
    assert.equal(injections, 1); assert.equal(directoryReads, 1, 'renderer owns the unchanged injection cache');
    assert.match(document.body.textContent, /93%/); assert.doesNotMatch(document.body.textContent, /548/);
    await act(() => f.mode.set('detailed'));
    assert.equal(injections, 1); assert.equal(f.mode.listenerCount, 1, 'the stock performance hook is not rebound or shadowed');
    assert.equal(f.directory.listenerCount, 1);
    cleanup(); assert.ok(f.allStores.every(source => source.listenerCount === 0));
    plugin.dispose(); await ticks();
    assert.equal(slots.entries(DOCK).length, 1); assert.equal(slots.entriesOfSlot(DOCK)[0].component, stock.__StatsPills);
    assert.equal(face.hooks.performanceUsage, f.mode, 'original injection sources remain untouched');
  } finally { cleanup(); plugin.dispose(); ctx.dispose(); }
});

test('wire-one compatibility never borrows an old scalar or extra statistical field', officialOnly, () => {
  const f = fixture('en', A, { ...view(), version: 1 });
  const rendered = render(React.createElement(uiModule.CodexStatsPills, f.props));
  try {
    const button = rendered.container.querySelector('.royStats_pill');
    assert.match(button.textContent, /DSH statistical rate pending/); assert.doesNotMatch(button.textContent, /548|600|1400|generation rate unknown/);
    fireEvent.click(button); const panel = document.querySelector('.royStats_panel');
    assert.equal(panel.querySelector('[data-roy-stats-statistical-reason]').dataset.royStatsStatisticalReason, 'statsRateStatisticalLegacy');
    assert.match(panel.textContent, /older projection.*first-fragment arrival time/);
    assert.doesNotMatch(panel.textContent, /548|600|1400/);
  } finally { cleanup(); }
});

test('a missing first-fragment time is specific, and whole-step throughput never replaces primary DSH TPS', officialOnly, async () => {
  const measured = view(); measured.statistical = { state: 'unknown', kind: 'dsh-observed-output', reason: 'missing-first-token-time' };
  const f = fixture('en', A, measured); const rendered = render(React.createElement(uiModule.CodexStatsPills, f.props));
  try {
    const button = rendered.container.querySelector('.royStats_pill');
    assert.equal(button.textContent, 'First-fragment time not recorded'); assert.doesNotMatch(button.textContent, /600|generation/);
    fireEvent.click(button); let panel = document.querySelector('.royStats_panel');
    assert.equal(panel.querySelector('[data-roy-stats-statistical-value]').textContent, 'Unknown');
    assert.match(panel.textContent, /600 tok\/s \(reference\)/);
    assert.equal(panel.querySelector('[data-roy-stats-statistical-reason]').dataset.royStatsStatisticalReason, 'statsRateReasonMissingFirst');
    await act(() => f.projections.royCodexPerformance.set({ ...measured,
      statistical: { state: 'unknown', kind: 'dsh-observed-output', reason: 'invalid-first-token-time' } }));
    panel = document.querySelector('.royStats_panel');
    assert.equal(panel.querySelector('[data-roy-stats-statistical-reason]').dataset.royStatsStatisticalReason, 'statsRateReasonInvalidFirst');
    assert.match(panel.querySelector('[data-roy-stats-statistical-reason]').textContent, /not before final assistant completion/);
  } finally { cleanup(); }
});

test('DSH total-output statistics do not require reasoning subtraction or a hardware clock', officialOnly, async () => {
  const measured = { ...view(), reference: { state: 'unknown', kind: 'end-to-end-nonreasoning', reason: 'missing-reasoning' } };
  const f = fixture('en', A, measured); const rendered = render(React.createElement(uiModule.CodexStatsPills, f.props));
  try {
    const button = rendered.container.querySelector('.royStats_pill'); assert.match(button.textContent, /DSH 1400 tok\/s \(reference\)/);
    fireEvent.click(button); let panel = document.querySelector('.royStats_panel');
    assert.equal(panel.querySelector('[data-roy-stats-statistical-value]').textContent, '1400 tok/s');
    assert.match(panel.querySelector('[data-roy-stats-statistical-state]').textContent, /1,400 total output tokens \/ 1s/);
    assert.equal(panel.querySelector('[data-roy-stats-reference-reason]').dataset.royStatsReferenceReason, 'statsRateReasonMissingReasoning');
    assert.match(panel.textContent, /Hardware generation\/decode speedUnknown/);
    await act(() => f.projections.royCodexPerformance.set({ ...measured, statistical: { ...measured.statistical, outputTokens: 0, tokensPerSecond: 0 } }));
    panel = document.querySelector('.royStats_panel'); assert.equal(panel.querySelector('[data-roy-stats-statistical-value]').textContent, '0 tok/s');
    assert.match(rendered.container.querySelector('.royStats_pill').textContent, /DSH 0 tok\/s \(reference\)/);
  } finally { cleanup(); }
});

test('DSH statistical TPS uses official compact rounding, not end-to-end formatting', () => {
  for (const [rate, text] of [[0, '0'], [0.25, '0.3'], [9.25, '9.3'], [9.99, '10'], [10.49, '10'], [21.1385, '21'], [547.7, '548']]) {
    assert.equal(formatDshStatisticalRate(rate), text);
  }
  for (const invalid of [undefined, null, '548', -1, Infinity, NaN]) assert.equal(formatDshStatisticalRate(invalid), null);
});

test('zh/en rate dictionary keys and scoped purpose interpolations stay complete', () => {
  const keys = Object.keys(locales.zh).filter(key => key.startsWith('statsRate'));
  assert.ok(keys.length >= 20);
  for (const key of keys) assert.equal(typeof locales.en[key], 'string', key);
  assert.equal(locales.zh.statsRateCaption, 'DSH 统计速率待测');
  assert.equal(locales.zh.statsRateStatisticalTitle, 'DSH 统计速率（参考）');
  assert.match(locales.en.statsRateStatisticalPurpose, /total output tokens \(including reasoning\).*first stream fragment.*final assistant completion/);
  assert.match(locales.en.statsRateReferencePurpose, /provider billing scope.*whole-step.*not model generation speed/);
});

test('first lazy Directory confirmation is not a user selection, while all real owner/generation cuts stay fenced', () => {
  const directory = {}, projectionSource = {}, sessionSource = {};
  const owner = { directory, projectionSource, sessionSource, sessionId: 'S', view: view(26) };
  const tracker = createCodexStatsSelectionTracker();
  tracker.observe({ current: null, pending: null }, owner);
  tracker.observe({ current: A, pending: null }, owner);
  const confirmed = tracker.select(owner.view, { sessionId: 'S', route: A });
  assert.equal(confirmed.reference.state, 'available'); assert.equal(confirmed.coverage, owner.view.coverage);
  tracker.observe({ current: null, pending: null }, owner);
  tracker.observe({ current: A, pending: null }, owner);
  assert.equal(tracker.select(owner.view, { sessionId: 'S', route: A }).reference.reason, 'selection-changed', 'A→null→A is not initial discovery');
  for (const changed of [
    { directory: {} }, { projectionSource: {} }, { sessionSource: {} }, { sessionId: 'OTHER' },
  ]) {
    const guarded = createCodexStatsSelectionTracker();
    guarded.observe({ current: null, pending: null }, owner);
    const next = { ...owner, ...changed };
    guarded.observe({ current: A, pending: null }, next);
    assert.equal(guarded.select({ ...owner.view, sessionId: next.sessionId }, { sessionId: next.sessionId, route: A }).reference.state, 'unknown');
  }
  const pending = createCodexStatsSelectionTracker();
  pending.observe({ current: null, pending: { ...A } }, owner);
  pending.observe({ current: A, pending: null }, owner);
  assert.equal(pending.select(owner.view, { sessionId: 'S', route: A }).reference.reason, 'selection-changed');
});

test('unknown backend reasons and confirmed coverage pass through the tracker without being reset', () => {
  const coverage = { matchedSteps: 3, timedSteps: 2, knownOutputSteps: 1 };
  const actualState = { ...view(26), turn: 2, step: 1, coverage,
    reference: { state: 'unknown', kind: 'end-to-end-nonreasoning', reason: 'missing-step-boundary' } };
  const tracker = createCodexStatsSelectionTracker(); const directory = {};
  tracker.observe({ current: A, pending: null }, { directory, sessionId: 'S', view: actualState });
  const result = tracker.select(actualState, { sessionId: 'S', route: A });
  assert.equal(result.reference, actualState.reference); assert.equal(result.reference.reason, 'missing-step-boundary');
  assert.equal(result.coverage, coverage); assert.equal(result.turn, 2); assert.equal(result.step, 1);
  for (const [reason, key] of Object.entries(CODEX_REFERENCE_REASON_LOCALES)) {
    assert.equal(codexReferenceReasonLocale(reason), key); assert.equal(typeof locales.zh[key], 'string'); assert.equal(typeof locales.en[key], 'string');
    const diagnostic = { ...actualState, reference: { ...actualState.reference, reason } };
    tracker.observe({ current: A, pending: null }, { directory, sessionId: 'S', view: diagnostic });
    const selected = tracker.select(diagnostic, { sessionId: 'S', route: A });
    assert.equal(selected.reference, diagnostic.reference, reason); assert.equal(selected.coverage, coverage, reason);
  }
  assert.equal(codexReferenceReasonLocale('__proto__'), 'statsRateReferenceUnknown');
  assert.equal(codexReferenceReasonLocale('untrusted diagnostic body'), 'statsRateReferenceUnknown');
  assert.equal(codexReferenceReasonLocale(undefined), 'statsRateReferenceUnknown');
});

for (const locale of ['zh', 'en']) test(`actual Luna numeric events + SDK first-token timings → official UiSession/ModelDirectory/Slot sources → ${locale} rate dialog`, sessionSourceOnly, async () => {
  const numeric = JSON.parse(fs.readFileSync(process.env.ROY_LUNA_NUMERIC_FIXTURE
    ?? new URL('./performance-luna-numeric.json', import.meta.url), 'utf8'));
  const timingFixture = JSON.parse(fs.readFileSync(process.env.ROY_LUNA_TIMING_FIXTURE
    ?? new URL('./performance-luna-sdk-timing-numeric.json', import.meta.url), 'utf8'));
  // These timestamps are actual SDK-helper OUTPUT, not guessed from block-start
  // records. Only the pure fold's numeric evidence boundary is reconstructed.
  const evidenceForEvent = (state, event) => {
    const timing = timingFixture.timings.find(sample => sample.eventSeq === event.seq);
    if (!timing) return undefined;
    assert.equal(timing.provider, state.view.route.provider); assert.equal(timing.model, state.view.route.model);
    assert.equal(timing.turn, event.data.turn); assert.equal(timing.step, event.data.step);
    return { kind: 'sdk-first-token-time', eventSeq: timing.eventSeq, epoch: state.view.epoch,
      turn: timing.turn, step: timing.step, firstTokenTime: timing.firstTokenTime };
  };
  assert.equal(numeric.events.length, 69, 'strict numeric extraction preserves the real lifecycle');
  const completed = deriveRoyCodexPerformance(numeric.events, numeric.header, 0, evidenceForEvent);
  const pending = deriveRoyCodexPerformance(numeric.events.filter(event => event.seq < 67), numeric.header, 0, evidenceForEvent);
  const noFirstTime = deriveRoyCodexPerformance(numeric.events, numeric.header);
  const firstTurn = deriveRoyCodexPerformance(numeric.events.filter(event => event.seq <= 51), numeric.header, 0, evidenceForEvent);
  assert.equal(firstTurn.statistical.state, 'available'); assert.equal(firstTurn.statistical.outputTokens, 1982);
  assert.equal(firstTurn.statistical.observedDurationMs, 28734); assert.equal(formatDshStatisticalRate(firstTurn.statistical.tokensPerSecond), '69');
  assert.equal(completed.statistical.state, 'available'); assert.equal(completed.statistical.outputTokens, 1237);
  assert.equal(completed.statistical.observedDurationMs, 37564); assert.equal(completed.statistical.tokensPerSecond, 1237 / (37564 / 1000));
  assert.equal(formatDshStatisticalRate(completed.statistical.tokensPerSecond), '33');
  assert.equal(noFirstTime.statistical.state, 'unknown'); assert.equal(noFirstTime.statistical.reason, 'missing-first-token-time');
  assert.equal(completed.reference.state, 'available'); assert.equal(completed.reference.tokens, 925);
  assert.equal(completed.reference.durationMs, 43759, 'the denominator ends at step/end, not final assistant/message');
  assert.deepEqual(completed.coverage, { matchedSteps: 1, timedSteps: 1, knownOutputSteps: 1 });
  assert.equal(pending.reference.state, 'unknown'); assert.equal(pending.reference.reason, 'pending');
  const f = fixture(locale, completed.route, completed); const { ctx, slots } = registryContext();
  const id = numeric.header.id;
  const modelSelection = store({ next: completed.route, lastUsed: completed.route });
  f.projections.modelSelection = modelSelection;
  const catalog = { store: store({ status: 'loading', value: null, error: null }), reasoningFor: () => undefined };
  const directory = new officialModels.ModelDirectory({}, id, () => false, catalog, modelSelection, () => false, () => {});
  ctx.modelDirectories.directoryFor = sessionId => { assert.equal(sessionId, id); return directory; };
  ctx.locale.bind = namespace => namespace === 'chat' ? f.props.t : f.props.royStatsLabel;
  const capturedProjectionKeys = [];
  const session = Object.assign(store({}), { projections: { faceOf: key => {
    capturedProjectionKeys.push(key); assert.ok(f.projections[key], `unexpected projection source ${key}`); return f.projections[key];
  } } });
  const retention = store({ retainedBy: { mainView: 1 } });
  const binding = { sessionId: id, ctx, session };
  const sessions = { list: store({ phase: 'ready', ids: [id], byId: { [id]: { id, running: false, retainedBy: { mainView: 1 } } } }),
    binding: sessionId => sessionId === id ? binding : undefined, retainInfo: () => retention };
  ctx.remote = { $on: () => () => {} };
  const uiSession = new officialSession.UiSession(ctx, sessions);
  uiSession.provide({ hooks: ['chat'], resolve: () => ({ hooks: { chat: f.chat } }) });
  slots.install(officialRegistry.__createSlotRenderer()); slots.installScope('session', uiSession.adapter);
  const localeRevision = store({ revision: 0 });
  slots.installLocale({ getSnapshot: localeRevision.getSnapshot, subscribe: localeRevision.subscribe, bind: ctx.locale.bind });
  slots.register({ name: 'root', children: { [DOCK]: { kind: 'list', scope: 'session' } } }, props => props.renderSlot(DOCK, {}, { only: 'stats' }));
  slots.register({ name: DOCK, id: 'stats', order: 0, locale: 'chat', inject: () => ({ hooks: { performanceUsage: f.mode } }) }, stock.__StatsPills);
  const plugin = installer.installCodexStats(ctx); await ticks();
  assert.equal(slots.entriesOfSlot(DOCK).find(entry => entry.options.id === 'stats').options.priority, -1);
  const rendered = render(slots.renderSlot('root', {}));
  try {
    assert.equal(directory.store.getSnapshot().current, null, 'real Directory starts unresolved, with projection already loaded');
    await act(() => catalog.store.set({ status: 'ready', error: null, value: { default: completed.route,
      groups: [{ id: completed.route.provider, models: [{ id: completed.route.model }] }], failures: [] } }));
    assert.deepEqual(directory.store.getSnapshot().current, completed.route);
    const trigger = document.querySelector('.royStats_pill');
    assert.ok(trigger, JSON.stringify({ sourceKeys: capturedProjectionKeys, current: directory.store.getSnapshot().current,
      dock: slots.entries(DOCK).map(entry => entry.options), renderedNumericText: document.body.textContent,
      containerConnected: rendered.container.isConnected, containerNumericText: rendered.container.textContent,
      baseIsBody: rendered.baseElement === document.body }));
    assert.match(trigger.textContent, /DSH 33 tok\/s/);
    assert.doesNotMatch(trigger.textContent, /21\.1|69|generation rate unknown|生成速率未知/);
    fireEvent.click(trigger);
    let panel = document.querySelector('.royStats_panel');
    assert.equal(panel.querySelector('[data-roy-stats-statistical-value]').textContent, '33 tok/s');
    assert.match(panel.querySelector('[data-roy-stats-statistical-state]').textContent, locale === 'zh' ? /1,237.*37\.564 秒/ : /1,237.*37\.564s/);
    assert.equal(panel.querySelector('[data-roy-stats-statistical-state]').dataset.royStatsStatisticalState, 'available');
    assert.match(panel.textContent, /21\.1 tok\/s/); assert.match(panel.textContent, locale === 'zh' ? /925.*43\.759 秒/ : /925.*43\.759s/);
    assert.match(panel.textContent, locale === 'zh' ? /匹配 1 步.*整步计时 1 步.*输出 1 步/ : /1 matched steps.*1 whole-step timed.*1 known/);
    assert.match(panel.textContent, locale === 'zh' ? /第 2 轮 \/ 第 1 步/ : /Turn 2 \/ step 1/);
    assert.equal(panel.querySelector('[data-roy-stats-reference-state]').dataset.royStatsReferenceState, 'available');
    assert.ok(capturedProjectionKeys.includes('royCodexPerformance')); assert.ok(capturedProjectionKeys.includes('tokenUsage'));
    assert.match(document.body.textContent, /114M/); assert.match(document.body.textContent, /93%/); assert.doesNotMatch(document.body.textContent, /548/);

    await act(() => f.projections.royCodexPerformance.set(noFirstTime));
    panel = document.querySelector('.royStats_panel');
    assert.equal(panel.querySelector('[data-roy-stats-statistical-reason]').dataset.royStatsStatisticalReason, 'statsRateReasonMissingFirst');
    assert.match(document.querySelector('.royStats_pill').textContent, locale === 'zh' ? /首段时间未记录/ : /First-fragment time not recorded/);
    assert.doesNotMatch(document.querySelector('.royStats_pill').textContent, /21\.1|33/);
    assert.match(panel.textContent, /21\.1 tok\/s/, 'end-to-end may remain in details, never promoted to statistical TPS');
    // A real lifecycle diagnostic remains specific in a v2 current-scope view.
    // Separate legacy-wire tests ensure v1 is not promoted to v2 statistics.
    const legacy = { ...completed, reference: { state: 'unknown', kind: 'end-to-end-nonreasoning', reason: 'missing-step-boundary' },
      statistical: { state: 'unknown', kind: 'dsh-observed-output', reason: 'missing-step-boundary' },
      coverage: { matchedSteps: 0, timedSteps: 0, knownOutputSteps: 0 } };
    await act(() => f.projections.royCodexPerformance.set(legacy));
    panel = document.querySelector('.royStats_panel');
    assert.equal(panel.querySelector('[data-roy-stats-reference-reason]').dataset.royStatsReferenceReason, 'statsRateReasonMissingBoundary');
    assert.match(panel.querySelector('[data-roy-stats-reference-reason]').textContent, locale === 'zh' ? /起止边界/ : /start\/completion boundaries/);
    assert.match(panel.textContent, locale === 'zh' ? /匹配 0 步.*整步计时 0 步.*输出 0 步/ : /0 matched steps.*0 whole-step timed.*0 known/);
    assert.equal(f.projections.royCodexPerformance.getSnapshot(), legacy, 'UI never rewrites the numeric wire state');
    await act(() => f.projections.royCodexPerformance.set(pending));
    panel = document.querySelector('.royStats_panel'); assert.doesNotMatch(panel.textContent, /21\.1|33 tok\/s/);
    assert.equal(panel.querySelector('[data-roy-stats-reference-reason]').dataset.royStatsReferenceReason, 'statsRateReasonPending');
    assert.match(panel.textContent, locale === 'zh' ? /本步仍在进行/ : /step is still in progress/);
    assert.match(panel.textContent, locale === 'zh' ? /匹配 0 步.*整步计时 0 步.*输出 0 步/ : /0 matched steps.*0 whole-step timed.*0 known/);
    await act(() => f.projections.royCodexPerformance.set(completed));
    assert.match(document.querySelector('.royStats_pill').textContent, /DSH 33 tok\/s/);
    assert.match(document.querySelector('.royStats_panel').textContent, /21\.1 tok\/s/);
    assert.equal(f.projections.tokenUsage.getSnapshot(), billing); assert.equal(f.projections.sessionStats.getSnapshot(), oldStats);
    fireEvent.keyDown(document, { key: 'Escape' });

    // Actual Directory consumes its durable modelSelection Source. No model RPC
    // and no manual component props/hook invocation is involved in this ABA cut.
    await act(() => { modelSelection.set({ next: B, lastUsed: B }); modelSelection.set({ next: completed.route, lastUsed: completed.route }); });
    fireEvent.click(document.querySelector('.royStats_pill'));
    panel = document.querySelector('.royStats_panel'); assert.doesNotMatch(panel.textContent, /21\.1|33 tok\/s/);
    assert.equal(panel.querySelector('[data-roy-stats-reference-reason]').dataset.royStatsReferenceReason, 'statsRateReasonSelectionChanged');
    assert.doesNotMatch(panel.textContent, locale === 'zh' ? /匹配 0 步/ : /0 matched steps/, 'redacted coverage is unknown, not a measured zero');
  } finally {
    cleanup(); plugin.dispose(); directory.dispose(); ctx.dispose();
    for (const source of [modelSelection, catalog.store, session, retention, sessions.list, ...f.allStores]) assert.equal(source.listenerCount, 0);
  }
});
