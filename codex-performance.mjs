/**
 * Numeric-only, read-only performance rules. A DSH step is NOT necessarily one
 * provider API call. Native Codex can hide reasoning, retries and internal tools;
 * neither billing tokens nor the first arriving delta is a generation clock.
 *
 * This module never reads message content, stream text, tool arguments, replay
 * state or credentials. It never writes a Session or changes billing usage.
 */
export const ROY_CODEX_PERFORMANCE_KEY = "royCodexPerformance";
export const ROY_PERFORMANCE_REASONS = Object.freeze([
  "missing-current-route", "unsupported-route", "missing-session", "no-current-step", "pending",
  "route-mismatch", "session-mismatch", "epoch-mismatch", "selection-changed", "historical-sample",
  "missing-step-boundary", "ambiguous-step", "retry-or-parallel", "interrupted", "missing-usage",
  "invalid-usage", "missing-reasoning", "missing-timing", "invalid-timing", "missing-provenance",
  "no-generation-clock", "no-visible-output", "end-to-end-reference", "observed-nonreasoning-reference",
  "missing-first-token-time", "invalid-first-token-time", "dsh-observed-output-reference",
]);

const safeUint = value => Number.isSafeInteger(value) && value >= 0;
const id = value => typeof value === "string" && value.trim().length > 0 && value.length <= 256
  && !/[\x00-\x1f\x7f]/.test(value) ? value : null;
const counterKeys = ["inputTokens", "outputTokens", "totalTokens", "cacheReadTokens", "cacheWriteTokens", "reasoningTokens"];
const zeroCoverage = () => ({ matchedSteps: 0, timedSteps: 0, knownOutputSteps: 0 });
const nextCount = value => value < Number.MAX_SAFE_INTEGER ? value + 1 : value;
export const unknownRoyPerformance = (reason = "missing-provenance") => ({
  state: "unknown", kind: "end-to-end-nonreasoning", reason,
});
export const unknownRoyModelDecode = () => ({ state: "unknown", reason: "no-generation-clock" });
export const unknownRoyStatistical = (reason = "missing-first-token-time") => ({
  state: "unknown", kind: "dsh-observed-output", reason,
});
const unknownStepMetrics = reason => ({ reference: unknownRoyPerformance(reason), statistical: unknownRoyStatistical(reason) });

export function royPerformanceRoute(value) {
  const provider = id(value?.provider), model = id(value?.model);
  return provider && model ? { provider, model } : null;
}
export function sameRoyPerformanceRoute(left, right) {
  return !!left && !!right && left.provider === right.provider && left.model === right.model;
}
export function isRoyCodexPerformanceRoute(route) {
  return !!royPerformanceRoute(route) && ["relay-codex", "openai-codex"].includes(route.provider);
}
const samePosition = (left, right) => left?.turn === right?.turn && left?.step === right?.step;
const position = data => safeUint(data?.turn) && safeUint(data?.step) ? { turn: data.turn, step: data.step } : null;

/** Full DSH output (reasoning included); every supplied billing counter is a safe uint. */
export function royPerformanceOutputUsage(usage) {
  if (!usage || typeof usage !== "object") return { reason: "missing-usage" };
  for (const key of counterKeys) {
    if (Object.hasOwn(usage, key) && !safeUint(usage[key])) return { reason: "invalid-usage" };
  }
  if (!Object.hasOwn(usage, "outputTokens")) return { reason: "missing-usage" };
  if (usage.reasoningTokens !== undefined && usage.reasoningTokens > usage.outputTokens
    || usage.totalTokens !== undefined && usage.totalTokens < usage.outputTokens) {
    return { reason: "invalid-usage" };
  }
  // DSH input/cache-read/cache-write are DISJOINT buckets (TokenMeter's
  // usageTokens), unlike native Codex's inclusive input. Do not reject a real
  // cache-heavy ledger by comparing total to uncached-input + output alone.
  // Missing optional buckets contribute no known lower bound; they never
  // justify assuming missing reasoning is zero or enter the output numerator.
  let knownBilledTokens = usage.outputTokens;
  for (const field of ["inputTokens", "cacheReadTokens", "cacheWriteTokens"]) {
    if (Object.hasOwn(usage, field)) knownBilledTokens += usage[field];
    if (!safeUint(knownBilledTokens)) return { reason: "invalid-usage" };
  }
  if (usage.totalTokens !== undefined && usage.totalTokens < knownBilledTokens) return { reason: "invalid-usage" };
  return { outputTokens: usage.outputTokens };
}

/** Non-reasoning reference requires explicit reasoning; never infer missing zero. */
export function royPerformanceUsage(usage) {
  const output = royPerformanceOutputUsage(usage);
  if (output.reason) return output;
  if (!Object.hasOwn(usage, "reasoningTokens")) return { reason: "missing-reasoning" };
  return { tokens: output.outputTokens - usage.reasoningTokens };
}

function statisticalRate(outputTokens, observedDurationMs) {
  if (!safeUint(outputTokens) || !safeUint(observedDurationMs) || observedDurationMs === 0) return unknownRoyStatistical("invalid-timing");
  // Match stock arithmetic exactly; output includes reasoning/Tool-call tokens.
  const tokensPerSecond = outputTokens / (observedDurationMs / 1000);
  if (!Number.isFinite(tokensPerSecond) || tokensPerSecond < 0 || tokensPerSecond > Number.MAX_SAFE_INTEGER) return unknownRoyStatistical("invalid-timing");
  return { state: "available", kind: "dsh-observed-output", outputTokens, observedDurationMs, tokensPerSecond,
    reason: "dsh-observed-output-reference" };
}

function referenceRate(tokens, durationMs, kind = "end-to-end-nonreasoning") {
  if (!safeUint(tokens) || !safeUint(durationMs) || durationMs === 0) return unknownRoyPerformance("invalid-timing");
  if (tokens === 0) return unknownRoyPerformance("no-visible-output");
  const tokensPerSecond = tokens / durationMs * 1000;
  if (!Number.isFinite(tokensPerSecond) || tokensPerSecond < 0 || tokensPerSecond > Number.MAX_SAFE_INTEGER) {
    return unknownRoyPerformance("invalid-timing");
  }
  return { state: "available", kind, tokens, durationMs, tokensPerSecond,
    reason: kind === "end-to-end-nonreasoning" ? "end-to-end-reference" : "observed-nonreasoning-reference" };
}

/**
 * Whole-step reference ONLY: step admission to its authoritative step/end,
 * including wait/thinking/native tools. It is never model decode speed. The
 * event fold waits for step/end and uses only that step's matching usage-bearing
 * assistant settlement, not native activity sidecars or whole-session totals.
 */
export function deriveRoyCodexStepReference({ route, usage, startTime, completionTime, interrupted = false,
  retried = false, ambiguous = false } = {}) {
  if (!isRoyCodexPerformanceRoute(route)) return unknownRoyPerformance("unsupported-route");
  if (interrupted) return unknownRoyPerformance("interrupted");
  if (retried) return unknownRoyPerformance("retry-or-parallel");
  if (ambiguous) return unknownRoyPerformance("ambiguous-step");
  const output = royPerformanceUsage(usage);
  if (output.reason) return unknownRoyPerformance(output.reason);
  if (startTime === null || startTime === undefined || completionTime === undefined || completionTime === null) {
    return unknownRoyPerformance("missing-timing");
  }
  if (!safeUint(startTime) || !safeUint(completionTime) || completionTime <= startTime) return unknownRoyPerformance("invalid-timing");
  return referenceRate(output.tokens, completionTime - startTime);
}

function sameOwner(left, right) {
  return !!left && !!right && id(left.sessionId) !== null && left.sessionId === right.sessionId
    && safeUint(left.epoch) && left.epoch === right.epoch
    && safeUint(left.turn) && safeUint(left.step) && samePosition(left, right)
    && sameRoyPerformanceRoute(royPerformanceRoute(left.route), royPerformanceRoute(right.route));
}

/**
 * Optional generic-one-call reference. Standard Session events never establish
 * these guarantees; callers must independently prove them. Even this is an
 * observed arrival-time reference, NOT model decode. Native Codex is excluded.
 *
 * evidence = {owner:{sessionId,epoch,route,turn,step},scope:'single-api-call',
 *   completed:true,callCount:1,retried:false,parallel:false,internalTools:false,
 *   usage:{outputTokens,reasoningTokens,...},provenance:{usage:'provider-single-api-call',
 *     complete:true,outputIncludesReasoning:true,nonReasoningScope:'visible-output'},
 *   timing:{kind:'first-nonreasoning-to-completion',complete:true,clock:'monotonic',
 *     source:'independent-call-clock',inputStartMs,firstNonReasoningMs,completionMs,
 *     firstNonReasoningAligned:true}}
 */
export function deriveRoyPerformanceReference(evidence, currentOwner) {
  if (!sameOwner(evidence?.owner, currentOwner)) return unknownRoyPerformance("route-mismatch");
  if (isRoyCodexPerformanceRoute(currentOwner.route)) return unknownRoyPerformance("no-generation-clock");
  if (evidence.completed !== true) return unknownRoyPerformance("interrupted");
  if (evidence.retried !== false || evidence.parallel !== false) return unknownRoyPerformance("retry-or-parallel");
  const provenance = evidence.provenance;
  if (evidence.scope !== "single-api-call" || evidence.callCount !== 1 || evidence.internalTools !== false
    || provenance?.complete !== true || provenance.outputIncludesReasoning !== true
    || provenance.nonReasoningScope !== "visible-output" || provenance.usage !== "provider-single-api-call") {
    return unknownRoyPerformance("missing-provenance");
  }
  const output = royPerformanceUsage(evidence.usage);
  if (output.reason) return unknownRoyPerformance(output.reason);
  const timing = evidence.timing;
  if (!timing || timing.complete !== true || timing.clock !== "monotonic" || timing.source !== "independent-call-clock"
    || timing.kind !== "first-nonreasoning-to-completion") return unknownRoyPerformance("missing-timing");
  if (timing.firstNonReasoningAligned !== true) return unknownRoyPerformance("missing-provenance");
  if (!safeUint(timing.inputStartMs) || !safeUint(timing.firstNonReasoningMs) || !safeUint(timing.completionMs)
    || timing.firstNonReasoningMs < timing.inputStartMs || timing.firstNonReasoningMs >= timing.completionMs) {
    return unknownRoyPerformance("invalid-timing");
  }
  return referenceRate(output.tokens, timing.completionMs - timing.firstNonReasoningMs, "observed-nonreasoning");
}

export function createRoyCodexPerformanceState(header = {}, inheritedEventCount = 0) {
  return {
    lastSeq: -1, inheritedEventCount: safeUint(inheritedEventCount) ? inheritedEventCount : 0, openStep: null,
    view: { version: 2, sessionId: id(header.id), epoch: 0, route: null, turn: null, step: null,
      decode: unknownRoyModelDecode(), ...unknownStepMetrics("missing-current-route"), coverage: zeroCoverage() },
  };
}

function routeBoundary(state, route, seq, force) {
  const view = state.view;
  if (!force && sameRoyPerformanceRoute(route, view.route)) return state;
  const open = state.openStep;
  return { ...state,
    view: { ...view, epoch: seq, route, turn: open?.turn ?? null, step: open?.step ?? null, coverage: zeroCoverage(),
      ...unknownStepMetrics(route ? open ? "pending" : "no-current-step" : "missing-current-route") },
    // Official step/start precedes request/header and request/context. Bind the
    // not-yet-observed step to its request epoch, not the previous model.
    openStep: open ? { ...open, route, epoch: seq,
      ambiguous: open.ambiguous || open.observed || open.headerSeen,
      headerSeen: force || open.headerSeen } : null };
}

function finishRoyPerformanceStep(state, event) {
  const view = state.view, open = state.openStep, settled = open.settlement;
  if (!view.route || !sameRoyPerformanceRoute(view.route, open.route) || open.epoch !== view.epoch) {
    return { ...state, openStep: null, view: { ...view,
      ...unknownStepMetrics(view.route ? "route-mismatch" : "missing-current-route") } };
  }
  const timed = open.startTime !== null && safeUint(event.time) && event.time > open.startTime;
  const knownOutput = settled !== null && settled.outputReason === null && settled.outputTokens !== null;
  const coverage = { matchedSteps: nextCount(view.coverage.matchedSteps),
    timedSteps: timed ? nextCount(view.coverage.timedSteps) : view.coverage.timedSteps,
    knownOutputSteps: knownOutput ? nextCount(view.coverage.knownOutputSteps) : view.coverage.knownOutputSteps };
  let gate = !view.sessionId ? "missing-session" : !isRoyCodexPerformanceRoute(view.route) ? "unsupported-route"
    : open.interrupted ? "interrupted" : open.retried ? "retry-or-parallel" : open.ambiguous ? "ambiguous-step"
    : settled === null ? open.observed ? "missing-usage" : "interrupted" : null;
  if (gate === null) {
    if (open.startTime === null || settled.time === null || event.time === undefined || event.time === null) gate = "missing-timing";
    else if (!timed || settled.time <= open.startTime || settled.time > event.time) gate = "invalid-timing";
  }
  const referenceReason = gate ?? settled.reason;
  const reference = referenceReason === null ? referenceRate(settled.tokens, event.time - open.startTime) : unknownRoyPerformance(referenceReason);
  let statisticalReason = gate ?? settled.outputReason ?? settled.firstTokenReason;
  if (statisticalReason === null && (settled.firstTokenTime < open.startTime || settled.firstTokenTime >= settled.time)) {
    statisticalReason = "invalid-first-token-time";
  }
  // step/end is the lifecycle gate ONLY. The stock denominator stops at the
  // final assistant's settlement time, not at step/end or a Tool clock.
  const statistical = statisticalReason === null ? statisticalRate(settled.outputTokens, settled.time - settled.firstTokenTime)
    : unknownRoyStatistical(statisticalReason);
  return { ...state, openStep: null, view: { ...view, turn: open.turn, step: open.step, coverage, reference, statistical } };
}

function numericFirstTokenEvidence(state, event, evidence) {
  if (!evidence) return { firstTokenTime: null, firstTokenReason: "missing-first-token-time" };
  if (evidence.kind !== "sdk-first-token-time" || evidence.eventSeq !== event.seq || evidence.epoch !== state.view.epoch
    || !samePosition(evidence, event.data)) return { firstTokenTime: null, firstTokenReason: "invalid-first-token-time" };
  if (evidence.reason === "missing-first-token-time" || evidence.reason === "invalid-first-token-time") {
    return { firstTokenTime: null, firstTokenReason: evidence.reason };
  }
  if (evidence.firstTokenTime === null || evidence.firstTokenTime === undefined) return { firstTokenTime: null, firstTokenReason: "missing-first-token-time" };
  return safeUint(evidence.firstTokenTime) ? { firstTokenTime: evidence.firstTokenTime, firstTokenReason: null }
    : { firstTokenTime: null, firstTokenReason: "invalid-first-token-time" };
}

/**
 * Pure, bounded fold. Only step/end closes a step. Native activity can append
 * many assistant/message envelopes (no usage, model='codex') and tool pairs
 * before the SDK's final usage-bearing settlement for the actual request model.
 * No stream/content/replay/tool payload is inspected to recognize these events.
 */
export function applyRoyCodexPerformanceEvent(previous, event, firstTokenEvidence) {
  if (!event || !safeUint(event.seq) || event.seq <= previous.lastSeq) return previous;
  const state = { ...previous, lastSeq: event.seq };
  if (event.seq < state.inheritedEventCount) return state;
  const view = state.view, data = event.data;
  switch (event.type) {
    case "request/header": return routeBoundary(state, royPerformanceRoute(data?.header?.config), event.seq, true);
    case "request/context": return routeBoundary(state, royPerformanceRoute(data), event.seq, false);
    case "session/end-seed": return { ...routeBoundary(state, null, event.seq, true), openStep: null,
      view: { ...view, epoch: event.seq, route: null, turn: null, step: null, coverage: zeroCoverage(),
        ...unknownStepMetrics("historical-sample") } };
    case "turn/start":
      if (!safeUint(data?.turn)) return state;
      return { ...state, openStep: null, view: { ...view, turn: data.turn, step: null, coverage: zeroCoverage(),
        ...unknownStepMetrics(view.route ? "pending" : "missing-current-route") } };
    case "step/start": {
      const pos = position(data);
      if (!pos) return state;
      const ambiguous = state.openStep !== null;
      return { ...state,
        view: { ...view, ...pos, ...unknownStepMetrics(view.route ? ambiguous ? "ambiguous-step" : "pending" : "missing-current-route") },
        openStep: { ...pos, startTime: safeUint(event.time) ? event.time : null, route: view.route,
          epoch: view.epoch, observed: false, retried: false, ambiguous, headerSeen: false,
          interrupted: false, settlement: null } };
    }
    case "assistant/attempt":
    case "llm/retry":
      if (!state.openStep || !samePosition(state.openStep, data)) return state;
      return { ...state, view: { ...view, ...unknownStepMetrics("retry-or-parallel") },
        openStep: { ...state.openStep, observed: true, retried: true } };
    case "tool/call":
      // Native tools (including parallel tools) are inside this enclosing step.
      // Their clocks are not separate model/API generation intervals.
      if (!state.openStep || !samePosition(state.openStep, data)) return state;
      return { ...state, openStep: { ...state.openStep, observed: true } };
    case "assistant/message": {
      const pos = position(data), open = state.openStep;
      if (!pos) return state;
      const hasUsage = data.usage !== undefined;
      if (!open || !samePosition(open, pos)) {
        // Non-billing native activity envelopes cannot invalidate a completed
        // reference or steal another step's lifecycle. Real foreign usage can.
        if (!hasUsage) return state;
        return { ...state, view: { ...view, ...unknownStepMetrics("missing-step-boundary") },
          openStep: open ? { ...open, ambiguous: true } : null };
      }
      const interrupted = open.interrupted || data.interrupted === true;
      if (!hasUsage) return { ...state, openStep: { ...open, observed: true, interrupted } };
      const matchesRoute = view.route && sameRoyPerformanceRoute(view.route, royPerformanceRoute(data?.message?.source))
        && sameRoyPerformanceRoute(view.route, open.route) && open.epoch === view.epoch;
      const output = royPerformanceUsage(data.usage), fullOutput = royPerformanceOutputUsage(data.usage);
      const routeReason = !matchesRoute ? view.route ? "route-mismatch" : "missing-current-route" : null;
      const reason = routeReason ?? output.reason ?? null, outputReason = routeReason ?? fullOutput.reason ?? null;
      const candidate = { time: safeUint(event.time) ? event.time : null,
        tokens: reason === null ? output.tokens : null, reason,
        outputTokens: outputReason === null ? fullOutput.outputTokens : null, outputReason,
        ...numericFirstTokenEvidence(state, event, firstTokenEvidence) };
      // Exactly one usage-bearing settlement may authorize this step. Never
      // replace a confirmed numeric candidate with foreign/duplicate usage;
      // competing settlements make the interval ambiguous, not a token sum.
      const competing = open.settlement !== null;
      return { ...state, openStep: { ...open, observed: true, interrupted,
        ambiguous: open.ambiguous || competing, settlement: competing ? open.settlement : candidate } };
    }
    case "step/end":
      if (!state.openStep || !samePosition(state.openStep, data)) return state;
      return finishRoyPerformanceStep(state, event);
    case "turn/end": {
      const failed = ["aborted", "interrupted", "error", "blocked"].includes(data?.reason?.kind);
      if (state.openStep || failed && data?.turn === view.turn) return { ...state, openStep: null,
        view: { ...view, ...unknownStepMetrics("interrupted") } };
      return state;
    }
    // Tool clocks are deliberately irrelevant. Parallel tool durations are not
    // added, subtracted or mistaken for a generation interval.
    default: return state;
  }
}

export function viewRoyCodexPerformance(state) { return state.view; }
export function deriveRoyCodexPerformance(events, header = {}, inheritedEventCount = 0, evidenceForEvent) {
  let state = createRoyCodexPerformanceState(header, inheritedEventCount);
  for (const event of events ?? []) state = applyRoyCodexPerformanceEvent(state, event,
    typeof evidenceForEvent === "function" ? evidenceForEvent(state, event) : undefined);
  return viewRoyCodexPerformance(state);
}

function unknownSelection(owner, reason) {
  return { version: 2, sessionId: id(owner?.sessionId), epoch: safeUint(owner?.epoch) ? owner.epoch : 0,
    route: royPerformanceRoute(owner?.route), turn: null, step: null, coverage: zeroCoverage(),
    ...unknownStepMetrics(reason), decode: unknownRoyModelDecode() };
}

/** Never selects history, a previous route, another Session, or an older epoch. */
export function selectRoyCodexPerformance(view, current) {
  if (!royPerformanceRoute(current?.route)) return unknownSelection(current, "missing-current-route");
  if (!isRoyCodexPerformanceRoute(current.route)) return unknownSelection(current, "unsupported-route");
  if (!id(current?.sessionId) || view?.sessionId !== current.sessionId) return unknownSelection(current, "session-mismatch");
  if (!sameRoyPerformanceRoute(view.route, current.route)) return unknownSelection(current, "route-mismatch");
  if (!safeUint(view.epoch) || current.epoch !== undefined && current.epoch !== view.epoch) return unknownSelection(current, "epoch-mismatch");
  if (view.version !== 2 || !view.reference || !["unknown", "available"].includes(view.reference.state)
    || view.reference.kind !== "end-to-end-nonreasoning" || !view.statistical
    || !["unknown", "available"].includes(view.statistical.state) || view.statistical.kind !== "dsh-observed-output") {
    return unknownSelection(current, "missing-provenance");
  }
  if (view.statistical.state === "available") {
    const expected = statisticalRate(view.statistical.outputTokens, view.statistical.observedDurationMs);
    if (expected.state !== "available" || expected.tokensPerSecond !== view.statistical.tokensPerSecond) return unknownSelection(current, "missing-provenance");
  }
  if (view.reference.state === "available") {
    const expected = referenceRate(view.reference.tokens, view.reference.durationMs);
    if (expected.state !== "available" || expected.tokensPerSecond !== view.reference.tokensPerSecond) return unknownSelection(current, "missing-provenance");
  }
  // The decode contract is invariant, including for old/malformed input DTOs.
  return { ...view, decode: unknownRoyModelDecode() };
}

/**
 * Constant-memory UI fence for model/project/session ABA not recorded in the
 * log. Call invalidate(lastView) on each selection-generation change, including
 * a return to the same route. For a different Session the first matching view
 * establishes its cut; only a newer request epoch crosses it. Recreate this
 * fence when the owning project/controller generation is replaced.
 */
export function createRoyPerformanceSelectionFence() {
  let floor = null, pending = false, lastView = null;
  return {
    invalidate(view = lastView) {
      pending = true;
      floor = id(view?.sessionId) && safeUint(view?.epoch) ? { sessionId: view.sessionId, epoch: view.epoch } : null;
    },
    select(view, current) {
      const selected = selectRoyCodexPerformance(view, current);
      lastView = view ?? lastView;
      if (!pending) return selected;
      if (!view || view.sessionId !== selected.sessionId || view.epoch !== selected.epoch
        || !sameRoyPerformanceRoute(view.route, selected.route)) return selected;
      if (!floor || floor.sessionId !== selected.sessionId) {
        floor = { sessionId: selected.sessionId, epoch: selected.epoch };
        return unknownSelection(current, "selection-changed");
      }
      if (selected.epoch <= floor.epoch) return unknownSelection(current, "selection-changed");
      pending = false; floor = null;
      return selected;
    },
  };
}
