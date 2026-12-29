import { z } from "zod";
import * as llm from "@deepseek-ai/dsh-llm";
import {
  ROY_CODEX_PERFORMANCE_KEY, ROY_PERFORMANCE_REASONS,
  createRoyCodexPerformanceState, applyRoyCodexPerformanceEvent, viewRoyCodexPerformance, sameRoyPerformanceRoute,
} from "./codex-performance.mjs";

// Separate custom projection. Do not modify sessionStats, usage, timestamps,
// surface nodes, the SDK registry, or the agent's request/billing records.
const uint = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const identity = z.string().min(1).max(256).regex(/^[^\x00-\x1f\x7f]+$/).refine(value => value.trim().length > 0);
const route = z.object({ provider: identity, model: identity }).strict();
const coverage = z.object({ matchedSteps: uint, timedSteps: uint, knownOutputSteps: uint }).strict()
  .refine(value => value.timedSteps <= value.matchedSteps && value.knownOutputSteps <= value.matchedSteps);
const reference = z.discriminatedUnion("state", [
  z.object({ state: z.literal("unknown"), kind: z.literal("end-to-end-nonreasoning"),
    reason: z.enum(ROY_PERFORMANCE_REASONS) }).strict(),
  z.object({ state: z.literal("available"), kind: z.literal("end-to-end-nonreasoning"),
    tokens: uint.min(1), durationMs: uint.min(1), tokensPerSecond: z.number().positive().max(Number.MAX_SAFE_INTEGER),
    reason: z.literal("end-to-end-reference") }).strict()
    .refine(value => value.tokensPerSecond === value.tokens / value.durationMs * 1000),
]);

const statistical = z.discriminatedUnion("state", [
  z.object({ state: z.literal("unknown"), kind: z.literal("dsh-observed-output"), reason: z.enum(ROY_PERFORMANCE_REASONS) }).strict(),
  z.object({ state: z.literal("available"), kind: z.literal("dsh-observed-output"), outputTokens: uint,
    observedDurationMs: uint.min(1), tokensPerSecond: z.number().nonnegative().max(Number.MAX_SAFE_INTEGER),
    reason: z.literal("dsh-observed-output-reference") }).strict()
    .refine(value => value.tokensPerSecond === value.outputTokens / (value.observedDurationMs / 1000)),
]);

export const royCodexPerformanceViewSchema = z.object({
  version: z.literal(2), sessionId: identity.nullable(), epoch: uint, route: route.nullable(),
  turn: uint.nullable(), step: uint.nullable(),
  decode: z.object({ state: z.literal("unknown"), reason: z.literal("no-generation-clock") }).strict(),
  reference, statistical, coverage,
}).strict();

export const royCodexPerformanceStateSchema = z.object({
  lastSeq: z.number().int().min(-1).max(Number.MAX_SAFE_INTEGER), inheritedEventCount: uint,
  openStep: z.object({ turn: uint, step: uint, startTime: uint.nullable(), route: route.nullable(), epoch: uint,
    observed: z.boolean(), retried: z.boolean(), ambiguous: z.boolean(), headerSeen: z.boolean(), interrupted: z.boolean(),
    settlement: z.object({ time: uint.nullable(), tokens: uint.nullable(), reason: z.enum(ROY_PERFORMANCE_REASONS).nullable(),
      outputTokens: uint.nullable(), outputReason: z.enum(ROY_PERFORMANCE_REASONS).nullable(), firstTokenTime: uint.nullable(),
      firstTokenReason: z.enum(["missing-first-token-time", "invalid-first-token-time"]).nullable() })
      .strict().refine(value => (value.reason === null ? value.tokens !== null : value.tokens === null)
        && (value.outputReason === null ? value.outputTokens !== null : value.outputTokens === null)
        && (value.firstTokenReason === null ? value.firstTokenTime !== null : value.firstTokenTime === null)).nullable(),
  }).strict().nullable(),
  view: royCodexPerformanceViewSchema,
}).strict();

/**
 * Host-only adapter around the official SDK helper. The pure fold never reads
 * stream/body data and does not trust first-token fields embedded in an event.
 * The extractor is injectable solely for offline proof against the SDK export.
 */
export function createRoyCodexPerformanceHostApply(extractFirstTokenTime = llm.assistantStreamFirstTokenTime) {
  return (state, event) => {
    const open = state.openStep, data = event?.data;
    let evidence;
    if (event?.type === "assistant/message" && data?.usage !== undefined && open && open.settlement === null
      && event.seq > state.lastSeq && data.turn === open.turn && data.step === open.step
      && sameRoyPerformanceRoute(state.view.route, data.message?.source)
      && sameRoyPerformanceRoute(state.view.route, open.route) && state.view.epoch === open.epoch) {
      evidence = { kind: "sdk-first-token-time", eventSeq: event.seq, epoch: state.view.epoch,
        turn: data.turn, step: data.step, firstTokenTime: null, reason: "missing-first-token-time" };
      if (typeof extractFirstTokenTime === "function") {
        try {
          const first = extractFirstTokenTime(data.stream ?? []);
          if (first !== undefined && first !== null) {
            if (Number.isSafeInteger(first) && first >= 0) evidence = { ...evidence, firstTokenTime: first, reason: null };
            else evidence.reason = "invalid-first-token-time";
          }
        } catch { evidence.reason = "invalid-first-token-time"; }
      }
    }
    return applyRoyCodexPerformanceEvent(state, event, evidence);
  };
}

/** Matches the inspected .2 SessionProjection registration contract exactly. */
export const royCodexPerformanceProjectionDefinition = {
  key: ROY_CODEX_PERFORMANCE_KEY,
  // v1 lost sidecar lifecycles; v2 lacked observed-output evidence. Both must
  // refold from seq 0 through the SDK cache version gate, never migrate a rate.
  stateVersion: 3,
  stateSchema: royCodexPerformanceStateSchema,
  init: createRoyCodexPerformanceState,
  apply: createRoyCodexPerformanceHostApply(),
  wire: { viewSchema: royCodexPerformanceViewSchema, view: viewRoyCodexPerformance },
};

/** Optional service registration; unmount disposes the same injected fiber. */
export function registerRoyCodexPerformanceProjection(ctx) {
  if (typeof ctx?.inject !== "function") return () => {};
  const fiber = ctx.inject(["sessionProjections"], scope => {
    scope.sessionProjections.register(royCodexPerformanceProjectionDefinition);
  });
  return () => fiber.dispose();
}
