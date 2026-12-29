import test from 'node:test';
import assert from 'node:assert/strict';
import './native-peer-mocks.mjs';
const { CodexRelayControl } = await import('../codex-relay-control.mjs');
import { observeCodexTokenUsage, observeCodexCompaction } from '../codex-context-sample.mjs';

function fixture() {
  const connection = { state: 'connected', changedAt: 10 };
  const native = { id: 'native-thread', nativeSettings: { model: 'model-a' },
    turns: [{ id: 'turn-a', status: 'completed' }] };
  const binding = { threadId: native.id, bindingMode: 'native', epoch: 1 };
  const counters = n => ({ inputTokens: n, cachedInputTokens: 0, cacheWriteInputTokens: 0,
    outputTokens: 0, reasoningOutputTokens: 0, totalTokens: n });
  observeCodexTokenUsage(native, { params: { threadId: native.id, turnId: 'turn-a',
    tokenUsage: { last: counters(80000), total: counters(1600000), modelContextWindow: 1000000 } } }, connection);
  const runtime = { request() { throw Error('Context must not make a business/account RPC'); },
    isNativeRuntime: () => true, status: () => connection, getSession: id => id === native.id ? native : null };
  const adapter = { servesAgent: () => true, bindingForSession: () => binding,
    assertBindingStateDomain() {}, pendingThreads: new Set(), activeRootTurns: new Map() };
  const controls = new CodexRelayControl({ runtime, adapter, getAgent: () => undefined,
    quotaReader: { read() { throw Error('No quota requests for context'); } } });
  return { controls, runtime, adapter, connection, native, binding };
}

test('reopened native binding reads owned context without creating an Agent or fetching quota', () => {
  const f = fixture();
  const result = f.controls.contextSnapshot('session-a');
  assert.equal(result.model, 'model-a');
  assert.equal(result.hasNativeHistory, true);
  assert.equal(result.context.kind, 'measured');
  assert.equal(result.context.usedTokens, 80000);
  assert.equal(result.context.percent, 8);
});

test('reconnect and compaction never revive the previous full-context sample', () => {
  const f = fixture();
  observeCodexCompaction(f.native, { method: 'item/started', params: {
    threadId: f.native.id, turnId: 'turn-a', item: { id: 'compact', type: 'contextCompaction' } } }, f.connection);
  assert.equal(f.controls.contextSnapshot('session-a').context.kind, 'pending');
  f.connection.changedAt++;
  assert.equal(f.controls.contextSnapshot('session-a').context.kind, 'unavailable');
  assert.equal(f.controls.contextSnapshot('session-a').hasNativeHistory, true);
});

test('foreign or enhanced bindings, changed state domains and malformed identifiers fail closed', () => {
  const f = fixture();
  f.binding.bindingMode = 'enhanced';
  assert.equal(f.controls.contextSnapshot('session-a').context.kind, 'unavailable');
  f.binding.bindingMode = 'native';
  f.adapter.assertBindingStateDomain = () => { throw Error('wrong account'); };
  assert.throws(() => f.controls.contextSnapshot('session-a'));
  assert.throws(() => f.controls.contextSnapshot(''));
});

test('invalidated usage provenance cannot be revived from an otherwise retained sample', () => {
  const f = fixture();
  f.native.tokenUsageModel = null;
  assert.equal(f.controls.contextSnapshot('session-a').context.kind, 'unavailable');
  f.native.tokenUsageModel = 'model-a';
  f.native.tokenUsageConnectionAt = 9;
  assert.equal(f.controls.contextSnapshot('session-a').context.kind, 'unavailable');
});
