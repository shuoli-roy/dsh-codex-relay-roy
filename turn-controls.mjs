import { randomUUID } from 'node:crypto';

const MAX_TEXT = 8192;
const MAX_ROWS = 16;
const COMPACT_MS = 120_000;
const isId = value => typeof value === 'string' && value.length > 0;
const limit = (value, length) => typeof value === 'string' ? value.slice(0, length) : '';

function fail(code) {
  throw Object.assign(new Error(code), { code });
}

function readText(text) {
  if (typeof text !== 'string' || !text.trim() || text.length > MAX_TEXT || text.includes('\0')) fail('TURN_INVALID');
  return text;
}

// A delivery receipt is a short-lived UI hint, not a second copy of the
// conversation. Omit the whole preview when it resembles a credential.
function receipt(text) {
  const sensitive = /(?:\b(?:bearer|authorization|cookie|password|passwd|secret|token|api[_-]?key|sk-[a-z\d_-]{8,})\b|-----BEGIN |[a-z\d_+\/=.-]{40}|密码|密钥|令牌)/i;
  return { at: Date.now(), text: sensitive.test(text) ? '•••' : text.length > 512 ? `${text.slice(0, 512)}…` : text };
}

function readPlan({ plan, explanation }) {
  if (!Array.isArray(plan) || !plan.length) return null;
  const steps = [];
  let done = 0, total = 0, inProgress = 0, current = null;
  for (const row of plan) {
    if (typeof row?.step !== 'string' || !['completed', 'inProgress', 'pending'].includes(row.status)) continue;
    const step = limit(row.step, 512);
    total++;
    if (row.status === 'completed') done++;
    if (row.status === 'inProgress') { inProgress++; current ??= step; }
    if (steps.length < 64) steps.push({ step, status: row.status });
  }
  return total ? { done, total, inProgress, pending: total - done - inProgress, current, steps,
    explanation: limit(explanation, 1024) || null, ended: false } : null;
}

// The Host's durable inbox remains the only queue. Keep just enough identity
// to reject a stale edit after QueueDock changed or claimed the same row.
function queueRows(state, agent) {
  const inbox = agent?.inbox?.nextTurn;
  const rows = new Map();
  if (Array.isArray(inbox)) {
    for (const message of inbox) {
      if (rows.size >= MAX_ROWS) break;
      if (!isId(message?.id) || message.source?.kind !== 'user' || !Array.isArray(message.content)
        || !message.content.every(block => block?.type === 'text' && typeof block.text === 'string')) continue;
      const text = message.content.map(block => block.text).join('');
      if (!text || text.length > MAX_TEXT) continue; // mixed media and large prompts stay with QueueDock
      const old = state.rows.get(message.id);
      rows.set(message.id, old?.text === text ? old : { token: randomUUID(), text });
    }
  }
  state.rows = rows;
  return Array.from(rows.values(), row => ({ ...row }));
}

function newState(threadId) {
  return { threadId, mode: 'default', turnId: null, ended: false, plan: null, proposal: '',
    receipts: [], rows: new Map(), inputToken: null, inputTurn: null, compactToken: null,
    busy: false, manual: null, compact: 'idle' };
}

// The compact RPC acknowledges admission with {}, not completion or even a
// turn ID. Only the fresh native turn and its own compaction evidence count.
function observeCompact(job, method, params) {
  const turn = params.turn;
  if (method === 'turn/started' && !job.turnId && isId(turn?.id) && !job.previous.has(turn.id)) {
    job.turnId = turn.id;
  }
  if (!job.turnId || (params.turnId ?? turn?.id) !== job.turnId) return;
  if (method === 'error' && params.willRetry === false) return job.finish('failed');
  if (method === 'thread/compacted') job.confirmed = true;
  if (params.item?.type === 'contextCompaction' && isId(params.item.id)) {
    if (method === 'item/started') job.itemId ??= params.item.id;
    if (method === 'item/completed' && (!job.itemId || job.itemId === params.item.id)) job.confirmed = true;
  }
  if (method === 'turn/completed' && turn?.id === job.turnId) {
    if (turn.status !== 'completed' || turn.error || !job.confirmed) return job.finish('failed');
    job.completed = true;
    if (job.accepted) job.finish('completed');
  }
}

export function createTurnControls({ ctx, runtime }) {
  const states = new Map();
  let disposed = false;

  function forget(sessionId) {
    const state = states.get(sessionId);
    states.delete(sessionId);
    state?.manual?.finish('failed');
  }

  function getState(scope) {
    if (disposed || !isId(scope.sessionId)) fail('TURN_STALE');
    const threadId = scope.threadId ?? null;
    let state = states.get(scope.sessionId);
    // A first binding inherits a preselected Plan mode, never the other way
    // around. No cached text, nonces or progress survive a thread replacement.
    if (state?.threadId && state.threadId !== threadId) {
      forget(scope.sessionId);
      state = undefined;
    }
    if (!state) {
      state = newState(threadId);
      states.set(scope.sessionId, state);
    }
    state.threadId = threadId;
    return state;
  }

  function beforeTurn(sessionId) {
    if (disposed) fail('TURN_STALE');
    const state = states.get(sessionId);
    if (state?.manual) fail('TURN_BUSY');
    if (state) state.compactToken = null;
    return state?.mode ?? 'default';
  }

  function ready(scope) {
    return isId(scope.threadId) && scope.agent?.id === scope.sessionId
      && runtime.status?.()?.state === 'connected' && runtime.hasSession?.(scope.threadId) === true
      && typeof runtime.request === 'function';
  }

  function status(scope) {
    const state = getState(scope);
    const { agent, active, turnId } = scope;
    const native = ready(scope);
    const running = active === true && agent?.status === 'running' && isId(turnId)
      && !(state.turnId === turnId && state.ended);
    const controller = ctx?.get?.('sessionController');
    const canSteer = native && running && !state.busy && !state.manual;
    const canQueue = canSteer && typeof controller?.prompt === 'function' && Array.isArray(agent.inbox?.nextTurn);
    const canCompact = native && !active && agent.status === 'idle' && !state.manual && !state.busy
      && typeof agent.runMaintenance === 'function' && typeof runtime.acquireReloadLock === 'function';
    if (!canSteer || state.inputTurn !== turnId) state.inputToken = null;
    state.inputTurn = turnId;
    if (canSteer) state.inputToken ??= randomUUID();
    if (canCompact) state.compactToken ??= randomUUID();
    else state.compactToken = null;
    const queue = queueRows(state, agent?.id === scope.sessionId && typeof controller?.updateQueue === 'function' ? agent : null);
    const showPlan = !turnId || state.turnId === turnId;
    state.receipts = state.receipts.filter(row => Date.now() - row.at < 600_000);
    return { mode: state.mode, receipts: showPlan ? structuredClone(state.receipts) : [],
      plan: showPlan && state.plan ? structuredClone(state.plan) : null,
      proposal: showPlan ? state.proposal : '', compact: state.compact, canCompact, canSteer, canQueue,
      queue, inputToken: state.inputToken, compactToken: state.compactToken, busy: state.busy };
  }

  function check(scope) {
    if (disposed || scope.signal?.aborted || scope.check() === false) fail('TURN_STALE');
  }

  function startCompact(scope, state) {
    const { threadId, agent } = scope;
    const session = runtime.getSession?.(threadId);
    if (session?.id !== threadId || !Array.isArray(session.turns) || !session.turns.length) fail('TURN_UNAVAILABLE');
    if (session.turns.some(turn => turn.status === 'inProgress') || session.status?.type === 'active'
      || agent.inbox?.nextTurn?.length || runtime.isReloadSafe?.() === false
      || runtime.isOperationSafe?.() === false) fail('TURN_BUSY');
    const previous = new Set(session.turns.map(turn => turn.id));
    const completion = Promise.withResolvers();
    let release, timer, signal;
    const abort = () => job.finish('failed');
    const job = {
      previous,
      finish(result) {
        if (state.manual !== job) return;
        state.manual = null;
        state.compact = result;
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
        try { release?.(); } finally { completion.resolve(); }
      },
    };
    state.manual = job;
    state.compact = 'pending';
    state.compactToken = null;
    try {
      release = runtime.acquireReloadLock('codex:manual-compact');
      // rc.5 atomically claims idle here. New composer inputs wait in DSH,
      // not a second Relay buffer. Do not tie this lifetime to a panel mount.
      const maintenance = agent.runMaintenance(cancel => {
        signal = cancel;
        signal.throwIfAborted();
        check(scope);
        if (state.manual !== job || !ready(scope)) fail('TURN_STALE');
        signal.addEventListener('abort', abort, { once: true });
        timer = setTimeout(() => job.finish('timeout'), COMPACT_MS);
        timer.unref?.();
        Promise.resolve(runtime.request('thread/compact/start', { threadId }, { timeoutMs: COMPACT_MS }))
          .then(reply => {
            if (!reply || typeof reply !== 'object' || Array.isArray(reply)) return job.finish('failed');
            job.accepted = true;
            if (job.completed) job.finish('completed');
          }, error => job.finish(/timed out/i.test(error?.message ?? '') ? 'timeout' : 'failed'));
        return completion.promise;
      });
      maintenance.catch(abort);
    } catch {
      abort();
      fail('TURN_COMPACT_FAILED');
    }
  }

  async function action(scope, op, args = {}) {
    check(scope);
    if (!args || typeof args !== 'object' || Array.isArray(args)) fail('TURN_INVALID');
    const keys = op === 'mode' ? ['mode'] : ['compact', 'remove'].includes(op) ? ['token'] : ['text', 'token'];
    if (Object.keys(args).length !== keys.length || !keys.every(key => Object.hasOwn(args, key))) fail('TURN_INVALID');
    const state = getState(scope);
    if (state.busy || state.manual) fail('TURN_BUSY');
    if (op === 'mode') {
      if (args.mode !== 'default' && args.mode !== 'plan') fail('TURN_INVALID');
      state.mode = args.mode;
      return status(scope);
    }
    if (!['compact', 'steer', 'queue', 'edit', 'remove'].includes(op)) fail('TURN_INVALID');
    const view = status(scope);
    if (!isId(args.token)) fail('TURN_STALE');
    if (op === 'compact') {
      if (!view.canCompact) fail('TURN_UNAVAILABLE');
      if (args.token !== view.compactToken) fail('TURN_STALE');
      startCompact(scope, state);
      return status(scope);
    }
    const { threadId, sessionId, turnId } = scope;
    const text = op === 'remove' ? null : readText(args.text);
    const controller = ctx?.get?.('sessionController');
    let itemId;
    if (op === 'queue' || op === 'steer') {
      if (!(op === 'queue' ? view.canQueue : view.canSteer)) fail('TURN_UNAVAILABLE');
      if (args.token !== view.inputToken) fail('TURN_STALE');
      // Consume before any await, shared between both mutually exclusive routes.
      state.inputToken = null;
    } else {
      itemId = [...state.rows].find(([, row]) => row.token === args.token)?.[0];
      if (!itemId) fail('TURN_STALE');
      state.rows.delete(itemId);
    }
    check(scope);
    state.busy = true;
    try {
      if (op === 'steer') {
        const result = await runtime.request('turn/steer', { threadId, expectedTurnId: turnId,
          clientUserMessageId: args.token, input: [{ type: 'text', text, text_elements: [] }] }, { timeoutMs: 15_000 });
        if (result?.turnId !== turnId) fail('TURN_STEER_FAILED');
        if (state.turnId === turnId || state.turnId === null) {
          state.turnId = turnId;
          state.receipts = [...state.receipts.slice(-2), receipt(text)];
        }
      } else {
        const content = [{ type: 'text', text }];
        const result = op === 'queue'
          ? await controller.prompt({ sessionId, requestId: args.token, mode: 'queue', content }, scope.signal ?? new AbortController().signal)
          : await controller.updateQueue({ sessionId, itemId, action: op === 'edit' ? { kind: 'edit', content } : { kind: 'remove' } });
        if (result?.accepted !== true) fail('TURN_QUEUE_FAILED');
        // DSH can advance the turn before returning its durable receipt. Do
        // not report that as failed delivery or project an obsolete scope.
        // Workbench still checks the caller before returning this ACK.
        if (op === 'queue') return { accepted: true };
      }
    } catch {
      // Ambiguous delivery is never retried, and never falls back to a prompt.
      fail(op === 'steer' ? 'TURN_STEER_FAILED' : 'TURN_QUEUE_FAILED');
    } finally {
      state.busy = false;
    }
    check(scope);
    if (state !== states.get(sessionId)) fail('TURN_STALE');
    return status(scope);
  }

  function onEvent(scope, message) {
    const { method, params } = message ?? {};
    if (disposed || !isId(scope.threadId) || params?.threadId !== scope.threadId) return;
    const known = states.get(scope.sessionId);
    if (known?.manual && known.threadId === scope.threadId) {
      observeCompact(known.manual, method, params);
      return;
    }
    if (!['turn/started', 'turn/plan/updated', 'turn/completed', 'item/completed', 'item/plan/delta'].includes(method)) return;
    const id = params.turnId ?? params.turn?.id;
    if (!isId(id) || (scope.turnId && id !== scope.turnId)) return;
    if (!scope.active && !(method === 'turn/completed' && known?.turnId === id)) return;
    if (method === 'item/completed' && params.item?.type !== 'plan') return;
    const state = getState(scope);
    if (state.turnId !== id) {
      if (method !== 'turn/started' && scope.turnId !== id) return;
      Object.assign(state, { turnId: id, ended: false, plan: null, proposal: '', proposalId: null, receipts: [],
        inputToken: null, compactToken: null });
    }
    if (state.ended) return;
    if (method === 'turn/plan/updated') state.plan = readPlan(params);
    if (method === 'item/plan/delta' && isId(params.itemId)) {
      if (state.proposalId !== params.itemId) state.proposal = '';
      state.proposalId = params.itemId;
      state.proposal = limit(state.proposal + limit(params.delta, 16384), 16384);
    }
    if (method === 'item/completed') {
      state.proposalId = params.item.id;
      state.proposal = limit(params.item.text, 16384);
    }
    if (method === 'turn/completed') {
      state.ended = true;
      state.inputToken = null;
      if (state.plan) state.plan.ended = true;
    }
  }

  return { status, action, onEvent, beforeTurn, forget,
    started(scope) {
      onEvent(scope, { method: 'turn/started', params: { threadId: scope.threadId, turn: { id: scope.turnId } } });
    },
    afterTurn(scope) {
      const state = states.get(scope.sessionId);
      if (state && state.threadId === scope.threadId && state.turnId === scope.turnId) {
        state.ended = true;
        state.inputToken = null;
        if (state.plan) state.plan.ended = true;
      }
    },
    isCompacting: sessionId => !!states.get(sessionId)?.manual,
    dispose() {
      disposed = true;
      for (const sessionId of states.keys()) forget(sessionId);
    },
  };
}
