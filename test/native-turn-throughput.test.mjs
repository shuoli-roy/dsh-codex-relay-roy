import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import './native-peer-mocks.mjs';
import { CodexSessionRuntime } from '../session-runtime.mjs';
import { CodexRelayControl } from '../codex-relay-control.mjs';
import { createCodexRelayControlHandler } from '../codex-relay-control-route.js';

const counters = (outputTokens, reasoningOutputTokens = 0) => ({ inputTokens: 100,
  cachedInputTokens: 0, cacheWriteInputTokens: 0, outputTokens, reasoningOutputTokens,
  totalTokens: 100 + outputTokens });
async function fixture({ resumed = false } = {}) {
  const client = new EventEmitter();
  client.request = async method => {
    assert.equal(method, 'thread/start', 'no account, quota or inference requests');
    return { thread: { id: 'root', turns: [] }, model: 'model-a' };
  };
  const runtime = new CodexSessionRuntime({ client, cwd: '/fixture' });
  runtime.connectionStatus = { state: 'connected', changedAt: 10 };
  runtime.isNativeRuntime = () => true;
  runtime.request = () => { throw Error('No business RPC from telemetry'); };
  if (resumed) runtime.upsertThread({ id: 'root', turns: [{ id: 'historical', status: 'completed', items: [] }] }, {});
  else await runtime.createSession({ model: 'model-a' });
  const native = runtime.sessions.get('root'); native.nativeSettings = { model: 'model-a' };
  const binding = { threadId: 'root', bindingMode: 'native', epoch: 1 };
  const adapter = { servesAgent: () => true, bindingForSession: () => binding, assertBindingStateDomain() {} };
  const control = new CodexRelayControl({ runtime, adapter, getAgent: () => undefined,
    quotaReader: { read() { throw Error('No quota RPC'); } } });
  const emit = (method, params) => runtime.handleNotification({ method, params: { threadId: 'root', ...params } });
  const start = id => emit('turn/started', { turn: { id, status: 'inProgress', items: [] } });
  const usage = (id, total, last = total, extra = {}) => emit('thread/tokenUsage/updated', {
    turnId: id, tokenUsage: { total: counters(total), last: counters(last), modelContextWindow: 100000, ...extra } });
  const done = (id, durationMs = 2000, status = 'completed') => emit('turn/completed', { turn: { id, status, durationMs, items: [] } });
  const read = () => control.performanceSnapshot('S').throughput;
  return { runtime, native, control, binding, adapter, emit, start, usage, done, read };
}

test('native turn throughput uses cumulative output delta and official duration, includes reasoning and tools', async () => {
  const f = await fixture(); f.start('one');
  f.usage('one', 200); f.usage('one', 300, 100, { total: counters(300, 100), last: counters(100, 100) });
  f.emit('item/started', { turnId: 'one', item: { id: 'tool', type: 'commandExecution' } });
  f.emit('item/completed', { turnId: 'one', item: { id: 'tool', type: 'commandExecution', durationMs: 999999 } });
  f.usage('one', 400, 100, { total: counters(400, 150), last: counters(100, 50) });
  f.done('one', 8000);
  assert.deepEqual(f.read(), { state: 'available', outputTokens: 400, durationMs: 8000, tokensPerSecond: 50 });
  f.start('two'); assert.equal(f.read().state, 'pending');
  f.usage('two', 600, 200, { total: counters(600, 150) }); f.done('two', 2000);
  assert.equal(f.read().outputTokens, 200); assert.equal(f.read().tokensPerSecond, 100);
});

test('resumed threads without a baseline stay unknown, then a fully observed next turn is measurable', async () => {
  const f = await fixture({ resumed: true }); f.start('one'); f.usage('one', 100000, 100); f.done('one');
  assert.equal(f.read().state, 'unknown'); assert.equal(f.read().reason, 'missing-baseline');
  f.start('two'); f.usage('two', 100300, 300); f.done('two', 3000);
  assert.equal(f.read().tokensPerSecond, 100);
});

test('duplicates and child/old-turn usage cannot inflate a current native turn', async () => {
  const f = await fixture(); f.start('one'); f.usage('one', 100); f.usage('one', 100);
  f.emit('thread/tokenUsage/updated', { threadId: 'child', turnId: 'one', tokenUsage: { total: counters(99999), last: counters(99999) } });
  f.usage('foreign', 99999); f.done('one', 1000);
  assert.equal(f.read().tokensPerSecond, 100);
  f.start('two'); f.usage('two', 200, 100); f.done('two', 1000);
  f.done('one', 1); f.usage('one', 99999);
  assert.equal(f.read().tokensPerSecond, 100);
});

test('missing, invalid, rolled-back or partial native measurements never borrow DSH timing or last-call tokens', async () => {
  for (const duration of [undefined, null, 0, -1, 0.5, Infinity]) {
    const f = await fixture(); f.start('one'); f.usage('one', 100);
    f.emit('turn/completed', { turn: { id: 'one', status: 'completed', durationMs: duration, items: [] } });
    assert.equal(f.read().state, 'unknown');
  }
  const f = await fixture(); f.start('one'); f.usage('one', 100); f.usage('one', 50); f.usage('one', 200); f.done('one');
  assert.equal(f.read().state, 'unknown');
  const g = await fixture(); g.start('one'); g.done('one'); assert.equal(g.read().state, 'unknown');
  const z = await fixture(); z.start('one'); z.usage('one', 0); z.done('one'); assert.equal(z.read().tokensPerSecond, 0);
});

test('disconnect, account switch, model ABA, interrupted turns and foreign bindings invalidate ownership', async () => {
  for (const change of [
    f => { f.runtime.connectionStatus = { state: 'connected', changedAt: 20 }; },
    f => { f.runtime.recordNativeSettings(f.native, { model: 'model-b' }); f.runtime.recordNativeSettings(f.native, { model: 'model-a' }); },
    f => { f.binding.bindingMode = 'enhanced'; },
    f => { f.done('one', 2000, 'interrupted'); },
  ]) {
    const f = await fixture(); f.start('one'); f.usage('one', 100); f.done('one');
    assert.equal(f.read().state, 'available'); change(f); assert.equal(f.read().state, 'unknown');
  }
  const f = await fixture(); f.start('one'); f.usage('one', 100); f.done('one');
  f.runtime.scheduleCatalogRefresh = () => {};
  f.emit('account/updated', {}); assert.equal(f.read().state, 'unknown');
});

test('read-only performance GET survives Agent unmount without quota or account queries', async () => {
  const f = await fixture(); f.start('one'); f.usage('one', 3457); f.done('one', 73934);
  const handler = createCodexRelayControlHandler(f.control);
  let status, body;
  await handler({ method: 'GET', url: '/api/relay/codex/telemetry?view=performance&sessionId=S',
    socket: { remoteAddress: '127.0.0.1' }, headers: { host: 'localhost' } },
  { writeHead(code) { status = code; }, end(value) { body = JSON.parse(value); }, setHeader() {} });
  assert.equal(status, 200); assert.equal(body.model, 'model-a');
  assert.equal(body.throughput.tokensPerSecond, 3457 / (73934 / 1000));
});

test('reconnection before the first turn cannot assume the thread still has zero historical usage', async () => {
  const f = await fixture();
  f.runtime.setConnectionStatus({ state: 'connected', changedAt: 20 });
  f.start('one'); f.usage('one', 100000, 100); f.done('one');
  assert.equal(f.read().state, 'unknown');
});

test('usage received before its start event cannot become that same turn starting baseline', async () => {
  const f = await fixture({ resumed: true });
  f.runtime.ensureTurn(f.native, { id: 'one', status: 'inProgress', items: [] });
  f.usage('one', 1000, 100); f.start('one'); f.usage('one', 1200, 200); f.done('one');
  assert.equal(f.read().state, 'unknown');
});

test('late contradictory duration or output cannot retain a formerly available rate', async () => {
  const f = await fixture(); f.start('one'); f.usage('one', 100); f.done('one');
  f.done('one', 4000); assert.equal(f.read().state, 'unknown');
  const g = await fixture(); g.start('one'); g.usage('one', 100); g.done('one');
  g.usage('one', 200); assert.equal(g.read().state, 'unknown');
});
