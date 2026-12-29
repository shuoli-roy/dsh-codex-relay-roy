import { codexNativeUsageParts, codexContextUsage, codexCompactionContextUsage } from "./codex-usage.mjs";

const COUNTERS = ["inputTokens", "cachedInputTokens", "cacheWriteInputTokens", "outputTokens", "reasoningOutputTokens", "totalTokens"];
const identity = value => typeof value === "string" && value.trim() ? value : null;
const time = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
const signature = value => JSON.stringify(COUNTERS.map(field => value[field]));
const advances = (after, before) => before && COUNTERS.every(field => after[field] >= before[field])
  && (after.inputTokens > before.inputTokens || after.outputTokens > before.outputTokens);
const monotonic = (after, before) => !before || COUNTERS.every(field => after[field] >= before[field]);

function owner(session, turnId, connection) {
  const latest = session.turns?.at(-1);
  const model = identity(session.nativeSettings?.model);
  if (!identity(turnId) || latest?.id !== turnId || turnId === session.tokenUsageBlockedTurnId
    || !model || connection?.state !== "connected" || time(connection.changedAt) === null) return null;
  return { threadId: session.id, turnId, model, connectionAt: connection.changedAt };
}

function sameOwner(left, right) {
  return left?.threadId === right?.threadId && left?.turnId === right?.turnId
    && left?.model === right?.model && left?.connectionAt === right?.connectionAt;
}

export function invalidateCodexContextTrust(session) {
  // Keep tokenUsage.total: the next DSH Turn's billing delta depends on it.
  session.tokenUsageModel = null;
  session.tokenUsageTurnId = null;
  session.tokenUsageConnectionAt = null;
}

function stateFor(session, nextOwner) {
  let state = session.contextUsageState;
  if (!state || !sameOwner(state.owner, nextOwner)) {
    invalidateCodexContextTrust(session);
    state = session.contextUsageState = {
      owner: nextOwner, revision: (state?.revision ?? 0) + 1,
      active: null, fence: null, sample: null, observed: null, turnSettled: false,
      completedItems: [], blockedLast: [], actualHistory: [],
    };
  }
  return state;
}

function publish(session, state, kind, values, observed) {
  state.sample = { kind, ...values, revision: state.revision, fingerprint: observed.fingerprint,
    ...(kind === "estimated" ? { source: "codex-compaction-recompute" } : {}) };
  session.tokenUsageModel = state.owner.model;
  session.tokenUsageTurnId = state.owner.turnId;
  session.tokenUsageConnectionAt = state.owner.connectionAt;
}

function blockLast(state, observed) {
  if (observed && !state.blockedLast.includes(observed.lastSignature)) state.blockedLast.push(observed.lastSignature);
}

/** In-memory context reducer; never a business RPC or a billing reset. */
export function observeCodexTokenUsage(session, message, connection) {
  const params = message.params ?? {};
  const nextOwner = owner(session, params.turnId, connection);
  if (!nextOwner || params.threadId !== session.id) return false;
  const state = stateFor(session, nextOwner);
  const emittedAt = time(message.emittedAtMs);
  if (message.emittedAtMs !== undefined && emittedAt === null) return false;
  // Optional official envelope timestamps fence delayed same-Turn notifications.
  if (state.fence?.completedAt !== null && state.fence?.completedAt !== undefined
    && emittedAt !== null && emittedAt <= state.fence.completedAt) return false;
  if (state.active?.startedAt !== null && state.active?.startedAt !== undefined
    && emittedAt !== null && emittedAt < state.active.startedAt) return false;
  const parts = codexNativeUsageParts(params.tokenUsage);
  if (!parts) {
    state.sample = null;
    if (state.active) state.active.candidate = null;
    invalidateCodexContextTrust(session);
    return false;
  }
  if (!monotonic(parts.total, state.observed?.total)) return false;
  const observed = { total: parts.total, lastSignature: signature(parts.last),
    fingerprint: JSON.stringify([parts.total, parts.last, params.tokenUsage.modelContextWindow ?? null]) };
  const previous = state.observed;
  state.observed = observed;
  if (parts.last.inputTokens > 0 && !state.actualHistory.includes(observed.lastSignature)) {
    state.actualHistory.push(observed.lastSignature);
  }
  session.tokenUsage = structuredClone(params.tokenUsage);
  const measured = codexContextUsage(params.tokenUsage);
  const estimated = codexCompactionContextUsage(params.tokenUsage);
  if (state.active) {
    // Local compaction's own inference is BEFORE replacement: do not expose it.
    invalidateCodexContextTrust(session);
    state.sample = null;
    if (estimated && observed.fingerprint !== state.active.startFingerprint) {
      state.active.candidate = { values: estimated, observed };
    } else {
      if (parts.last.inputTokens > 0) blockLast(state, observed);
      if (observed.fingerprint !== previous?.fingerprint) state.active.candidate = null;
    }
    return true;
  }
  if (state.fence) {
    // A rate-limit TokenCount replay must not turn an old prefill into a new one.
    if (state.sample?.fingerprint === observed.fingerprint) return true;
    const fresh = measured && advances(observed.total, state.fence.total)
      && advances(observed.total, previous?.total ?? state.fence.total)
      && observed.lastSignature !== state.fence.lastSignature
      && !state.blockedLast.includes(observed.lastSignature);
    if (fresh) publish(session, state, "measured", measured, observed);
    // Unknown provenance or a missing window cannot retain a misleading reading.
    else {
      state.sample = null;
      invalidateCodexContextTrust(session);
    }
    return true;
  }
  if (measured) publish(session, state, "measured", measured, observed);
  else {
    state.sample = null;
    invalidateCodexContextTrust(session);
  }
  return true;
}

/** Only canonical ContextCompaction items and the declared deprecated completion. */
export function observeCodexCompaction(session, message, connection) {
  const params = message.params ?? {};
  const canonical = ["item/started", "item/completed"].includes(message.method)
    && params.item?.type === "contextCompaction";
  const legacy = message.method === "thread/compacted";
  if (!canonical && !legacy) return false;
  const nextOwner = owner(session, params.turnId, connection);
  const itemId = canonical ? identity(params.item?.id) : null;
  if (!nextOwner || params.threadId !== session.id || canonical && !itemId) return false;
  if (message.emittedAtMs !== undefined && time(message.emittedAtMs) === null
    || params.startedAtMs !== undefined && time(params.startedAtMs) === null
    || params.completedAtMs !== undefined && time(params.completedAtMs) === null) return false;
  const state = stateFor(session, nextOwner);
  if (canonical && state.completedItems.includes(itemId)) return true;
  if (message.method === "item/started") {
    if (state.turnSettled) return false;
    const startedAt = time(params.startedAtMs) ?? time(message.emittedAtMs);
    if (state.active?.itemId === itemId) return true;
    if (state.fence?.completedAt !== null && state.fence?.completedAt !== undefined
      && startedAt !== null && startedAt <= state.fence.completedAt) return false;
    // Unmatched overlapping lifecycles cannot lend each other an estimate.
    for (const lastSignature of state.actualHistory) blockLast(state, { lastSignature });
    blockLast(state, state.observed);
    state.revision++;
    state.sample = null;
    invalidateCodexContextTrust(session);
    state.active = { itemId, startedAt, startFingerprint: state.observed?.fingerprint ?? null, candidate: null };
    return true;
  }
  // A legacy completion has no item id. Coalesce canonical+legacy/repeated legacy
  // only while no newer usage was observed; otherwise conservatively invalidate.
  if (legacy && !state.active && ["canonical", "legacy"].includes(state.fence?.kind)
    && (state.observed?.fingerprint ?? null) === state.fence.fingerprint) return true;
  const completedAt = time(params.completedAtMs) ?? time(message.emittedAtMs);
  if (state.active && canonical && state.active.itemId !== itemId) return false;
  if (state.active?.startedAt !== null && state.active?.startedAt !== undefined
    && completedAt !== null && completedAt < state.active.startedAt) return false;
  if (state.fence?.completedAt !== null && state.fence?.completedAt !== undefined
    && completedAt !== null && completedAt <= state.fence.completedAt) return false;
  const active = state.active;
  const candidate = active?.candidate;
  if (!active) state.revision++;
  for (const lastSignature of state.actualHistory) blockLast(state, { lastSignature });
  blockLast(state, state.observed?.lastSignature === candidate?.observed.lastSignature ? null : state.observed);
  state.fence = { total: state.observed?.total ?? codexNativeUsageParts(session.tokenUsage)?.total ?? null,
    lastSignature: state.observed?.lastSignature ?? null, fingerprint: state.observed?.fingerprint ?? null,
    completedAt, kind: canonical ? "canonical" : "legacy" };
  state.active = null;
  state.sample = null;
  invalidateCodexContextTrust(session);
  if (canonical) state.completedItems.push(itemId);
  else if (active) state.completedItems.push(active.itemId);
  // A candidate was observed AFTER start and BEFORE confirmed replacement completion.
  if (candidate) publish(session, state, "estimated", candidate.values, candidate.observed);
  return true;
}

export function settleCodexContextTurn(session, turnId) {
  const state = session.contextUsageState;
  if (!state || state.owner.turnId !== turnId) return;
  state.turnSettled = true;
  if (!state.active) return;
  // A failed/interrupted/settled Turn with no compaction completion is unknown,
  // not an indefinitely pending compaction. Still fence any later TokenCount replay.
  blockLast(state, state.observed);
  state.fence = { total: state.observed?.total ?? null, lastSignature: state.observed?.lastSignature ?? null,
    completedAt: null, kind: "unconfirmed" };
  state.active = null;
  state.sample = null;
  invalidateCodexContextTrust(session);
}

/** DTO source remains strictly owned even when quota/config awaited asynchronously. */
export function codexNativeContextView(session, connection) {
  const state = session?.contextUsageState;
  if (!state || !sameOwner(state.owner, owner(session, session.turns?.at(-1)?.id, connection))) return null;
  if (state.active) return { kind: "pending" };
  const sample = state.sample;
  if (!sample || sample.revision !== state.revision) return null;
  const { fingerprint: _fingerprint, revision: _revision, ...view } = sample;
  return view;
}
