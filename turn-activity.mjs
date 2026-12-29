import { randomUUID } from 'node:crypto';
import { duration, label, observeRow, projectRows, reason, validId, windowState } from './turn-activity-rows.mjs';

const methods = new Set(['item/started', 'item/completed', 'item/commandExecution/outputDelta',
  'item/codeModeShell/outputDelta', 'item/agentMessage/delta', 'turn/started', 'turn/completed', 'thread/started', 'error']);
const childStates = new Map(Object.entries({ started:'running', interacted:'running', pendingInit:'pending', running:'running',
  interrupted:'interrupted', completed:'completed', errored:'failed', failed:'failed', shutdown:'closed', notFound:'missing' }));
const ongoing = status => status === 'running' || status === 'pending';
const fail = code => { throw Object.assign(new Error(code), { code }); };
const stale = () => fail('ACTIVITY_STALE');
const invalid = () => fail('ACTIVITY_INVALID');
const unavailable = () => fail('ACTIVITY_UNAVAILABLE');
const requireKeys = (args, ...keys) => {
  if (!args || typeof args !== 'object' || Array.isArray(args) || Object.keys(args).length !== keys.length
    || !keys.every(k => Object.hasOwn(args, k))) invalid();
};

function updateChild(child, status, message, end, elapsed) {
  const next = childStates.get(status);
  if (!next) return;
  if (ongoing(next) && !ongoing(child.status)) {
    child.start = Date.now();
    child.elapsed = child.reason = child.result = undefined;
  }
  // A parent's generic completion must not erase a more specific child error.
  if (next === 'completed' && ['failed', 'interrupted', 'missing'].includes(child.status)) return;
  child.status = next;
  if (!ongoing(next)) {
    child.elapsed = duration(elapsed) ?? child.elapsed ?? Math.max(0, (duration(end) ?? Date.now()) - child.start);
    if (next === 'completed') child.result = label(message, 512) || child.result;
    else child.reason = reason(message) || child.reason;
  }
}

function terminalIdentity(t) {
  return validId(t?.processId) && validId(t.itemId) && typeof t.command === 'string' && t.command.length <= 8192
    && typeof t.cwd === 'string' && t.cwd.length <= 4096 && (t.osPid == null || Number.isSafeInteger(t.osPid))
    ? JSON.stringify([t.processId, t.itemId, t.command, t.cwd, t.osPid]) : null;
}

function ownedTerminal(state, terminal, list) {
  if (!state.turnId || !terminalIdentity(terminal) || list.filter(t => t?.processId === terminal.processId).length !== 1
    || (terminal.threadId != null && terminal.threadId !== state.threadId)
    || (terminal.turnId != null && terminal.turnId !== state.turnId)) return false;
  return state.rows.some(r => r.lane === state.root && r.turn === state.turnId && r.type === 'commandExecution'
    && r.id === terminal.itemId && r.pid === terminal.processId);
}

/** An ephemeral projection of routed native notifications, not a second transcript.
 * DSH terminals/subagents use different owners; their IDs are never Codex handles. */
export function createTurnActivity({ adapter, runtime }) {
  const sessions = new Map();
  let disposed = false;
  const epochOf = id => adapter?.bindingEpochs?.get(id) ?? 0;
  const matches = (scope, state) => state && state.threadId === scope.threadId && state.turnId === scope.turnId
    && state.epoch === epochOf(scope.sessionId);
  function current(scope) {
    const state = sessions.get(scope.sessionId);
    if (matches(scope, state)) return state;
    const fresh = { ...windowState(), threadId: scope.threadId, turnId: scope.turnId, epoch: epochOf(scope.sessionId),
      root: {key: null, id:scope.threadId}, children:new Map(), seen:new Set(), tickets:new Map() };
    sessions.delete(scope.sessionId);
    sessions.set(scope.sessionId, fresh);
    if (sessions.size > 24) sessions.delete(sessions.keys().next().value);
    return fresh;
  }
  function liveOwner(scope, id) {
    const owner = adapter?.interactionBindingForThread?.(id);
    return owner?.sessionId === scope.sessionId && owner.rootThreadId === scope.threadId && owner.requestThreadId === id;
  }
  function trusted(scope, child) {
    // An ended turn releases the adapter's ephemeral child bindings. Retain
    // only previously verified ancestry and refuse later conflicts/rebindings.
    for (let node = child; node?.key; node = node.parent) {
      const binding = adapter?.subagentBindings?.get(node.id);
      if (adapter?.subagentBindingConflicts?.has(node.id) || adapter?.dshSessionForThread?.(node.id)
        || (binding && (binding.parentThreadId !== node.parent.id || binding.rootThreadId !== scope.threadId
          || binding.sessionId !== scope.sessionId || binding.epoch !== epochOf(scope.sessionId)))
        || (scope.active && !liveOwner(scope, node.id))) return false;
    }
    return true;
  }
  function agents(scope, state, lane, turn, item, method) {
    const sub = item.type === 'subAgentActivity';
    if (!sub && (item.type !== 'collabAgentToolCall' || item.senderThreadId !== lane.id)) return;
    const marker = JSON.stringify([lane.key, turn, item.id, sub ? item.kind : method]);
    if (state.seen.has(marker)) return;
    state.seen.add(marker);
    if (state.seen.size > 512) state.seen.delete(state.seen.values().next().value);
    const spawn = item.tool === 'spawnAgent' && item.status === 'completed';
    const targets = new Set(sub ? [item.agentThreadId] : Array.isArray(item.receiverThreadIds) ? item.receiverThreadIds.slice(0, 32) : []);
    if (!sub) for (const id of state.children.keys()) {
      if (Object.hasOwn(item.agentsStates ?? {}, id)) targets.add(id);
    }
    for (const id of targets) {
      if (!validId(id) || id === state.threadId || id === lane.id) continue;
      let child = state.children.get(id);
      if (!child && (sub || spawn)) {
        if (state.children.size >= 16) { state.truncated = true; continue; }
        // Only the adapter can confer child ownership. Never infer it from a
        // wait/send/list target, a prompt, a name or an unsolicited event.
        if (!liveOwner(scope, id)) continue;
        child = { id, key:randomUUID(), parent:lane, status:'running', start: duration(item.startedAtMs) ?? Date.now() };
        if (!trusted(scope, child)) continue;
        state.children.set(id, child);
      }
      if (!child || child.parent !== lane || !trusted(scope, child)) continue;
      if (sub) child.path = label(item.agentPath, 128) || child.path;
      const known = Object.hasOwn(item.agentsStates ?? {}, id) ? item.agentsStates[id] : null;
      updateChild(child, sub ? item.kind : known?.status, known?.message, item.completedAtMs);
    }
  }
  function onEvent(scope, message) {
    if (disposed || !methods.has(message?.method) || !validId(scope?.sessionId) || !validId(scope.threadId) || !validId(scope.turnId)) return;
    const { method, params:p = {} } = message;
    const id = p?.threadId ?? p?.thread?.id;
    const turn = p?.turnId ?? p?.turn?.id;
    if (!validId(id) || (p?.turn && p.turn.id !== turn) || (method !== 'thread/started' && !validId(turn))) return;
    const root = id === scope.threadId;
    if (root && (scope.turnId !== turn || method === 'item/agentMessage/delta')) return;
    const state = root ? current(scope) : sessions.get(scope.sessionId);
    if (!matches(scope, state)) return;
    const lane = root ? state.root : state.children.get(id);
    if (!lane || (!root && (!liveOwner(scope, id) || !trusted(scope, lane)))) return;
    if (method === 'thread/started') {
      if (!root && p.thread?.id === id && p.thread.parentThreadId === lane.parent.id) lane.name = label(p.thread.agentNickname, 96);
      return;
    }
    if (method === 'error') {
      if (!p.willRetry) {
        lane.reason = reason(p.error);
        if (!root) updateChild(lane, 'failed', p.error);
      }
      return;
    }
    if (method === 'turn/started') {
      if (!root) updateChild(lane, 'running');
      return;
    }
    const completed = method === 'turn/completed';
    if (completed || method === 'item/started' || method === 'item/completed') {
      const items = completed ? p.turn?.items : [p.item];
      if (Array.isArray(items)) {
        if (items.length > 256) state.truncated = true;
        for (const item of items.slice(-256)) {
          if (!validId(item?.id)) continue;
          const phase = completed ? 'item/completed' : method;
          agents(scope, state, lane, turn, item, phase);
          observeRow(state, lane, turn, { item }, phase);
        }
      }
      if (completed) {
        if (!root) updateChild(lane, p.turn.status, p.turn.error, undefined, p.turn.durationMs);
        else lane.reason = reason(p.turn.error) || lane.reason;
        for (const r of state.rows) if (r.lane === lane && r.turn === turn && r.status === 'running') {
          r.status = p.turn.status === 'interrupted' ? 'interrupted' : 'ended';
          r.elapsed = Math.max(0, Date.now() - r.start);
        }
      }
      return;
    }
    if (typeof p.delta === 'string' && p.delta) {
      const { itemId, processId, delta } = p;
      observeRow(state, lane, turn, { itemId, processId, delta }, method);
    }
  }

  function afterTurn(scope, outcome) {
    const state = sessions.get(scope.sessionId);
    if (!matches(scope, state)) return;
    state.tickets.clear();
    const now = Date.now();
    for (const row of state.rows) if (row.status === 'running') {
      row.status = outcome === 'aborted' ? 'interrupted' : 'ended';
      row.elapsed = Math.max(0, now - row.start);
    }
    for (const child of state.children.values()) if (ongoing(child.status)) {
      child.status = 'ended'; // no longer observing; not proof of child success
      child.elapsed = Math.max(0, now - child.start);
    }
  }

  function status(scope, includeRows = true) {
    const { sessionId, threadId, turnId } = scope;
    const state = sessions.get(sessionId);
    const available = !disposed && validId(threadId) && matches(scope, state);
    const lanes = available && includeRows ? projectRows(state, scope.active !== false) : new Map();
    const groups = available ? lanes.get(state.root) || [] : [];
    const rows = available ? state.rows.filter(r => r.lane === state.root) : [];
    const agents = [];
    if (available) for (const child of state.children.values()) {
      if (!trusted(scope, child)) continue;
      const { key, name, path, result, reason } = child;
      agents.push({ key, parent:child.parent.key, name, path, result, reason, status:child.status,
        elapsed:child.elapsed ?? Math.max(0, Date.now() - child.start), groups:lanes.get(child) || [] });
    }
    return { sessionId, threadId, turnId, groups, agents, count: rows.length,
      running: rows.filter(r => r.status === 'running').length, failed: rows.filter(r => r.status === 'failed').length,
      agentCount:agents.length, agentsRunning:agents.filter(a => ongoing(a.status)).length,
      truncated:!!(available && state.truncated), reason:available ? state.root.reason : undefined };
  }

  async function action(scope, op, args = {}) {
    if (!['activity.list', 'activity.stop', 'activity.child'].includes(op)) invalid();
    if (disposed || !validId(scope?.sessionId) || !validId(scope.threadId) || typeof scope.check !== 'function') stale();
    if (scope.check() === false) stale();
    const state = current(scope);
    function check() {
      if (disposed || sessions.get(scope.sessionId) !== state || !matches(scope, state) || scope.check() === false) stale();
    }
    if (op === 'activity.child') {
      requireKeys(args, 'key');
      const child = [...state.children.values()].find(c => c.key === args.key);
      if (!child || !trusted(scope, child) || child.reading) stale();
      child.reading = true;
      try {
        const read = async (method, params) => {
          check();
          if (!trusted(scope, child)) stale();
          let response;
          try { response = await runtime.request(method, params, {timeoutMs:10_000}); } catch { unavailable(); }
          check();
          if (!trusted(scope, child)) stale();
          return response;
        };
        const { thread } = await read('thread/read', {threadId:child.id, includeTurns:false}) ?? {};
        if (thread?.id !== child.id || thread.parentThreadId !== child.parent.id) stale();
        const page = await read('thread/items/list', {threadId:child.id, limit:40, sortDirection:'desc'});
        if (!Array.isArray(page?.data)) unavailable();
        const snapshot = windowState();
        const lane = {key:child.key}; // history cannot mutate live disclosure/group boundaries
        for (const entry of page.data.slice(0, 40).reverse()) {
          if (!validId(entry?.turnId) || !validId(entry.item?.id)) continue;
          const item = entry.item;
          observeRow(snapshot, lane, entry.turnId, {item}, item.status === 'inProgress' ? 'item/started' : 'item/completed');
        }
        return { key:child.key, name:label(thread.agentNickname, 96), groups:projectRows(snapshot).get(lane) || [],
          truncated:page.nextCursor != null || page.data.length > 40 };
      } finally { child.reading = false; }
    }
    if (state.listing) stale();
    let ticket;
    if (op === 'activity.list') requireKeys(args);
    else {
      requireKeys(args, 'key', 'confirmed');
      if (args.confirmed !== true || !validId(args.key)) invalid();
      ticket = state.tickets.get(args.key);
      if (!ticket || ticket.expires < Date.now()) stale();
    }
    state.listing = true;
    state.tickets.clear();
    try {
      let list;
      try { list = await runtime.listBackgroundTerminals(state.threadId); } catch { unavailable(); }
      check();
      if (!Array.isArray(list)) unavailable();
      if (ticket) {
        const target = list.find(t => terminalIdentity(t) === ticket.identity);
        if (!target || ticket.expires < Date.now() || !ownedTerminal(state, target, list)) stale();
        // Consume the one-shot capability, revalidate binding, and use ONLY
        // the native processId from this fresh listing, never a client value.
        check();
        // The runtime facade requires terminated:true and resolves void;
        // reject unconfirmed responses from any direct transport as well.
        let result;
        try { result = await runtime.terminateBackgroundProcesses(state.threadId, [target.processId]); }
        catch { fail('ACTIVITY_STOP_FAILED'); }
        if (result !== undefined && result?.terminated !== true) fail('ACTIVITY_STOP_FAILED');
        check();
        return { stopped:true };
      }
      const terminals = list.slice(0, 48).map(t => {
        const key = randomUUID();
        const canStop = typeof runtime.terminateBackgroundProcesses === 'function' && ownedTerminal(state, t, list);
        if (canStop) state.tickets.set(key, { identity:terminalIdentity(t), expires:Date.now() + 60_000 });
        return { key, canStop, command:label(t?.command, 512), cwd:label(t?.cwd, 256) };
      });
      return { terminals, truncated:list.length > terminals.length };
    } finally { state.listing = false; }
  }
  return { status, action, onEvent, afterTurn, forget(sessionId) { sessions.delete(sessionId); },
    dispose() { disposed = true; sessions.clear(); } };
}
