// Native per-turn output accounting and native wall time. No DSH timestamps,
// text token estimates, tool-time subtraction, billing writes or filesystem IO.
const uint = value => Number.isSafeInteger(value) && value >= 0;
const identity = value => typeof value === 'string' && value.trim().length > 0;
const unknown = reason => ({ state: 'unknown', reason });
const counts = value => value && uint(value.outputTokens) && uint(value.reasoningOutputTokens)
  && value.reasoningOutputTokens <= value.outputTokens
  ? { outputTokens: value.outputTokens, reasoningOutputTokens: value.reasoningOutputTokens } : null;
const sameCounts = (a, b) => a?.outputTokens === b?.outputTokens && a?.reasoningOutputTokens === b?.reasoningOutputTokens;
const advances = (a, b) => a.outputTokens >= b.outputTokens && a.reasoningOutputTokens >= b.reasoningOutputTokens
  && a.reasoningOutputTokens - b.reasoningOutputTokens <= a.outputTokens - b.outputTokens;
const owns = (state, session, connection) => state && connection?.state === 'connected'
  && state.connectionAt === connection.changedAt && state.model === session.nativeSettings?.model
  && state.threadId === session.id;

export function isNativeTurnThroughput(value) {
  return value?.state === 'available' && uint(value.outputTokens) && uint(value.durationMs) && value.durationMs > 0
    && Number.isFinite(value.tokensPerSecond) && value.tokensPerSecond >= 0
    && value.tokensPerSecond === value.outputTokens / (value.durationMs / 1000);
}

/** Called before the runtime mutates its Turn list or context usage snapshot. */
export function observeNativeTurnThroughput(session, message, connection) {
  const { method, params = {} } = message;
  if (params.threadId !== session.id || connection?.state !== 'connected' || !uint(connection.changedAt)
    || !identity(session.nativeSettings?.model)) return;
  const state = session.nativeTurnThroughput;
  const latest = session.turns?.at(-1);
  if (method === 'turn/started') {
    const id = params.turn?.id;
    if (!identity(id) || state?.turnId === id) return;
    // A replayed old start cannot replace the current turn or reset its baseline.
    const previous = session.turns?.find(turn => turn.id === id);
    if (previous && (previous !== latest || previous.status !== 'inProgress')) return;
    const totals = session.nativeThroughputTotals;
    const baseline = totals?.connectionAt === connection.changedAt && totals.turnId !== id ? totals.counts
      : session.nativeThroughputFresh && !session.turns?.some(turn => turn.id !== id)
        ? { outputTokens: 0, reasoningOutputTokens: 0 } : null;
    session.nativeTurnThroughput = { threadId: session.id, turnId: id,
      model: session.nativeSettings.model, connectionAt: connection.changedAt,
      baseline, last: baseline, seen: false, phase: 'pending',
      invalid: state?.phase === 'pending' && latest?.status === 'inProgress' && owns(state, session, connection) ? 'overlapping-turns' : null,
      view: { state: 'pending' } };
    session.nativeThroughputFresh = false;
    return;
  }
  if (method === 'model/rerouted' && owns(state, session, connection) && params.turnId === state.turnId) {
    state.invalid = 'model-changed'; state.view = unknown('model-changed'); return;
  }
  if (method === 'thread/tokenUsage/updated') {
    if (!identity(params.turnId) || params.turnId !== latest?.id) return;
    const total = counts(params.tokenUsage?.total);
    const previous = session.nativeThroughputTotals;
    // Retain a trustworthy final cumulative counter for the NEXT live turn,
    // even when this resumed turn did not have a known starting baseline.
    session.nativeThroughputTotals = total ? { connectionAt: connection.changedAt, turnId: params.turnId, counts: total } : null;
    if (!owns(state, session, connection) || state.turnId !== params.turnId) return;
    if (state.phase === 'completed') {
      if (!sameCounts(total, state.last)) state.view = unknown('late-usage');
      return;
    }
    if (!total || state.last && !advances(total, state.last)
      || previous?.connectionAt === connection.changedAt && !advances(total, previous.counts)) {
      state.invalid = 'invalid-usage'; return;
    }
    state.last = total; state.seen = true;
    return;
  }
  if (method !== 'turn/completed' || !owns(state, session, connection)
    || params.turn?.id !== state.turnId || latest?.id !== state.turnId) return;
  if (state.phase === 'completed') return;
  state.phase = 'completed';
  const turn = params.turn;
  const reason = turn.status !== 'completed' ? 'interrupted' : state.invalid
    ?? (!state.baseline ? 'missing-baseline' : !state.seen ? 'missing-usage'
      : !uint(turn.durationMs) || turn.durationMs === 0 ? 'missing-duration' : null);
  if (reason) { state.view = unknown(reason); return; }
  const outputTokens = state.last.outputTokens - state.baseline.outputTokens;
  state.view = { state: 'available', outputTokens, durationMs: turn.durationMs,
    tokensPerSecond: outputTokens / (turn.durationMs / 1000) };
  if (!isNativeTurnThroughput(state.view)) state.view = unknown('invalid-usage');
}

export function nativeTurnThroughputView(session, connection) {
  const state = session?.nativeTurnThroughput, latest = session?.turns?.at(-1);
  if (!session || !owns(state, session, connection) || state.turnId !== latest?.id) return unknown('unavailable');
  if (!['inProgress', 'completed'].includes(latest.status)) return unknown('interrupted');
  if (state.phase === 'pending') return latest.status === 'inProgress' ? { state: 'pending' } : unknown('unavailable');
  if (state.view?.state === 'available' && latest.durationMs !== state.view.durationMs) return unknown('missing-duration');
  return isNativeTurnThroughput(state.view) || state.view?.state === 'unknown'
    ? structuredClone(state.view) : unknown('unavailable');
}
