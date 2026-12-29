// Isolated React action/prop tests only. Compile in memory; no bundle writes,
// web view, DSH runtime, model, API client, or live session is involved.
import test, { after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInThisContext } from 'node:vm';
import { JSDOM } from 'jsdom';
import { transform } from 'esbuild-wasm';

const source = readFileSync(new URL('../src/client/TurnControls.tsx', import.meta.url), 'utf8');
const { code } = await transform(source, { loader: 'tsx', jsx: 'automatic', format: 'cjs' });
const dom = new JSDOM('<!doctype html>');
for (const key of ['document', 'window', 'navigator', 'HTMLElement', 'Element', 'Node']) {
  Object.defineProperty(globalThis, key, { value: dom.window[key], configurable: true });
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const require = createRequire(import.meta.url), React = require('react');
const loaded = { exports: {} };
runInThisContext(`(function(require, module, exports){${code}\n})`)(require, loaded, loaded.exports);
const { TurnControls } = loaded.exports;
const { act, render, fireEvent, cleanup } = await import('@testing-library/react');
afterEach(cleanup); after(() => dom.window.close());

function fixture(data = {}, send = async () => ({})) {
  const calls = [];
  const props = { zh: true, sessionId: 's', run: (...args) => { calls.push(args); return send(...args); },
    data: { mode: 'default', plan: null, proposal: '', queue: [], receipts: [], compact: 'idle', ...data } };
  const element = () => React.createElement(TurnControls, props);
  const ui = render(element());
  const button = name => ui.getByRole('button', { name });
  return { ui, calls, button, click: name => act(async () => { fireEvent.click(button(name)); }),
    input: (name, value) => fireEvent.change(ui.getByRole('textbox', { name }), { target: { value } }),
    refresh(patch, extra = {}) { Object.assign(props.data, patch); Object.assign(props, extra); ui.rerender(element()); } };
}

test('selection is explicit; progress stays expanded during updates and proposed text is never markup', async () => {
  const f = fixture(); assert.equal(f.calls.length, 0);
  await f.click('计划 Plan'); assert.deepEqual(f.calls, [['mode', { mode: 'plan' }]]);
  const plan = { total: 2, done: 1, inProgress: 1, pending: 0, current: 'check', steps: [{ step: 'query', status: 'completed' }, { step: 'check', status: 'inProgress' }] };
  f.refresh({ mode: 'plan', plan, proposal: '<img src=x>' });
  assert.equal(f.button('计划 Plan').getAttribute('aria-pressed'), 'true');
  const details = f.ui.container.querySelector('details'); assert.equal(details.open, false);
  fireEvent.click(details.querySelector('summary'));
  assert.match(details.textContent, /步骤进度 1\/2.*进行中 · check/);
  f.refresh({ plan: { ...plan } }); assert.equal(details.open, true);
  assert.match(details.textContent, /进行中 1/);
  const completed = { ...plan, done: 2, inProgress: 0, ended: true, current: null,
    steps: plan.steps.map(row => ({ ...row, status: 'completed' })) };
  f.refresh({ plan: completed });
  assert.equal(details.open, false); assert.match(details.textContent, /上次步骤 2\/2/);
  fireEvent.click(details.querySelector('summary')); f.refresh({ plan: { ...completed } });
  assert.equal(details.open, true, 'polling must not override manual re-opening');
  assert.equal(f.ui.container.querySelector('img'), null); assert.equal(f.calls.length, 1);
});

test('one submit per click, transient receipt, no stale text across sessions, errors never render server detail', async () => {
  const gate = Promise.withResolvers();
  const f = fixture({ canSteer: true, canQueue: true, inputToken: 'a' }, op => op === 'steer' ? gate.promise : Promise.reject(Error('PRIVATE')));
  f.input('补充指令', 'check this'); fireEvent.click(f.button('追加到当前回合'));
  assert.equal(f.button('排到下一回合').disabled, true);
  fireEvent.click(f.button('排到下一回合'));
  await act(async () => { gate.resolve({}); });
  assert.deepEqual(f.calls, [['steer', { token: 'a', text: 'check this' }]]);
  assert.equal(f.ui.getByRole('textbox').value, '');
  f.refresh({ inputToken: 'b', receipts: [{ at: Date.now(), text: 'check this' }] });
  assert.match(f.ui.container.textContent, /已追加.*check this/);
  f.input('补充指令', 'later'); await f.click('排到下一回合');
  assert.deepEqual(f.calls[1], ['queue', { token: 'b', text: 'later' }]);
  assert.match(f.ui.getByRole('alert').textContent, /避免重复发送/);
  assert.doesNotMatch(f.ui.container.textContent, /PRIVATE/);
  assert.equal(f.ui.getByRole('textbox').value, 'later');
  f.refresh({ receipts: [] }, { sessionId: 'another' }); assert.equal(f.ui.getByRole('textbox').value, '');
});

test('queued edits are local until saved; remove uses only the current occurrence token', async () => {
  const f = fixture({ queue: [{ text: 'start', token: 'row1' }] });
  await f.click('编辑'); f.input('编辑排队消息', 'change'); await f.click('取消');
  assert.deepEqual(f.calls, []);
  await f.click('编辑'); f.input('编辑排队消息', 'change'); await f.click('保存');
  f.refresh({ queue: [{ text: 'change', token: 'row2' }] }); await f.click('移除');
  assert.equal(f.calls.length, 1); await f.click('确认移除');
  assert.deepEqual(f.calls, [['edit', { text: 'change', token: 'row1' }], ['remove', { token: 'row2' }]]);
});

test('drafts survive a turn change and queue claim as copy-only text, never as a fresh instruction', async () => {
  const f = fixture({ canSteer: true, inputToken: 'a', queue: [{ text: 'first', token: 'item' }] });
  f.input('补充指令', 'previous turn');
  await f.click('编辑'); f.input('编辑排队消息', 'unsaved edit');
  f.refresh({ inputToken: 'b', queue: [] });
  const drafts = f.ui.getAllByRole('textbox', { name: '旧草稿' });
  assert.deepEqual(drafts.map(el => el.value), ['previous turn', 'unsaved edit']);
  assert.ok(drafts.every(el => el.readOnly)); assert.equal(f.ui.queryByText('保存'), null);
  assert.equal(f.ui.queryByText('追加到当前回合'), null);
  fireEvent.click(f.ui.getAllByText('清除草稿')[0]); await f.click('清除草稿');
  assert.equal(f.ui.getByRole('textbox').value, ''); assert.deepEqual(f.calls, []);
});

test('compaction requires explicit confirmation of the current token; completion, failure and timeout do not resubmit', async () => {
  const f = fixture({ canCompact: true, compactToken: 'a' });
  await f.click('压缩上下文'); await f.click('取消'); await f.click('压缩上下文');
  f.refresh({ compactToken: 'b' }); assert.equal(f.ui.queryByText('确认压缩'), null);
  assert.deepEqual(f.calls, []); await f.click('压缩上下文'); await f.click('确认压缩');
  f.refresh({ compact: 'pending', compactToken: null, canCompact: false });
  assert.equal(f.button('压缩上下文').disabled, true); assert.match(f.ui.container.textContent, /等待 Codex 确认/);
  f.refresh({ compact: 'completed' }); assert.match(f.ui.container.textContent, /已完成压缩/);
  f.refresh({ compact: 'failed' }); assert.match(f.ui.container.textContent, /压缩失败/);
  f.refresh({ compact: 'timeout' }, { zh: false }); assert.match(f.ui.container.textContent, /Timed out/);
  assert.deepEqual(f.calls, [['compact', { token: 'b' }]]);
});
