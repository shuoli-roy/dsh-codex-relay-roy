// Codex's inputTokens includes cached input; DSH's TokenUsage buckets are disjoint.
const FIELDS = ["inputTokens", "cachedInputTokens", "cacheWriteInputTokens", "outputTokens", "reasoningOutputTokens"];

function breakdown(value) {
  if (!value || typeof value !== "object") return null;
  const fields = {};
  for (const field of FIELDS) {
    const n = value[field] ?? 0;
    if (!Number.isSafeInteger(n) || n < 0) return null;
    fields[field] = n;
  }
  if (fields.cachedInputTokens + fields.cacheWriteInputTokens > fields.inputTokens
    || fields.reasoningOutputTokens > fields.outputTokens) return null;
  return fields;
}

function difference(after, before) {
  const delta = {};
  for (const field of FIELDS) {
    delta[field] = after[field] - before[field];
    if (!Number.isSafeInteger(delta[field]) || delta[field] < 0) return null;
  }
  if (delta.cachedInputTokens + delta.cacheWriteInputTokens > delta.inputTokens
    || delta.reasoningOutputTokens > delta.outputTokens) return null;
  return delta;
}

/** Per-DSH-turn accounting from Codex cumulative thread totals, never lifetime totals. */
export class CodexTurnUsageAccumulator {
  constructor(previousThreadTotal) {
    this.lastTotal = breakdown(previousThreadTotal);
    this.seen = false;
    this.totals = Object.fromEntries(FIELDS.map(field => [field, 0]));
  }

  observe(tokenUsage) {
    const total = breakdown(tokenUsage?.total);
    const last = breakdown(tokenUsage?.last);
    if (!last) return false;
    // The first update for an imported/resumed thread may contain historical
    // lifetime usage. In the absence of a baseline, bill only the last call.
    const delta = total && this.lastTotal ? difference(total, this.lastTotal) ?? last : last;
    this.lastTotal = total;
    if (!delta || FIELDS.every(field => delta[field] === 0)) return false;
    for (const field of FIELDS) {
      const next = this.totals[field] + delta[field];
      if (!Number.isSafeInteger(next)) return false;
    }
    for (const field of FIELDS) this.totals[field] += delta[field];
    this.seen = true;
    return true;
  }

  get usage() {
    if (!this.seen) return undefined;
    const { inputTokens, cachedInputTokens, cacheWriteInputTokens, outputTokens, reasoningOutputTokens } = this.totals;
    const totalTokens = inputTokens + outputTokens;
    return {
      inputTokens: inputTokens - cachedInputTokens - cacheWriteInputTokens,
      cacheReadTokens: cachedInputTokens,
      cacheWriteTokens: cacheWriteInputTokens,
      outputTokens,
      reasoningTokens: reasoningOutputTokens,
      ...(Number.isSafeInteger(totalTokens) ? { totalTokens } : {}),
    };
  }
}

// Native protocol parsing is deliberately stricter than billing compatibility.
// 0.162 recompute_token_usage puts a context estimate only in last.totalTokens;
// missing input counters or that estimate-only shape cannot establish measured zero.
export function codexNativeUsageParts(tokenUsage) {
  const parse = value => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    if (FIELDS.some(field => field !== "cacheWriteInputTokens" && !Object.hasOwn(value, field))) return null;
    const parsed = breakdown(value);
    const totalTokens = value.totalTokens;
    return parsed && Number.isSafeInteger(totalTokens) && totalTokens >= 0
      ? { ...parsed, totalTokens } : null;
  };
  const last = parse(tokenUsage?.last);
  const total = parse(tokenUsage?.total);
  return last && total ? { last, total } : null;
}

function occupancy(usedTokens, contextWindow) {
  if (!Number.isSafeInteger(contextWindow) || contextWindow <= 0) return null;
  return { usedTokens, contextWindow, percent: Math.min(100, Math.round(usedTokens / contextWindow * 100)) };
}

/** Last inference prefill, never a cumulative accounting counter or a fake zero. */
export function codexContextUsage(tokenUsage) {
  const parts = codexNativeUsageParts(tokenUsage);
  return parts && parts.last.inputTokens > 0
    ? occupancy(parts.last.inputTokens, tokenUsage.modelContextWindow) : null;
}

/** A shape, NOT proof of provenance: callers must confirm the compaction lifecycle. */
export function codexCompactionContextUsage(tokenUsage) {
  const parts = codexNativeUsageParts(tokenUsage);
  return parts && FIELDS.every(field => parts.last[field] === 0) && parts.last.totalTokens > 0
    ? occupancy(parts.last.totalTokens, tokenUsage.modelContextWindow) : null;
}
