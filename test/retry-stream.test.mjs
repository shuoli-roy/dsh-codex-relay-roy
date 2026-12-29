import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { registerHooks } from 'node:module';
import { readActivityPayload } from '../codex-activity-wire.mjs';
import { isRetryNotice } from '../codex-retry-notice.mjs';

// Mock only the absent official SDK. Stream/runtime/session behavior is exercised
// directly from source; no server, subprocess, files, accounts or live Turns.
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '@deepseek-ai/dsh-llm') return { url: 'mock:retry-llm', shortCircuit: true };
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url === 'mock:retry-llm') return { format: 'module', shortCircuit: true, source: `
      export class LlmAdapter {} export class LlmError extends Error {}
      export const ToolCallId = x => x;
      export const createMessage = x => x;
      export const createToolResultMessage = x => ({role:'tool', ...x});` };
    return next(url, context);
  },
});
const { CodexDshAdapter } = await import('../codex-adapter.js');
hooks.deregister();

function fixture() {
  const runtime = new EventEmitter();
  const sent = new Map();
  runtime.listModels = () => [];
  runtime.isNativeRuntime = () => true;
  runtime.status = () => ({ state: 'connected' });
  runtime.whenReady = async () => {};
  runtime.hasSession = () => true;
  runtime.patchSession = () => {};
  runtime.resumeSession = async () => {};
  runtime.createSession = async () => ({ id: 'aux' });
  runtime.releaseSession = async id => { runtime.released = id; };
  runtime.interruptTurn = async (thread, turn) => { runtime.interrupted = [thread, turn]; };
  runtime.sendMessage = async thread => { sent.get(thread)?.(); return { id: `turn-${thread}` }; };
  const diagnostics = [];
  const adapter = new CodexDshAdapter({ runtime, logger: { warn: (...x) => diagnostics.push(x), error: (...x) => diagnostics.push(x) } });
  const sessions = new Map();
  for (const id of ['a', 'b']) {
    const session = { header: { cwd: 'mock-workspace', agentPreset: 'relay-codex' }, events: [],
      append(type, data) { this.events.push({ type, data }); } };
    sessions.set(id, session);
    adapter.agents.set(id, { id, session });
    adapter.links.set(id, `root-${id}`);
  }
  const options = (id, extra = {}) => ({ sessionId: id, model: 'mock', messages: [{ role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: 'input' }] }], ...extra });
  const ready = thread => new Promise(resolve => sent.set(thread, resolve));
  const emit = (method, thread, params = {}) => runtime.emit('activity', { method, params: { threadId: thread, turnId: `turn-${thread}`, ...params } });
  const done = (thread, status = 'completed') => emit('turn/completed', thread, { turn: { id: `turn-${thread}`, status, items: [] } });
  return { runtime, adapter, sessions, diagnostics, options, ready, emit, done };
}
const collect = async stream => { const chunks = []; for await (const chunk of stream) chunks.push(chunk); return chunks; };
const calls = session => session.events.filter(x => x.type === 'tool/call');
const results = session => session.events.filter(x => x.type === 'tool/result');

 test('two concurrent roots plus auxiliary isolate retries, coalesce duplicates and preserve prose', async () => {
  const f = fixture();
  const readiness = Promise.all(['root-a', 'root-b', 'aux'].map(f.ready));
  const streams = [collect(f.adapter.stream(f.options('a'))), collect(f.adapter.stream(f.options('b'))),
    collect(f.adapter.stream(f.options('a', { purpose: 'title' })))];
  await readiness;
  f.emit('error', undefined, { willRetry: true, error: { message: 'https://secret.invalid/account?token=SECRET' } });
  f.emit('warning', 'root-a', { turnId: undefined, willRetry: true });
  f.emit('error', 'root-a', { turnId: 'foreign-turn', willRetry: true });
  f.emit('error', 'foreign-root', { willRetry: true });
  f.emit('error', 'root-a', { thread: { id: 'foreign-root' }, willRetry: true });
  f.emit('warning', 'root-a', { turn: { id: 'foreign-turn' }, willRetry: true });
  for (let i = 0; i < 20; i++) f.emit('error', 'root-a', { willRetry: true, error: { message: 'SECRET' } });
  f.emit('warning', 'root-b', { message: 'stream disconnected, retrying 2/5 https://secret.invalid' });
  f.emit('error', 'aux', { willRetry: true });
  for (const thread of ['root-a', 'root-b', 'aux']) {
    f.emit('item/agentMessage/delta', thread, { itemId: 'body', delta: `original-${thread}` });
    f.done(thread);
  }
  const chunks = await Promise.all(streams);
  for (const [index, id] of ['a', 'b'].entries()) {
    const session = f.sessions.get(id);
    assert.equal(calls(session).length, 1);
    assert.equal(results(session).length, 1);
    const payload = readActivityPayload(JSON.parse(calls(session)[0].data.arguments));
    assert.equal(payload.activity.type, 'networkRetry');
    assert.equal(payload.threadId, `root-${id}`);
    assert.equal(payload.turnId, `turn-root-${id}`);
    assert.match(payload.itemId, new RegExp(`"${id}"`));
    assert.equal(results(session)[0].data.meta.codexActivity.activity.status, 'completed');
    assert.equal(chunks[index].filter(x => x.type === 'text-delta').map(x => x.text).join(''), `original-root-${id}`);
    assert.ok(!session.events.some(x => x.type === 'llm/retry'));
  }
  assert.equal(chunks[2].filter(x => x.type === 'text-delta').map(x => x.text).join(''), 'original-aux');
  assert.equal(f.runtime.released, 'aux');
  assert.equal(f.runtime.listenerCount('activity'), 0);
  assert.doesNotMatch(JSON.stringify([...f.sessions.values(), f.diagnostics]), /SECRET|secret\.invalid/);
  assert.ok(f.diagnostics.some(x => x[0].includes('missing ownership')));
});

for (const outcome of ['failed', 'abort', 'return', 'throw']) test(`retry activity settles on ${outcome}`, async () => {
  const f = fixture();
  const controller = new AbortController();
  const ready = f.ready('root-a');
  const stream = f.adapter.stream(f.options('a', { signal: controller.signal }));
  const first = stream.next();
  await ready;
  f.emit('error', 'root-a', { willRetry: true });
  f.emit('item/agentMessage/delta', 'root-a', { itemId: 'body', delta: 'unchanged' });
  await first; // The retry was projected before the first model text block.
  if (outcome === 'return') await stream.return();
  else if (outcome === 'throw') await assert.rejects(stream.throw(new Error('mock disconnect')), /mock disconnect/);
  else {
    if (outcome === 'abort') controller.abort();
    else f.done('root-a', 'failed');
    await collect(stream);
  }
  assert.equal(calls(f.sessions.get('a')).length, 1);
  assert.equal(results(f.sessions.get('a')).length, 1);
  assert.equal(results(f.sessions.get('a'))[0].data.meta.codexActivity.activity.status, 'error');
  assert.equal(f.runtime.listenerCount('activity'), 0);
  if (outcome === 'abort') assert.deepEqual(f.runtime.interrupted, ['root-a', 'turn-root-a']);
});

test('ordinary disconnect and terminal errors never claim retry', async () => {
  const f = fixture(); const ready = f.ready('root-a');
  const stream = collect(f.adapter.stream(f.options('a'))); await ready;
  f.emit('error', 'root-a', { error: { message: 'stream disconnected before completion' } });
  f.emit('warning', 'root-a', { willRetry: false, message: 'retrying' });
  f.emit('error', 'root-a', { message: 'retryable failure' });
  f.done('root-a', 'failed'); await stream;
  assert.equal(calls(f.sessions.get('a')).length, 0);
});

test('only error/warning with affirmative retry evidence qualifies', () => {
  for (const message of [
    { method: 'error', params: { willRetry: 'true' } },
    { method: 'error', params: { message: 'not retrying' } },
    { method: 'item/agentMessage/delta', params: { willRetry: true, delta: 'retrying' } },
    { method: 'error', params: { message: 'retry limit exceeded' } },
  ]) assert.equal(isRetryNotice(message), false);
  assert.equal(isRetryNotice({ method: 'warning', params: { warning: { willRetry: true } } }), true);
});
