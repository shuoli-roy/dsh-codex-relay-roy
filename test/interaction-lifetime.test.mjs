import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { CodexSessionRuntime } from '../session-runtime.mjs';
import { handleCodexServerRequest } from '../codex-tools.js';
import { CODEX_EXECUTION_CAPABILITY, CodexRuntimeController, createCodexExecutionPlugin } from '../plugin.mjs';

function question(id = 7, params = {}, count = 1) {
  const questions = Array.from({ length: count }, (_, i) => ({ id: `q${i}`, question: 'Which?', options: ['A', 'B'] }));
  return { id, method: 'item/tool/requestUserInput', params: { threadId: 'root', turnId: 'turn', itemId: 'one', questions, ...params } };
}

function answer(call, option = 'A') {
  call.resolve({ answers: call.questions.map(({ id }) => ({ id, selected: [option] })) });
}

function fixture() {
  const replies = [], failures = [], calls = [], handlers = [], requests = [];
  const client = Object.assign(new EventEmitter(), {
    async start() {}, async close() {},
    async request(method) { return method === 'account/read' ? { account: null } : { data: [], nextCursor: null }; },
    respond: (id, result) => replies.push({ id, result }),
    respondError: (id, code, message) => failures.push({ id, code, message }),
  });
  const agent = { id: 'session' };
  const turn = new AbortController();
  const adapter = {
    agents: new Map([[agent.id, agent]]),
    mediaTurns: new Map([['root', { context: { turnId: 'turn' } }]]),
    signalForInteractionThread: () => turn.signal,
    dshSessionForInteractionThread: id => ['root', 'child'].includes(id) ? agent.id : undefined,
    captureRequestOwnership: () => ({ rootThreadId: 'root', sessionId: agent.id }),
    assertRequestOwnership() {},
  };
  const wait = input => {
    const deferred = Promise.withResolvers();
    calls.push({ ...input, ...deferred });
    return deferred.promise;
  };
  const ctx = { agents: new Map(adapter.agents), userQuestions: { ask: wait }, approval: { request: wait } };
  const notify = (method, params) => client.emit('notification', { method, params });
  const withdraw = (params = {}) => notify('serverRequest/resolved', { requestId: 7, ...params });
  const complete = (threadId, id) => notify('turn/completed', { threadId, turn: { id, status: 'completed', items: [] } });
  const send = request => client.emit('serverRequest', request);
  function listen(runtime) {
    const handle = request => {
      requests.push(request);
      handlers.push(handleCodexServerRequest(ctx, { adapter, runtime, request }));
    };
    if (runtime.subscribeRequest) runtime.subscribeRequest(handle);
    else runtime.on('request', handle);
    return runtime;
  }
  const start = () => listen(new CodexSessionRuntime({ client }));
  return { client, calls, handlers, requests, replies, failures, agent, turn, ctx, adapter, wait, send, notify, withdraw, complete, listen, start };
}

test('active facade withdraws a batch, releases a non-cooperative provider and isolates reused ids', async t => {
  const f = fixture();
  const controller = new CodexRuntimeController({ client: f.client });
  const plugin = createCodexExecutionPlugin({ controller, command: 'fixture' });
  const runtime = f.listen(plugin.activate({ capabilities: { optional() {} }, defer: fn => t.after(fn) })
    .capabilities[CODEX_EXECUTION_CAPABILITY]);
  await runtime.whenReady();
  const first = question(7, {}, 5);
  f.send(first);
  assert.deepEqual(structuredClone(f.requests[0]), first);
  assert.deepEqual(controller.current.runtime.snapshot().pendingRequests, [{ requestId: '7', method: first.method, params: first.params }]);
  f.withdraw({ threadId: 'child' });
  f.withdraw({ threadId: 'root', turnId: 'different' });
  f.withdraw({ requestId: '7' });
  assert.equal(f.calls[0].signal.aborted, false);
  f.withdraw({ threadId: 'root' });
  assert.equal(f.calls[0].signal.aborted, true);
  assert.equal(f.turn.signal.aborted, false);
  f.send(question(7, { itemId: 'two' }));
  f.withdraw({ threadId: 'root', turnId: 'turn', itemId: 'one' });
  assert.equal(f.calls[1].signal.aborted, false);
  await f.handlers[0];
  answer(f.calls[0]);
  f.send(first); // delayed replay while the same wire id is live again
  answer(f.calls[1], 'B');
  await f.handlers[1];
  assert.equal(f.calls.length, 2);
  assert.deepEqual(f.failures, []);
  assert.deepEqual(f.replies, [{ id: 7, result: { answers: { q0: { answers: ['B'] } } } }]);
  assert.equal(runtime.isReloadSafe(), true);
});

test('single claim, exact in-flight and settled replay deduplication; different item or turn still usable', async () => {
  const f = fixture(), runtime = f.start();
  const first = question();
  f.send(first);
  await handleCodexServerRequest(f.ctx, { adapter: f.adapter, runtime, request: first });
  f.send(structuredClone(first));
  answer(f.calls[0]);
  await f.handlers[0];
  f.send(structuredClone(first));
  assert.equal(f.calls.length, 1);
  f.send(question(7, { itemId: 'next' }));
  answer(f.calls[1]);
  await f.handlers[1];
  f.complete('root', 'turn');
  assert.equal(runtime.settledRequests.size, 0);
  f.adapter.mediaTurns.get('root').context.turnId = 'turn-2';
  f.send(question(7, { turnId: 'turn-2' }));
  answer(f.calls[2]);
  await f.handlers[2];
  assert.equal(f.replies.length, 3);
  assert.deepEqual(f.failures, []);
});

test('typed collisions preserve the original, conflicting live owners fail closed', async () => {
  const f = fixture(), runtime = f.start();
  f.send(question());
  f.send(question('7'));
  assert.equal(f.failures[0].id, '7');
  assert.equal(f.calls[0].signal.aborted, false);
  f.send(question(7, { threadId: 'child', turnId: 'child-turn' }));
  assert.equal(f.calls[0].signal.aborted, true);
  await f.handlers[0];
  assert.equal(f.calls.length, 1);
  assert.equal(runtime.pendingRequests.size, 0);
  assert.deepEqual(f.failures.map(failure => failure.id), ['7', 7]);
  assert.deepEqual(f.replies, []);
});

test('root and child lifetimes are distinct; optional queue hook gets the root agent and native request', async () => {
  const f = fixture(), runtime = f.start();
  f.adapter.askRelayQuestions = f.wait;
  f.ctx.userQuestions.ask = () => { throw Error('unexpected fallback'); };
  const child = question(8, { threadId: 'child', turnId: 'child-turn' });
  f.send(question());
  f.send(child);
  assert.equal(f.calls[1].agent, f.agent);
  assert.equal(f.calls[1].sessionId, f.agent.id);
  assert.equal(f.calls[1].threadId, 'child');
  assert.deepEqual(f.calls[1].request, child);
  f.complete('root', 'earlier');
  f.complete('child', 'earlier');
  assert.equal(runtime.pendingRequests.size, 2);
  f.complete('child', 'child-turn');
  assert.equal(f.calls[1].signal.aborted, true);
  assert.equal(f.calls[0].signal.aborted, false);
  f.send(question(9, { threadId: 'child', turnId: 'child-next' }));
  f.complete('root', 'turn');
  await Promise.all(f.handlers);
  assert.ok(f.calls.every(call => call.signal.aborted));
  assert.equal(runtime.pendingRequests.size, 0);
  assert.deepEqual([...f.failures, ...f.replies], []);
});

test('release, runtime disposal and transport loss immediately cancel pending waits without replies', async () => {
  for (const stop of [f => f.runtime.releaseSession('root'), f => f.runtime.close(), f => f.client.emit('exit', { code: 1 })]) {
    const f = fixture();
    f.runtime = f.start();
    f.send(question(7, { threadId: 'child', turnId: 'child-turn' }));
    const stopped = stop(f);
    assert.equal(f.calls[0].signal.aborted, true);
    assert.equal(f.runtime.pendingRequests.size, 0);
    await stopped;
    await f.handlers[0];
    assert.deepEqual([...f.failures, ...f.replies], []);
  }
});

test('native thread closure and account changes invalidate the pending card without accepting a late answer', async () => {
  for (const method of ['thread/closed', 'account/updated', 'account/login/completed']) {
    const f = fixture(), runtime = f.start();
    f.send(question());
    f.notify('thread/closed', {threadId:'elsewhere'});
    assert.equal(f.calls[0].signal.aborted, false);
    f.notify(method,{threadId:'root'});
    assert.equal(f.calls[0].signal.aborted, true);
    answer(f.calls[0]);await f.handlers[0];
    assert.equal(runtime.pendingRequests.size, 0);
    assert.equal(f.replies.length, 0);
    assert.equal(f.failures.length, method==='thread/closed'?0:1);
  }
});

test('late requests for a completed child, finished root or replaced binding never display', async () => {
  const f = fixture();
  f.start();
  f.complete('child', 'done');
  f.send(question(7, { threadId: 'child', turnId: 'done' }));
  f.adapter.captureRequestOwnership = () => ({ sessionId: 'other', rootThreadId: 'root' });
  f.send(question(8));
  f.adapter.captureRequestOwnership = () => ({ sessionId: 'session', rootThreadId: 'root' });
  f.complete('root', 'turn');
  f.send(question(9, { threadId: 'child', turnId: 'active' }));
  await Promise.all(f.handlers);
  assert.equal(f.calls.length, 0);
  assert.equal(f.failures.length, 3);
  assert.ok(f.failures.every(failure => /expired/i.test(failure.message)));
});

test('user dismissal in a later batch discards earlier answers and never shows the next batch', async () => {
  const f = fixture(), runtime = f.start();
  const second = Promise.withResolvers();
  f.adapter.askRelayQuestions = input => {
    const result = f.wait(input);
    if (f.calls.length === 2) second.resolve();
    return result;
  };
  f.send(question(7, {}, 8));
  answer(f.calls[0]);
  await second.promise;
  f.calls[1].reject(Object.assign(new Error('dismissed'), { code: 'ASK_CANCELLED' }));
  await f.handlers[0];
  assert.equal(f.calls.length, 2);
  assert.equal(f.replies.length, 0);
  assert.match(f.failures[0].message, /cancelled by user/i);
  assert.equal(runtime.pendingRequests.size, 0);
});

test('turn and out-of-band source abort, user cancellation, stale owner and provider failure stay distinct and private', async () => {
  for (const [reason, expected] of [
    ['turn', /aborted/i], ['source', /aborted/i], ['ASK_ABORTED', /aborted/i], ['ASK_CANCELLED', /cancelled by user/i],
    ['stale', /expired/i], ['replaced', /expired/i], ['DELEGATED_CALLER', /expired/i], ['PROVIDER_ERROR', /provider failed/i],
  ]) {
    const f = fixture(), runtime = f.start();
    const source = new AbortController();
    f.send({ ...question(7, {}, 5), signal: source.signal });
    assert.ok(!('signal' in f.requests[0]));
    const error = Object.assign(new Error('sensitive provider text'), { code: reason });
    if (reason === 'turn') f.turn.abort(error);
    else if (reason === 'source') source.abort(error);
    else if (reason === 'stale' || reason === 'replaced') {
      if (reason === 'stale') f.adapter.assertRequestOwnership = () => { throw error; };
      else f.ctx.agents.set(f.agent.id, { id: f.agent.id });
      answer(f.calls[0]);
    } else f.calls[0].reject(error);
    await f.handlers[0];
    assert.equal(f.calls.length, 1);
    assert.deepEqual(f.replies, []);
    assert.equal(f.failures.length, 1);
    assert.match(f.failures[0].message, expected);
    assert.doesNotMatch(JSON.stringify([f.failures, runtime.diagnostics]), /sensitive provider text/);
    assert.equal(runtime.pendingRequests.size, 0);
  }
});

test('a withdrawn approval cannot grant permissions or reject a newer request', async () => {
  const f = fixture(), runtime = f.start();
  const approval = { id: 7, method: 'item/permissions/requestApproval', params: {
    threadId: 'root', turnId: 'turn', permissions: { network: { enabled: true } },
  } };
  f.send(approval);
  f.withdraw();
  f.send(question());
  f.calls[0].resolve('allowed-once');
  await f.handlers[0];
  assert.equal(runtime.pendingRequests.size, 1);
  assert.deepEqual([...f.failures, ...f.replies], []);
  answer(f.calls[1]);
  await f.handlers[1];
  assert.deepEqual(f.replies[0].result, { answers: { q0: { answers: ['A'] } } });
});

test('stale reply capabilities cannot resolve, reject, or complete a dynamic tool after id reuse', async () => {
  const f = fixture(), runtime = new CodexSessionRuntime({ client: f.client });
  const first = question();
  f.send(first);
  const { signal } = runtime.claimRequest(first);
  f.withdraw();
  f.send(question(7, { itemId: 'new' }));
  assert.deepEqual(await runtime.resolveRequest(7, { answers: {} }, signal), { resolved: false });
  runtime.rejectRequest(7, Error('private'), signal);
  runtime.respondDynamicTool(7, true, 'old result', signal);
  assert.deepEqual([...f.failures, ...f.replies], []);
  assert.deepEqual(await runtime.resolveRequest('7', { answers: { q0: ['B'] } }), { resolved: true });
  assert.equal(f.replies[0].id, 7);
});
