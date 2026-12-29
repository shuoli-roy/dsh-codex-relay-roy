import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import * as esbuild from 'esbuild-wasm';
import { JSDOM } from 'jsdom';

const root = path.resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
const dom = new JSDOM('<!doctype html><html><body><div id="composer" style="transform:translateX(0)"></div></body></html>', {
  url: 'http://localhost', pretendToBeVisual: true,
});
const previousGlobals = new Map();
for (const key of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'MutationObserver', 'navigator', 'IS_REACT_ACT_ENVIRONMENT', 'fetch']) {
  previousGlobals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
}
for (const key of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'MutationObserver']) globalThis[key] = dom.window[key];
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = require('react');
const primitives = { Tooltip: ({ children }) => children };
// Transpile only in memory: no package build, runtime install or generated artifacts.
const built = await esbuild.build({
  absWorkingDir: root,
  stdin: { contents: `export { CodexRelayControls, nativeSampleDisplaySource } from './src/client/CodexRelayControls.tsx';
    export { DshCodexContextMeter } from './src/client/DshCodexContextMeter.tsx';
    export { zh, en } from './src/client/locales.ts';`, resolveDir: root, loader: 'ts' },
  bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic', write: false,
  external: ['react', 'react-dom', 'react/jsx-runtime', '@deepseek-ai/*'],
  plugins: [{ name: 'css-test', setup(build) {
    build.onLoad({ filter: /\.module\.css$/ }, args => ({
      loader: 'js', contents: 'export default ' + fs.readFileSync(args.path + '.classes.json', 'utf8'),
    }));
  } }],
});
const loaded = { exports: {} };
vm.runInThisContext('(function(require,module,exports){' + built.outputFiles[0].text + '\n})')(
  id => id === '@deepseek-ai/dsh-client-ui-primitives' ? primitives : require(id), loaded, loaded.exports,
);
const { CodexRelayControls, DshCodexContextMeter, nativeSampleDisplaySource, zh, en } = loaded.exports;
const { render, fireEvent, waitFor, cleanup, act } = await import('@testing-library/react');
const label = (key, args = {}) => zh[key].replace(/\{(\w+)\}/g, (_, name) => String(args[name]));
const estimate = Object.freeze({ kind: 'estimated', usedTokens: 15000, contextWindow: 100000,
  percent: 15, source: 'codex-compaction-recompute' });
const measured = { kind: 'measured', usedTokens: 80000, contextWindow: 100000, percent: 80 };
const unknown = state => ({ measured: false, usedTokens: 0, contextWindow: null, percent: 0, state });

after(() => {
  cleanup();
  dom.window.close();
  for (const [key, descriptor] of previousGlobals) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  }
});

test('pure native selector preserves estimated 15K/100K as 15%, never measured zero or cumulative usage', () => {
  assert.deepEqual(nativeSampleDisplaySource(estimate), estimate);
  assert.notEqual(nativeSampleDisplaySource(estimate), estimate, 'selection decodes, never retains a mutable DTO');
  assert.equal(nativeSampleDisplaySource(estimate).measured, undefined);
  assert.deepEqual(nativeSampleDisplaySource(measured), measured);
  for (const raw of [
    { last: { inputTokens: 0, totalTokens: 15000 }, total: { inputTokens: 80000, totalTokens: 160000 }, modelContextWindow: 100000 },
    { contextWindow: 100000, pressureTokens: 15968339 },
    { contextWindow: 100000, projectedTokens: 15968339 },
    { totalTokens: 15968339, contextWindow: 100000 },
    { ...estimate, usedTokens: undefined, totalTokens: 15000 },
  ]) assert.deepEqual(nativeSampleDisplaySource(raw), unknown('unavailable'));
  assert.deepEqual(nativeSampleDisplaySource({ kind: 'pending' }), unknown('pending'));
  assert.deepEqual(nativeSampleDisplaySource({ kind: 'unavailable' }), unknown('unavailable'));
  assert.deepEqual(nativeSampleDisplaySource(undefined), unknown('checking'));
  assert.deepEqual(nativeSampleDisplaySource(undefined, 'unavailable'), unknown('unavailable'));
  assert.deepEqual(nativeSampleDisplaySource({ kind: 'unused', usedTokens: 0, contextWindow: null, percent: 0 }), unknown('unused'));
});

test('native decoder rejects fake estimate sources, invalid safe integers and inconsistent percentages', () => {
  for (const source of [undefined, null, '', 'native', 'codex-compaction-recompute ', 'CODEX-compaction-recompute']) {
    assert.deepEqual(nativeSampleDisplaySource({ ...estimate, source }), unknown('unavailable'));
  }
  for (const field of ['usedTokens', 'contextWindow']) {
    const bad = [undefined, null, -1, 1.5, '15000', NaN, Infinity, Number.MAX_SAFE_INTEGER + 1];
    if (field === 'contextWindow') bad.push(0);
    for (const value of bad) {
      assert.deepEqual(nativeSampleDisplaySource({ ...estimate, [field]: value }), unknown('unavailable'), `${field}: ${value}`);
    }
  }
  for (const percent of [undefined, null, -1, 0, 14, 14.9, 15.0001, 16, 100, 101, '15', NaN, Infinity]) {
    assert.deepEqual(nativeSampleDisplaySource({ ...estimate, percent }), unknown('unavailable'), `percent: ${percent}`);
  }
  assert.deepEqual(nativeSampleDisplaySource({ ...measured, percent: 100 }), unknown('unavailable'));
  assert.deepEqual(nativeSampleDisplaySource({ kind: 'estimated', source: estimate.source }), unknown('unavailable'));
  assert.deepEqual(nativeSampleDisplaySource({ kind: 'unused', usedTokens: 1, contextWindow: null, percent: 0 }), unknown('unavailable'));
});

test('ratio validation uses native rounded clamp without resizing used tokens', () => {
  // Match the backend's exact Math.round(used / window * 100) operation order.
  for (const [usedTokens, percent] of [[14499, 14], [14500, 14], [14501, 15], [99999, 100], [150000, 100], [Number.MAX_SAFE_INTEGER, 100]]) {
    const value = { ...estimate, usedTokens, percent };
    assert.deepEqual(nativeSampleDisplaySource(value), value);
  }
  assert.equal(zh.relayContextEstimated, '压缩后估算');
  assert.equal(zh.relayContextLastSample, '最近输入采样');
  assert.equal(en.relayContextEstimated, 'Post-compaction estimate');
});

test('real React telemetry lifecycle distinguishes estimates and unknown without resurrecting old input samples', async () => {
  let reply = measured;
  let usageRevision = 1;
  let sessionId = 'S';
  let stockPressure = { pressureTokens: 15968339 };
  let heldReply = null;
  const reads = [];
  globalThis.fetch = async (url, options) => {
    reads.push({ url, options });
    const context = reply;
    if (heldReply) await heldReply.promise;
    return { ok: true, json: async () => ({ model: 'gpt-6.1-sol', fast: { available: false, enabled: false },
      quota: { available: false }, context }) };
  };
  const directorySnapshot = { current: { provider: 'relay-codex', model: 'gpt-6.1-sol' } };
  const directory = { getSnapshot: () => directorySnapshot, subscribe: () => () => {} };
  const props = () => ({ directory, sessionId, placement: 'dock', t: label,
    useSessions: select => select({ byId: { S: { agentPreset: 'relay-codex' }, T: { agentPreset: 'relay-codex' } } }),
    // DSH billing only gates visibility and refresh. It must never fill occupancy.
    useProjection: key => key === 'contextPressure' ? stockPressure
      : key === 'tokenUsage' ? { totalTokens: 15968339, outputTokens: usageRevision } : null,
  });
  const tree = () => React.createElement(CodexRelayControls, props());
  const ui = render(tree(), { container: document.getElementById('composer') });
  const panel = () => document.querySelector('[role="dialog"]');
  const button = () => ui.getByRole('button');
  const assertSeat = () => {
    assert.equal(panel().parentElement, document.body);
    assert.equal(ui.container.contains(panel()), false);
    assert.ok(panel().hasAttribute('data-roy-relay-anchored-dialog'));
    assert.equal(button().getAttribute('aria-controls'), panel().id);
  };
  const assertUnknown = () => {
    assert.match(panel().textContent, /\?/);
    assert.match(panel().textContent, /~— \/ —/);
    assert.doesNotMatch(panel().textContent, /0%|100%|80K|15K|最近输入采样|压缩后估算/);
    assert.equal(panel().querySelector('[role="progressbar"]').getAttribute('aria-valuenow'), null);
    assert.equal(panel().querySelector('[role="progressbar"]').children.length, 0);
    assert.match(button().querySelectorAll('circle')[1].getAttribute('stroke-dasharray'), /^0 /);
    assert.equal(button().querySelector('text').textContent, '?');
    assertSeat();
  };
  const refresh = async value => {
    reply = value;
    usageRevision++;
    const expectedReads = reads.length + 1;
    ui.rerender(tree());
    await waitFor(() => assert.equal(reads.length, expectedReads));
  };
  try {
    await waitFor(() => assert.equal(button().getAttribute('aria-label'), '上下文已用 80%'));
    fireEvent.click(button());
    assert.match(panel().textContent, /80%.*~80K \/ 100K/);
    assert.doesNotMatch(panel().textContent, /最近输入采样/);
    assert.doesNotMatch(panel().textContent, /压缩后估算|15\.9M|系统|工具|消息|system|tools|messages/);
    assertSeat();

    await refresh({ kind: 'pending' });
    await waitFor(() => assert.match(button().getAttribute('aria-label'), /等待 Codex/));
    assertUnknown();

    await refresh(estimate);
    await waitFor(() => assert.equal(button().getAttribute('aria-label'), '上下文压缩后估算 ~15%'));
    assert.match(button().getAttribute('aria-description'), /已确认压缩/);
    assert.match(panel().textContent, /~15%.*~15K \/ 100K/);
    assert.match(panel().textContent, /压缩后估算/);
    assert.doesNotMatch(panel().textContent, /最近输入采样|0%|80K|15\.9M|系统|工具|消息|system|tools|messages/);
    const bar = panel().querySelector('[role="progressbar"]');
    assert.equal(bar.getAttribute('aria-valuenow'), '15');
    assert.equal(bar.getAttribute('aria-valuetext'), '上下文压缩后估算 ~15%');
    assert.equal(bar.children.length, 1, 'only native occupancy, never invented category legends');
    assert.equal(bar.firstElementChild.style.width, '15%');
    const dash = Number(button().querySelectorAll('circle')[1].getAttribute('stroke-dasharray').split(' ')[0]);
    assert.ok(Math.abs(dash - 2 * Math.PI * 5.5 * 0.15) < 1e-10);
    assertSeat();
    fireEvent.pointerDown(panel());
    assert.ok(panel(), 'inside pointer must not dismiss estimated portal');

    for (const value of [{ ...estimate, source: 'fake-source' }, { ...estimate, percent: 100 },
      { kind: 'unavailable' }, undefined]) {
      await refresh(value);
      await waitFor(() => assert.match(button().getAttribute('aria-label'), /暂无可靠/));
      assertUnknown();
    }
    fireEvent.keyDown(document, { key: 'Escape' });
    assert.equal(panel(), null);
    assert.equal(document.activeElement, button());
    fireEvent.click(button());
    assertUnknown();
    fireEvent.pointerDown(panel());
    assert.ok(panel(), 'unknown portal also keeps inside clicks');
    fireEvent.pointerDown(document.body);
    assert.equal(panel(), null);
    assert.equal(button().getAttribute('aria-expanded'), 'false');

    // An old measured response from Session S must not appear while T is loading.
    await refresh(measured);
    await waitFor(() => assert.equal(button().getAttribute('aria-label'), '上下文已用 80%'));
    let release;
    heldReply = { promise: new Promise(resolve => { release = resolve; }) };
    reply = { kind: 'unavailable' };
    sessionId = 'T';
    ui.rerender(tree());
    assert.match(button().getAttribute('aria-label'), /正在读取/);
    fireEvent.click(button());
    assertUnknown();
    await act(async () => { release(); });
    heldReply = null;
    await waitFor(() => assert.match(button().getAttribute('aria-label'), /暂无可靠/));
    assertUnknown();

    // A fresh actual native inference is labeled normally, not as an old estimate.
    await refresh({ kind: 'measured', usedTokens: 20000, contextWindow: 100000, percent: 20 });
    await waitFor(() => assert.equal(button().getAttribute('aria-label'), '上下文已用 20%'));
    assert.match(panel().textContent, /20%.*~20K \/ 100K/);
    assert.doesNotMatch(panel().textContent, /最近输入采样/);
    assert.doesNotMatch(panel().textContent, /压缩后估算|80K|15K/);

    // Preserve official capacity precedence even when a valid native estimate exists.
    await refresh(estimate);
    await waitFor(() => assert.match(button().getAttribute('aria-label'), /~15%/));
    stockPressure = { contextWindow: 872000, pressureTokens: 1600000 };
    ui.rerender(tree());
    assert.equal(ui.container.querySelector('[data-roy-codex-context-dock]'), null);
    assert.equal(panel(), null, 'removing native meter removes its portal, not the official meter');
    for (const read of reads) {
      assert.equal(read.options.method, 'GET');
      assert.match(read.url, /^\/api\/relay\/codex\/telemetry\?/);
    }
  } finally { cleanup(); }
});

test('real React direct estimate and checking/unknown displays retain the public dialog seat', () => {
  const ui = render(React.createElement(DshCodexContextMeter, { context: estimate, label }));
  try {
    fireEvent.click(ui.getByRole('button'));
    assert.match(document.querySelector('[role="dialog"]').textContent, /压缩后估算.*~15%.*~15K \/ 100K/);
    for (const state of ['checking', 'pending', 'unavailable']) {
      ui.rerender(React.createElement(DshCodexContextMeter, { context: unknown(state), label }));
      const dialog = document.querySelector('[role="dialog"]');
      assert.equal(dialog.parentElement, document.body);
      assert.match(dialog.textContent, /\?/);
      assert.doesNotMatch(dialog.textContent, /0%|100%|15K/);
      assert.equal(dialog.querySelector('[role="progressbar"]').getAttribute('aria-valuenow'), null);
      assert.match(ui.getByRole('button').querySelectorAll('circle')[1].getAttribute('stroke-dasharray'), /^0 /);
    }
    ui.rerender(React.createElement(DshCodexContextMeter, { context: unknown('unused'), label }));
    assert.match(document.querySelector('[role="dialog"]').textContent, /0%.*~0 \/ —/);
  } finally { cleanup(); }
});
