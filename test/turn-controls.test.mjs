import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createTurnControls } from '../turn-controls.mjs';
import { CodexSessionRuntime } from '../session-runtime.mjs';

// Deliberately offline: no Agent creation, Session log, CLI, account or HTTP.
function fixture(t) {
  const calls = [], requests = [], nextTurn = [];
  let locks = 0, maintenance = false, current = true;
  const cancel = new AbortController();
  const agent = { id: 's', status: 'running', inbox: { nextTurn }, runMaintenance(task) {
    assert.equal(this.status, 'idle'); assert.equal(maintenance, false);
    maintenance = true;
    return task(cancel.signal).finally(() => { maintenance = false; });
  } };
  const scope = { sessionId: 's', threadId: 't', turnId: 'a', agent, active: true,
    check() { if (!current) throw Object.assign(Error(), { code: 'TURN_STALE' }); } };
  const session = { id: 't', turns: [{ id: 'a', status: 'completed' }] };
  const runtime = {
    status: () => ({ state: 'connected' }), hasSession: id => id === 't', getSession: () => session,
    acquireReloadLock(reason) {
      assert.equal(reason, 'codex:manual-compact'); locks++;
      return () => { locks--; };
    },
    async request(method, params) {
      requests.push([method, params]);
      if (method === 'turn/steer') return { turnId: 'a' };
      assert.equal(method, 'thread/compact/start');
      assert.equal(locks, 1); assert.ok(maintenance);
      return {};
    },
  };
  const controller = {
    async prompt(params) {
      calls.push(params);
      nextTurn.push({ id: 'message-1', source: { kind: 'user', rpcId: params.requestId }, content: params.content });
      return { accepted: true };
    },
    async updateQueue(params) {
      calls.push(params);
      if (params.action.kind === 'edit') nextTurn[0].content = params.action.content;
      if (params.action.kind === 'remove') nextTurn.shift();
      return { accepted: true };
    },
  };
  const controls = createTurnControls({ ctx: { get: key => key === 'sessionController' ? controller : undefined }, runtime });
  t.after(() => controls.dispose());
  const status = () => controls.status(scope);
  const act = (op, args) => controls.action(scope, op, args);
  const emit = (method, p) => controls.onEvent(scope, { method, params: { threadId: 't', ...p } });
  const idle = () => { agent.status = 'idle'; scope.active = false; }; // Workbench retains the completed turnId.
  return { controls, scope, session, runtime, requests, calls, controller, nextTurn, status, act, emit, idle,
    compact: () => act('compact', { token: status().compactToken }),
    turn: (id, status = 'inProgress') => emit(status === 'inProgress' ? 'turn/started' : 'turn/completed', { turn: { id, status } }),
    item: (turnId, id = 'item', method = 'item/completed') => emit(method, { turnId, item: { type: 'contextCompaction', id } }),
    locks: () => locks, maintenance: () => maintenance, invalidate: () => { current = false; }, cancel };
}

test('Plan can be selected before first binding; native turn/start uses built-in mode with the same model, effort and input', async t => {
  const f = fixture(t);
  Object.assign(f.scope, { agent: null, threadId: null, turnId: null, active: false });
  assert.equal(f.status().mode, 'default');
  assert.equal((await f.act('mode', { mode: 'plan' })).mode, 'plan');
  assert.equal(f.controls.beforeTurn('another'), 'default');
  assert.deepEqual(f.requests, []); assert.deepEqual(f.calls, []);
  const client = new EventEmitter(), native = new CodexSessionRuntime({ client });
  const starts = [];
  client.request = async (method, params) => {
    if (method === 'thread/settings/update' || method === 'thread/backgroundTerminals/list') return {};
    assert.equal(method, 'turn/start'); starts.push(params);
    return { turn: { id: String(starts.length), status: 'completed', items: [] } };
  };
  native.sessions.set('t', { id: 't', model: 'test-model', effort: 'high', cwd: '/work', turns: [] });
  const send = () => native.sendMessage('t', { text: 'input', collaborationMode: f.controls.beforeTurn('s') });
  await send();
  f.scope.threadId = 't'; assert.equal(f.status().mode, 'plan');
  await f.act('mode', { mode: 'default' }); await send();
  assert.deepEqual(starts.map(s => s.collaborationMode), ['plan', 'default'].map(mode => ({ mode,
    settings: { model: 'test-model', reasoning_effort: 'high', developer_instructions: null } })));
  assert.deepEqual(starts[0].input, [{ type: 'text', text: 'input', text_elements: [] }]);
  assert.equal(starts[0].approvalPolicy, starts[1].approvalPolicy);
  assert.deepEqual(starts[0].sandboxPolicy, starts[1].sandboxPolicy);
});

test('plan updates replace rather than append, retain final states and never accept a stale or child turn', t => {
  const f = fixture(t); f.controls.started(f.scope);
  const plan = [{ step: 'one', status: 'completed' }, { step: 'two', status: 'inProgress' }, { step: 'three', status: 'pending' }];
  const update = p => f.emit('turn/plan/updated', { turnId: 'a', plan, explanation: 'revised', ...p });
  update({ threadId: 'child' }); update({ turnId: 'old' }); assert.equal(f.status().plan, null);
  update();
  assert.deepEqual(f.status().plan, { steps: plan, done: 1, total: 3, inProgress: 1, pending: 1, current: 'two', explanation: 'revised', ended: false });
  f.status().plan.steps[0].step = 'bad'; assert.equal(f.status().plan.steps[0].step, 'one');
  update({ plan: plan.slice(0, 1) }); assert.equal(f.status().plan.total, 1);
  f.emit('item/plan/delta', { turnId: 'a', itemId: 'plan', delta: 'partial' });
  f.emit('item/completed', { turnId: 'a', item: { id: 'plan', type: 'plan', text: 'final' } });
  assert.equal(f.status().proposal, 'final');
  f.turn('a', 'completed'); update(); assert.equal(f.status().plan.total, 1); assert.equal(f.status().plan.ended, true);
  assert.equal(f.status().canSteer, false);
  f.scope.turnId = 'b'; f.controls.started(f.scope); update(); assert.equal(f.status().plan, null); assert.equal(f.status().proposal, '');
});

test('steer is sent once to the expected native turn, not the inbox, and only acknowledged receipts survive', async t => {
  const f = fixture(t); f.controls.started(f.scope);
  const token = f.status().inputToken;
  const first = f.act('steer', { text: 'check', token });
  await assert.rejects(f.act('steer', { text: 'check', token }), { code: 'TURN_BUSY' });
  await first;
  await assert.rejects(f.act('queue', { text: 'check', token }), { code: 'TURN_STALE' });
  assert.deepEqual(f.requests, [['turn/steer', { threadId: 't', expectedTurnId: 'a', clientUserMessageId: token,
    input: [{ type: 'text', text: 'check', text_elements: [] }] }]]);
  assert.equal(f.status().receipts[0].text, 'check');
  for (const text of ['one', 'two', 'password=private']) await f.act('steer', { token: f.status().inputToken, text });
  assert.deepEqual(f.status().receipts.map(row => row.text), ['one', 'two', '•••']);
  f.runtime.request = async () => ({ turnId: 'old' });
  await assert.rejects(f.act('steer', { token: f.status().inputToken, text: 'other' }), { code: 'TURN_STEER_FAILED' });
  assert.equal(f.status().receipts.at(-1).text, '•••');
  f.scope.turnId = 'b'; f.controls.started(f.scope);
  assert.deepEqual(f.status().receipts, []); assert.deepEqual(f.calls, []);
});

test('DSH sessionController owns queue insertion, edit and removal, without a fallback or a second model send', async t => {
  const f = fixture(t);
  const token = f.status().inputToken;
  await f.act('queue', { token, text: 'later' });
  const message = { sessionId: 's', requestId: token, mode: 'queue', content: [{ type: 'text', text: 'later' }] };
  assert.deepEqual(f.calls, [message]);
  await assert.rejects(f.act('queue', { token, text: 'later' }), { code: 'TURN_STALE' });
  const [row] = f.status().queue; assert.equal(row.text, 'later');
  await f.act('edit', { token: row.token, text: 'updated' });
  await assert.rejects(f.act('remove', { token: row.token }), { code: 'TURN_STALE' });
  assert.equal(f.status().queue[0].text, 'updated');
  await f.act('remove', { token: f.status().queue[0].token });
  assert.deepEqual(f.calls.slice(1), [
    { sessionId: 's', itemId: 'message-1', action: { kind: 'edit', content: [{ type: 'text', text: 'updated' }] } },
    { sessionId: 's', itemId: 'message-1', action: { kind: 'remove' } },
  ]);
  assert.deepEqual(f.status().queue, []);
  f.controller.prompt = async () => { throw Error('private'); };
  await assert.rejects(f.act('queue', { token: f.status().inputToken, text: 'never replay' }), { message: 'TURN_QUEUE_FAILED' });
  f.idle(); assert.equal(f.status().canQueue, false); assert.deepEqual(f.requests, []);
});

test('a confirmed queue receipt outlives a turn stamp change and never reads the new turn', async t => {
  const f = fixture(t);
  let count = 0;
  f.controller.prompt = async () => { count++; f.invalidate(); return { accepted: true }; };
  const result = await f.act('queue', { token: f.status().inputToken, text: 'one only' });
  assert.deepEqual(result, { accepted: true }); assert.equal(count, 1); assert.deepEqual(f.requests, []);
});

test('only still-pending text can be edited; externally changed, claimed, mixed and non-user rows are protected', async t => {
  const f = fixture(t);
  f.nextTurn.push({ id: 'p', source: { kind: 'user' }, content: [{ type: 'text', text: 'old' }] },
    { id: 'c', source: { kind: 'context' }, content: [{ type: 'text', text: 'hidden' }] },
    { id: 'm', source: { kind: 'user' }, content: [{ type: 'image' }] });
  assert.equal(f.status().queue.length, 1);
  const old = f.status().queue[0]; f.nextTurn[0].content[0].text = 'external';
  await assert.rejects(f.act('edit', { token: old.token, text: 'stale' }), { code: 'TURN_STALE' });
  const now = f.status().queue[0]; f.nextTurn.shift();
  await assert.rejects(f.act('remove', { token: now.token }), { code: 'TURN_STALE' });
  assert.deepEqual(f.calls, []);
});

test('no arbitrary native ids, extra keys, empty or oversized messages, stale scope or forgotten nonces', async t => {
  const f = fixture(t); const token = f.status().inputToken;
  for (const [op, payload] of [['mode', { mode: 'act' }], ['mode', { mode: 'plan', foo: true }],
    ['steer', { token, text: 'x', threadId: 'other' }], ['queue', { token, text: ' ' }],
    ['edit', { token, text: 'x'.repeat(8193) }], ['compact', { token, turnId: 'y' }], ['other', {}]]) {
    await assert.rejects(f.act(op, payload), { code: 'TURN_INVALID' });
  }
  await f.act('mode', { mode: 'plan' }); f.controls.forget('s');
  assert.equal(f.status().mode, 'default');
  await assert.rejects(f.act('steer', { token, text: 'x' }), { code: 'TURN_STALE' });
  f.invalidate(); await assert.rejects(f.act('steer', { token: f.status().inputToken, text: 'x' }), { code: 'TURN_STALE' });
  assert.deepEqual(f.requests, []); assert.deepEqual(f.calls, []);
});

test('manual compact holds maintenance and reload lock across ACK, ignores unrelated or stale evidence, then settles once', async t => {
  const f = fixture(t); f.idle();
  assert.equal(f.status().compact, 'idle'); assert.deepEqual(f.requests, []);
  const token = f.status().compactToken;
  await f.compact();
  assert.equal(f.status().compact, 'pending'); assert.equal(f.locks(), 1); assert.equal(f.maintenance(), true);
  assert.throws(() => f.controls.beforeTurn('s'), { code: 'TURN_BUSY' });
  await assert.rejects(f.act('compact', { token }), { code: 'TURN_BUSY' });
  f.turn('a'); f.item('a'); f.turn('a', 'completed');
  f.emit('turn/started', { threadId: 'child', turn: { id: 'b' } }); f.item('b');
  f.turn('c'); f.item('c', 'owner', 'item/started'); f.item('c', 'other');
  f.emit('error', { turnId: 'other', willRetry: false }); f.emit('error', { turnId: 'c', willRetry: true });
  assert.equal(f.status().compact, 'pending');
  f.item('c', 'owner'); assert.equal(f.locks(), 1);
  f.turn('c', 'completed'); f.turn('c', 'failed'); await Promise.resolve();
  assert.equal(f.status().compact, 'completed'); assert.equal(f.locks(), 0); assert.equal(f.maintenance(), false);
  await assert.rejects(f.act('compact', { token }), { code: 'TURN_STALE' });
  assert.deepEqual(f.requests, [['thread/compact/start', { threadId: 't' }]]);
});

test('native compact completion can race ahead of ACK but a late RPC failure is not success', async t => {
  const f = fixture(t); f.idle();
  const ack = Promise.withResolvers(); f.runtime.request = () => ack.promise;
  await f.compact(); f.turn('new'); f.emit('thread/compacted', { turnId: 'new' }); f.turn('new', 'completed');
  assert.equal(f.status().compact, 'pending'); ack.reject(Error('credential')); await Promise.resolve();
  assert.equal(f.status().compact, 'failed'); assert.equal(f.locks(), 0);
});

test('manual compact has a deadline and does not infer success from normal turn completion, interruption or error', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const f = fixture(t); f.idle();
  await f.compact(); f.turn('b'); f.turn('b', 'completed'); assert.equal(f.status().compact, 'failed');
  await Promise.resolve(); await f.compact(); f.turn('c'); f.item('c'); f.turn('c', 'interrupted'); assert.equal(f.status().compact, 'failed');
  await Promise.resolve(); await f.compact(); f.turn('d'); f.emit('error', { turnId: 'd', willRetry: false }); assert.equal(f.status().compact, 'failed');
  await Promise.resolve(); await f.compact(); t.mock.timers.tick(120_000);
  assert.equal(f.status().compact, 'timeout'); assert.equal(f.locks(), 0);
  f.turn('late'); f.item('late'); f.turn('late', 'completed'); assert.equal(f.status().compact, 'timeout');
  assert.equal(f.requests.length, 4);
});

test('manual compact rejects missing native ownership and busy operations; disposal drains a pending lock', async t => {
  const f = fixture(t);
  await assert.rejects(f.act('compact', { token: 'x' }), { code: 'TURN_UNAVAILABLE' });
  f.idle(); f.session.turns[0].status = 'inProgress'; await assert.rejects(f.compact(), { code: 'TURN_BUSY' });
  f.session.turns.length = 0; await assert.rejects(f.compact(), { code: 'TURN_UNAVAILABLE' });
  f.session.turns.push({ status: 'completed', id: 'a' });
  f.runtime.isOperationSafe = () => false; await assert.rejects(f.compact(), { code: 'TURN_BUSY' });
  f.runtime.isOperationSafe = () => true;
  assert.deepEqual(f.requests, []);
  await f.compact(); f.cancel.abort(); assert.equal(f.locks(), 0); assert.equal(f.status().compact, 'failed');
  const other = fixture(t); other.idle(); await other.compact(); other.controls.dispose();
  assert.equal(other.locks(), 0); assert.throws(other.status, { code: 'TURN_STALE' });
});
