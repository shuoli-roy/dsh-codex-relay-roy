import { createMessage } from '@deepseek-ai/dsh-llm';
import { askCodexQuestions } from './turn-interactions.mjs';

// AgentMessage.questions is a notification, not a server request. It has no
// RPC id to resolve. Keep the live question separate from the stream lifetime.
const AFTER_TURN_MS = 15 * 60_000;
const MAX_ITEMS = 64;
const sent = new WeakMap();

/** A steer receipt is history, never another prompt for the native thread. */
export function isSteerReceipt(session, message) {
  return sent.get(session)?.has(message.id) === true;
}

function rememberReceipt(session, message) {
  let ids = sent.get(session);
  if (!ids) sent.set(session, ids = new Set());
  ids.add(message.id);
  session.append('user/message', message, { surfaceOp: 'append' });
}

function parseQuestions(item) {
  if (item?.type !== 'agentMessage' || item.delivery !== 'async' || !Array.isArray(item.questions)
    || !item.questions.length || item.questions.length > 24 || item.isSecret || item.intent) return;
  const questions = [];
  for (const q of item.questions) {
    if (!q || q.isSecret || q.intent || typeof q.title !== 'string' || !q.title.trim() || q.title.length > 4096
      || (q.options != null && (!Array.isArray(q.options) || q.options.length > 32
        || q.options.some(label => typeof label !== 'string' || !label.trim() || label.length > 512
          || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(label))))) return;
    // A single placeholder in an explicitly free-entry question is not an
    // answer. With no choices DSH renders its native text field directly.
    const freeEntry = q.options?.length === 1
      && /(?:自由输入|自由填写|自行填写|手动输入|free[- ](?:text|entry|input))/iu.test(q.title)
      && /^(?:自行填写|自由输入|手动输入|自由填写|输入文本|free[- ](?:text|entry|input)|enter your own)$/iu.test(q.options[0].trim());
    questions.push({ id: `q${questions.length + 1}`, header: 'Codex', question: q.title.trim(),
      options: freeEntry ? null : q.options?.slice() ?? null });
  }
  // item.text is the fallback for the WHOLE notification, never a page's
  // detail. DSH renders each title and option itself. Leave prose in chat.
  return questions;
}

// Only compact a complete, ordered copy of the structured questionnaire.
// Never strip a prefix of a longer list or edit prose, code or raw answers.
export function questionTranscript(text, questions) {
  const titles = questions.map(q => q.title.trim()).join('\n');
  if (!text.trim()) return titles;
  const lines = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const key = line => line.normalize('NFKC').replace(/^(\*\*|__)(.+)\1$/u, '$2')
    .replace(/\s*\((?:recommended|推荐)\)$/iu, '').trim();
  let index = 0;
  for (const q of questions) {
    const heading = lines[index++];
    if (!heading || (key(heading) !== key(q.title) &&
      key(heading.replace(/^(?:#{1,6}|\d+[.)、])\s+/u, '')) !== key(q.title))) return text;
    for (const option of q.options ?? []) {
      const bullet = lines[index++]?.match(/^(?:[-*+•]|\d+[.)、])\s+(.+)$/u);
      if (!bullet || key(bullet[1]) !== key(option)) return text;
    }
  }
  return index === lines.length ? titles : text;
}

// A withdrawn prompt must not block the next one even when an answerer ignores
// its signal. An eventual late provider result cannot settle the race again.
async function cancellable(signal, run) {
  signal.throwIfAborted();
  let rejectAbort;
  const aborted = new Promise((_, reject) => { rejectAbort = () => reject(signal.reason); });
  signal.addEventListener('abort', rejectAbort, { once: true });
  // Start synchronously after checking the signal: in particular a native
  // turn cannot end between choosing the steer route and issuing the request.
  try {
    let pending;
    try { pending = run(); } catch (error) { pending = Promise.reject(error); }
    return await Promise.race([aborted, pending]);
  }
  finally { signal.removeEventListener('abort', rejectAbort); }
}

/** One arbitration queue per exact Agent, shared with the blocking RPC bridge. */
export class RelayQuestions {
  constructor(ctx, adapter) {
    this.ctx = ctx;
    this.adapter = adapter;
    this.runtime = adapter.runtime;
    this.turns = new Map();
    this.queues = new WeakMap();
    this.issues = new WeakMap();
    this.lifetime = new AbortController();
    this.disposers = [
      this.runtime.subscribeReload?.(() => this.reset()),
      this.runtime.subscribeStatus?.(status => {
        if (status?.state !== 'connected' || status.selectionPending) this.reset();
        else for (const turn of this.turns.values()) {
          if (turn.connection !== status.changedAt) this.forget(turn.sessionId);
        }
      }),
      this.runtime.subscribeNotification?.(event => {
        if (event?.method === 'account/updated' || event?.method === 'account/login/completed') this.reset();
        if (event?.method === 'thread/closed' || event?.method === 'turn/started') {
          for (const turn of this.turns.values()) {
            if (turn.threadId === event.params?.threadId && (event.method === 'thread/closed'
              || (event.params.turn?.id && turn.turnId !== event.params.turn.id))) turn.abort();
          }
        }
      }),
    ];
  }

  reset() {
    for (const id of this.turns.keys()) this.forget(id);
    this.issues = new WeakMap();
  }

  dispose() {
    this.lifetime.abort();
    this.reset();
    for (const dispose of this.disposers.splice(0)) dispose?.();
  }

  forget(sessionId) {
    const turn = this.turns.get(sessionId);
    if (!turn) return;
    this.turns.delete(sessionId);
    clearTimeout(turn.timer);
    turn.signal?.removeEventListener('abort', turn.abort);
    turn.controller.abort();
  }

  begin(agent, threadId, turnId, signal) {
    const sessionId = String(agent.id);
    this.forget(sessionId);
    this.issues.delete(agent);
    if (!turnId || signal?.aborted || this.lifetime.signal.aborted || agent.session.header.origin === 'subagent') return;
    const turn = { sessionId, agent, session: agent.session, threadId, turnId, signal,
      epoch: this.adapter.bindingEpochs.get(sessionId) ?? 0,
      connection: this.runtime.status()?.changedAt,
      boundary: this.ctx.agents.turnBoundaryOf?.(agent.session)?.lastTurn,
      controller: new AbortController(), seen: new Set(), pending: 0, sending: new Set(), ended: false, late: [] };
    turn.abort = () => { if (this.turns.get(sessionId) === turn) this.forget(sessionId); };
    this.turns.set(sessionId, turn);
    signal?.addEventListener('abort', turn.abort, { once: true });
    return turn;
  }

  // Mark completion before projecting the terminal items, which can contain
  // the first (or a repeated) copy of an async question. Never wait for input.
  end(turn, status) {
    if (!turn || turn.controller.signal.aborted) return;
    if (status !== 'completed') { turn.abort(); return; }
    turn.ended = true;
  }

  finish(turn, success) {
    if (!turn || turn.controller.signal.aborted) return;
    if (!success || !turn.ended) { turn.abort(); return; }
    turn.signal?.removeEventListener('abort', turn.abort);
    turn.finished = true;
    if (!turn.pending) { this.flush(turn); return; }
    turn.timer = setTimeout(() => {
      this.report(turn, 'expired');
      turn.abort();
    }, AFTER_TURN_MS);
    turn.timer.unref?.();
  }

  // Never put account data, question text or a native error into status/logs.
  report(turn, issue) {
    if (turn.controller.signal.aborted || this.turns.get(turn.sessionId) !== turn) return;
    this.issues.set(turn.agent, issue);
    this.ctx.logger?.warn?.(`Relay: question ${issue}; no automatic retry.`);
  }

  // Several outstanding cards can survive completion. Admit all of their
  // submitted replies together: waking the driver earlier invalidates the rest.
  flush(turn) {
    if (!turn.finished || turn.pending || turn.controller.signal.aborted) return;
    try {
      if (!turn.late.length) return;
      this.check(turn);
      const provider = turn.agent.model?.current?.()?.provider;
      if (provider && provider !== 'relay-codex') throw new Error('Provider changed');
      const text = turn.late.sort((a,b) => a.order - b.order).map(row => row.text).join('\n\n');
      turn.late.length = 0;
      turn.agent.followup(createMessage({role:'user', source:{kind:'user'}, content:[{type:'text', text}]}));
    } catch { this.report(turn, 'unconfirmed'); }
    finally { turn.abort(); }
  }

  live(turn) {
    const { sessionId, agent, session, threadId } = turn;
    const status = this.runtime.status();
    return !turn.controller.signal.aborted && this.turns.get(sessionId) === turn
      && this.ctx.agents.get(sessionId) === agent && this.adapter.agents.get(sessionId) === agent
      && agent.session === session && this.adapter.servesAgent(agent)
      && this.adapter.threadFor(sessionId) === threadId && !this.adapter.rebindStates.has(sessionId)
      && (this.adapter.bindingEpochs.get(sessionId) ?? 0) === turn.epoch
      && status?.state === 'connected' && !status.selectionPending && !status.selectionFailed
      && status.changedAt === turn.connection && this.runtime.hasSession?.(threadId) !== false
      && (turn.boundary === undefined || this.ctx.agents.turnBoundaryOf(session).lastTurn === turn.boundary);
  }

  check(turn) {
    if (!this.live(turn)) { turn.abort(); throw new Error('Expired Codex question'); }
    this.adapter.assertBindingStateDomain(turn.sessionId);
  }

  ask({ agent, sessionId, questions, signal, threadId, request, turn }) {
    const combined = AbortSignal.any([this.lifetime.signal, signal]);
    const previous = this.queues.get(agent) ?? Promise.resolve();
    const next = previous.then(() => cancellable(combined, () => {
      if (turn) this.check(turn);
      const current = this.adapter.mediaTurns.get(threadId)?.context?.turnId;
      if (this.ctx.agents.get(sessionId) !== agent || this.adapter.agents.get(sessionId) !== agent
        || !this.adapter.servesAgent(agent) || (threadId && this.adapter.dshSessionForInteractionThread(threadId) !== sessionId)
        || (current && request?.params?.turnId && current !== request.params.turnId)) {
        throw Object.assign(new Error('Expired Codex question'), {code:'CALLER_NOT_LIVE'});
      }
      return this.ctx.userQuestions.ask({ agent, questions, signal: combined });
    }));
    // Keep rejected or cancelled calls from poisoning the queue.
    const tail = next.catch(() => {});
    this.queues.set(agent, tail);
    void tail.then(() => { if (this.queues.get(agent) === tail) this.queues.delete(agent); });
    return cancellable(combined, () => next);
  }

  offer(turn, item) {
    if (!turn || turn.controller.signal.aborted || typeof item?.id !== 'string' || !item.id
      || turn.seen.has(item.id) || turn.seen.size >= MAX_ITEMS) return;
    const questions = parseQuestions(item);
    if (!questions) return;
    turn.seen.add(item.id);
    turn.pending++;
    void this.handle(turn, questions, turn.seen.size).catch(error => {
      if (!turn.controller.signal.aborted && !['ASK_ABORTED','ASK_CANCELLED'].includes(error?.code)) {
        this.report(turn, 'unavailable');
      }
    }).finally(() => {
      turn.pending--;
      this.flush(turn);
    });
    return true;
  }

  async handle(turn, questions, order) {
    const { agent, sessionId, threadId, turnId, controller: { signal } } = turn;
    const answers = await askCodexQuestions(questions, async batch => {
      this.check(turn);
      const answer = await this.ask({ agent, sessionId, questions: batch, signal, turn });
      this.check(turn);
      return answer;
    });
    this.check(turn);
    const rows = questions.map(q => answers[q.id]);
    // All-skipped/closed cards must not start a billable turn or grant consent.
    if (!rows.some(values => values.length)) return;
    const text = rows.length === 1 ? rows[0][0]
      : rows.map((values, i) => `${i + 1}. ${values.length ? values.join(', ') : '[skipped]'}`).join('\n');
    if (turn.ended) {
      turn.late.push({ order, text });
      return;
    }
    const message = createMessage({ role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text }] });
    // A timed-out steer may already have been accepted. Never retry as followup.
    const ack = cancellable(AbortSignal.any([signal, AbortSignal.timeout(15_000)]), () =>
      this.runtime.request('turn/steer', { threadId, expectedTurnId: turnId,
        clientUserMessageId: message.id, input: [{ type: 'text', text, text_elements: [] }] }, { timeoutMs: 15_000 })
    ).then(result => {
      this.check(turn);
      if (result?.turnId !== turnId) throw new Error('Unconfirmed answer');
      rememberReceipt(turn.session, message);
    });
    turn.sending.add(ack);
    try { await ack; } catch { this.report(turn, 'unconfirmed'); } finally { turn.sending.delete(ack); }
  }
}
