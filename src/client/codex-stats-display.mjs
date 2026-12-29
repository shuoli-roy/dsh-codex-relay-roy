/**
 * Presentation-only compatibility guard for stock DSH StatsPills.
 * The fallback count/time fold is adapted from DeepSeek Harness 0.2 StatsPills
 * (MIT, Copyright (c) 2026 DeepSeek; bundled docs/licenses/deepseek-harness-LICENSE).
 * No Session projection, billing counter, Connect data or timing source is written.
 */
import {
  createRoyPerformanceSelectionFence,
  isRoyCodexPerformanceRoute,
  royPerformanceRoute,
} from '../../codex-performance.mjs';
export const isCodexStatsRoute = isRoyCodexPerformanceRoute;

/** Stock DSH TPS display: whole tokens from 10 up, one decimal below 10. */
export function formatDshStatisticalRate(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  return value >= 10 ? String(Math.round(value)) : String(Math.round(value * 10) / 10);
}

// Wire reasons are an allowlisted diagnostic vocabulary, never message/body text.
// Decode's invariant no-generation-clock is separate from WHY a step reference
// is unavailable: a completed paired step may still provide that reference.
export const CODEX_REFERENCE_REASON_LOCALES = Object.freeze({
  'missing-current-route': 'statsRateReasonMissingRoute',
  'unsupported-route': 'statsRateReasonUnsupportedRoute',
  'missing-session': 'statsRateReasonMissingSession',
  'no-current-step': 'statsRateReasonNoStep',
  pending: 'statsRateReasonPending',
  'route-mismatch': 'statsRateReasonRouteMismatch',
  'session-mismatch': 'statsRateReasonSessionMismatch',
  'epoch-mismatch': 'statsRateReasonEpochMismatch',
  'selection-changed': 'statsRateReasonSelectionChanged',
  'historical-sample': 'statsRateReasonHistorical',
  'missing-step-boundary': 'statsRateReasonMissingBoundary',
  'ambiguous-step': 'statsRateReasonAmbiguousStep',
  'retry-or-parallel': 'statsRateReasonRetryParallel',
  interrupted: 'statsRateReasonInterrupted',
  'missing-usage': 'statsRateReasonMissingUsage',
  'invalid-usage': 'statsRateReasonInvalidUsage',
  'missing-reasoning': 'statsRateReasonMissingReasoning',
  'missing-first-token-time': 'statsRateReasonMissingFirst',
  'invalid-first-token-time': 'statsRateReasonInvalidFirst',
  'missing-timing': 'statsRateReasonMissingTiming',
  'invalid-timing': 'statsRateReasonInvalidTiming',
  'missing-provenance': 'statsRateReasonMissingProvenance',
  'no-generation-clock': 'statsRateReasonNoClock',
  'no-visible-output': 'statsRateReasonNoOutput',
});
export function codexReferenceReasonLocale(reason) {
  return typeof reason === 'string' && Object.hasOwn(CODEX_REFERENCE_REASON_LOCALES, reason)
    ? CODEX_REFERENCE_REASON_LOCALES[reason] : 'statsRateReferenceUnknown';
}

/** Observe EVERY directory notification, even an A→B→A batched before React renders. */
export function createCodexStatsSelectionTracker() {
  const fence = createRoyPerformanceSelectionFence();
  const awaitingBaseline = new Map();
  let previous, hasConfirmedRoute = false, sawUserSelection = false, sawOwnerBoundary = false;
  const invalidate = owner => {
    fence.invalidate(owner.view);
    if (owner.view?.sessionId !== owner.sessionId || !Number.isSafeInteger(owner.view?.epoch)
      || owner.view.epoch < 0) {
      // Without even an epoch baseline, a late first frame might predate the
      // selection. Consume it as a floor instead of mistaking it for new work.
      awaitingBaseline.delete(owner.sessionId); awaitingBaseline.set(owner.sessionId, true);
      while (awaitingBaseline.size > 8) awaitingBaseline.delete(awaitingBaseline.keys().next().value);
    }
  };
  return {
    observe(state, owner) {
      const route = royPerformanceRoute(state?.current);
      const key = JSON.stringify([owner.sessionId, route?.provider, route?.model]);
      const pending = state?.pending;
      const ownerChanged = previous && (previous.directory !== owner.directory
        || previous.sessionId !== owner.sessionId || previous.projectionSource !== owner.projectionSource
        || previous.sessionSource !== owner.sessionSource);
      const userSelection = pending != null && (!previous || previous.pending !== pending);
      // Lazy Directory startup can confirm the SAME already-projected route.
      // Only its first null→confirmed transition is discovery, not selection.
      // Any actual owner/source generation, pending choice or prior confirmed
      // route permanently removes that exemption (including A→null→A).
      const initialConfirmation = previous && previous.key !== key && route !== null
        && !hasConfirmedRoute && !sawUserSelection && !sawOwnerBoundary && !ownerChanged
        && !userSelection && previous.pending == null && pending == null;
      if (ownerChanged || userSelection || previous && previous.key !== key && !initialConfirmation) {
        invalidate(previous ?? owner);
      }
      if (ownerChanged) sawOwnerBoundary = true;
      if (userSelection) sawUserSelection = true;
      if (route !== null) hasConfirmedRoute = true;
      previous = { key, pending, directory: owner.directory, view: owner.view, sessionId: owner.sessionId,
        projectionSource: owner.projectionSource, sessionSource: owner.sessionSource };
    },
    select(view, current) {
      if (awaitingBaseline.has(current.sessionId) && view?.sessionId === current.sessionId
        && Number.isSafeInteger(view.epoch) && view.epoch >= 0) {
        fence.invalidate(view); awaitingBaseline.delete(current.sessionId);
      }
      return fence.select(view, current);
    },
  };
}

/** Stock's window fallback, retaining its counts, whole-log time and TTFT semantics. */
export function fallbackSessionStats(nodes) {
  const turns = new Set();
  let steps = 0, llmMs = 0, toolMs = 0, ttftMs = 0, ttftSteps = 0;
  for (const node of nodes ?? []) {
    if (node.kind === 'tool-result') {
      if (node.callTime !== null) toolMs += Math.max(0, node.time - node.callTime);
      continue;
    }
    if (node.kind !== 'assistant') continue;
    turns.add(node.turn); steps += 1;
    const timing = node.timing;
    if (timing !== undefined && timing.stepStartTime !== null) {
      llmMs += Math.max(0, timing.completedTime - timing.stepStartTime);
    }
    if (timing !== undefined && timing.stepStartTime !== null && timing.firstTokenTime !== null) {
      ttftMs += Math.max(0, timing.firstTokenTime - timing.stepStartTime);
      ttftSteps += 1;
    }
  }
  return { turns: turns.size, steps, llmMs, toolMs, ttftMs, ttftSteps, decodeMs: 0, decodeTokens: 0 };
}

/** NoGenericScalarUnsafeRate: a scalar historical decode ratio is never current Codex TPS. */
export function maskCodexSessionStats(projected, nodes) {
  const stats = projected ?? fallbackSessionStats(nodes);
  return { ...stats, decodeMs: 0, decodeTokens: 0 };
}
