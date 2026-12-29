import test from "node:test";
import assert from "node:assert/strict";
import { CodexTurnUsageAccumulator } from "../codex-usage.mjs";
import {
  createRoyCodexPerformanceState, applyRoyCodexPerformanceEvent, viewRoyCodexPerformance,
  deriveRoyCodexPerformance, deriveRoyCodexStepReference, deriveRoyPerformanceReference,
  selectRoyCodexPerformance, createRoyPerformanceSelectionFence, royPerformanceUsage,
} from "../codex-performance.mjs";

const relay = { provider: "relay-codex", model: "model-a" };
const connect = { provider: "openai-codex", model: "model-a" };
const usage = () => ({ inputTokens: 100, outputTokens: 481, reasoningTokens: 386, totalTokens: 581 });
function fixture(route = relay, options = {}) {
  let seq = options.seq ?? 0;
  const event = (type, data, time) => ({ seq: seq++, type, data, time });
  const events = [event("turn/start", { turn: 1 }, 0), event("step/start", { turn: 1, step: 1 }, 1000),
    event("request/header", { header: { config: route }, reason: "initial" }, 1001),
    event("request/context", route, 1002)];
  events.push(...(options.middle ?? []).map(value => ({ ...value, seq: seq++ })));
  const message = { source: { kind: "model", ...route } };
  // Reading either body or compact stream would fail this regression.
  Object.defineProperty(message, "content", { get() { throw new Error("Must not inspect message text"); } });
  const data = { turn: 1, step: 1, message, usage: options.usage === undefined ? usage() : options.usage };
  Object.defineProperty(data, "stream", { get() { throw new Error("Must not inspect stream text"); } });
  const completion = options.end ?? 51000;
  events.push(event("assistant/message", data, completion));
  events.push(event("step/end", { turn: 1, step: 1 }, options.stepEnd ?? completion + 1));
  const view = () => deriveRoyCodexPerformance(events, { id: options.sessionId ?? "session-a" });
  return { events, data, view, event };
}
function assertUnknown(view, reason) {
  assert.equal(view.decode.state, "unknown"); assert.equal(view.decode.reason, "no-generation-clock");
  assert.equal(view.reference.state, "unknown");
  assert.equal(view.reference.kind, "end-to-end-nonreasoning");
  if (reason) assert.equal(view.reference.reason, reason);
  for (const key of ["tokens", "durationMs", "tokensPerSecond"]) assert.equal(Object.hasOwn(view.reference, key), false);
}

test("both Codex providers expose only explicitly labelled full-step reference, never decode", () => {
  for (const route of [relay, connect]) {
    const f = fixture(route); const before = { ...f.data.usage };
    const result = f.view();
    assert.deepEqual(result.decode, { state: "unknown", reason: "no-generation-clock" });
    assert.deepEqual(result.reference, { state: "available", kind: "end-to-end-nonreasoning",
      tokens: 95, durationMs: 50001, tokensPerSecond: 95 / 50001 * 1000, reason: "end-to-end-reference" });
    assert.deepEqual(result.coverage, { matchedSteps: 1, timedSteps: 1, knownOutputSteps: 1 });
    assert.deepEqual(f.data.usage, before, "real billed output/reasoning counters are unchanged");
    assert.equal(result.route.provider, route.provider); assert.equal(result.epoch, 2);
  }
});

test("output-minus-reasoning needs two explicit safe fields; every supplied billing counter is guarded", () => {
  for (const field of ["inputTokens", "outputTokens", "totalTokens", "cacheReadTokens", "cacheWriteTokens", "reasoningTokens"]) {
    for (const bad of [Number.MAX_SAFE_INTEGER + 1, Infinity, NaN, -1, 0.1, "123", null, undefined]) {
      const badUsage = { ...usage(), [field]: bad };
      assertUnknown(fixture(relay, { usage: badUsage }).view(), "invalid-usage");
    }
  }
  const missing = usage(); delete missing.reasoningTokens;
  assertUnknown(fixture(relay, { usage: missing }).view(), "missing-reasoning");
  assertUnknown(fixture(relay, { usage: null }).view(), "missing-usage");
  assertUnknown(fixture(relay, { usage: { outputTokens: 10 } }).view(), "missing-reasoning");
  assertUnknown(fixture(relay, { usage: Object.create({ outputTokens: 10, reasoningTokens: 1 }) }).view(), "missing-usage");
  assertUnknown(fixture(relay, { usage: { outputTokens: 10, reasoningTokens: 11 } }).view(), "invalid-usage");
  assertUnknown(fixture(relay, { usage: { outputTokens: 10, reasoningTokens: 1, totalTokens: 9 } }).view(), "invalid-usage");
  assertUnknown(fixture(relay, { usage: { inputTokens: Number.MAX_SAFE_INTEGER, outputTokens: 10, reasoningTokens: 1 } }).view(), "invalid-usage");
  assertUnknown(fixture(relay, { usage: { outputTokens: 0, reasoningTokens: 0 } }).view(), "no-visible-output");
  assertUnknown(fixture(relay, { usage: { outputTokens: Number.MAX_SAFE_INTEGER, reasoningTokens: 0 }, end: 1001 }).view(), "invalid-timing");
  assert.deepEqual(royPerformanceUsage({ outputTokens: 10, reasoningTokens: 0 }), { tokens: 10 }, "explicit zero is allowed, never inferred");
});

test("cache-heavy disjoint native billing stays legal and byte-for-byte unchanged, never enters numerator", () => {
  const native = { inputTokens: 1437580, cachedInputTokens: 1122176, cacheWriteInputTokens: 0,
    outputTokens: 22004, reasoningOutputTokens: 19000 };
  const nativeBytes = JSON.stringify(native); const accumulator = new CodexTurnUsageAccumulator();
  assert.equal(accumulator.observe({ total: native, last: native }), true);
  const ledger = Object.freeze(accumulator.usage);
  assert.deepEqual(ledger, { inputTokens: 315404, cacheReadTokens: 1122176, cacheWriteTokens: 0,
    outputTokens: 22004, reasoningTokens: 19000, totalTokens: 1459584 });
  assert.equal(JSON.stringify(native), nativeBytes);
  const bytes = JSON.stringify(ledger); const result = fixture(relay, { usage: ledger }).view();
  assert.equal(result.reference.state, "available"); assert.equal(result.reference.tokens, 3004);
  assert.equal(result.reference.tokensPerSecond, 3004 / 50001 * 1000); assert.equal(JSON.stringify(ledger), bytes);
  const hugeCache = { inputTokens: 7000000, cacheReadTokens: 107000000, outputTokens: 481, reasoningTokens: 386, totalTokens: 114000481 };
  assert.equal(fixture(connect, { usage: hugeCache }).view().reference.tokens, 95);
  assertUnknown(fixture(relay, { usage: { ...ledger, totalTokens: 1459583 } }).view(), "invalid-usage");
});

test("missing/zero/reversed/unsafe/fractional timestamps cannot invent an interval", () => {
  for (const bad of [undefined, null, -1, 1.2, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1, "1000"]) {
    const f = fixture(); f.events[1].time = bad; assertUnknown(f.view());
  }
  for (const bad of [undefined, null, -1, 1.2, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1, "51000", 999, 1000]) {
    const f = fixture(); f.events.at(-2).time = bad; assertUnknown(f.view());
  }
});

test("retry, interrupted and overlapping steps are unknown; native parallel tools share the enclosing wall clock", () => {
  const retry = fixture(relay, { middle: [{ type: "assistant/attempt", data: { turn: 1, step: 1 }, time: 2000 }] });
  assertUnknown(retry.view(), "retry-or-parallel");
  const interrupted = fixture(); interrupted.data.interrupted = true; assertUnknown(interrupted.view(), "interrupted");
  const overlap = fixture(relay, { middle: [{ type: "step/start", data: { turn: 1, step: 1 }, time: 1100 }] });
  assertUnknown(overlap.view(), "ambiguous-step");
  const parallelTools = fixture(relay, { middle: [
    { type: "tool/call", data: { turn: 1, step: 1 }, time: 1100 },
    { type: "tool/call", data: { turn: 1, step: 1 }, time: 1200 },
    { type: "tool/result", data: { turn: 1, step: 1 }, time: 50000 },
  ] });
  assert.equal(parallelTools.view().reference.state, "available");
  assert.equal(parallelTools.view().reference.durationMs, 50001);
  assert.equal(parallelTools.view().decode.state, "unknown");
});

test("Tools after assistant settlement do not alter the reference denominator or billing", () => {
  const f = fixture(); const original = f.view();
  f.events.push(f.event("tool/call", { turn: 1, step: 1 }, 51002),
    f.event("tool/call", { turn: 1, step: 1 }, 51003), f.event("tool/result", { turn: 1, step: 1 }, 99999999));
  assert.deepEqual(f.view(), original);
});

test("missing boundary, mismatched provider/model/turn/step and generic providers are not current Codex samples", () => {
  for (const source of [{ ...relay, provider: "openai-codex" }, { ...relay, model: "model-b" }, {}, null]) {
    const f = fixture(); f.data.message.source = source; assertUnknown(f.view(), "route-mismatch");
  }
  const orphan = fixture(); orphan.events.splice(1, 1); assertUnknown(orphan.view(), "missing-step-boundary");
  for (const pos of [{ turn: 2 }, { step: 2 }]) {
    const f = fixture(); Object.assign(f.data, pos); assertUnknown(f.view());
  }
  assertUnknown(fixture({ provider: "generic", model: "m" }).view(), "unsupported-route");
  const f = fixture(); assertUnknown(deriveRoyCodexPerformance(f.events), "missing-session");
});

test("current route has no right to the three old samples; header/context ABA resets exact epoch and coverage", () => {
  const f = fixture(); const oldA = f.view();
  assertUnknown(selectRoyCodexPerformance(oldA, { sessionId: "session-a", route: { ...relay, model: "model-b" } }), "route-mismatch");
  f.events.push(f.event("request/header", { header: { config: { ...relay, model: "model-b" } }, reason: "change" }, 52000));
  assertUnknown(f.view(), "no-current-step");
  f.events.push(f.event("request/context", { ...relay, model: "model-b" }, 52001));
  const epochB = f.view().epoch;
  f.events.push(f.event("request/header", { header: { config: relay }, reason: "change" }, 53000));
  const newA = f.view(); assertUnknown(newA, "no-current-step");
  assert.ok(newA.epoch > epochB && epochB > oldA.epoch);
  assert.deepEqual(newA.coverage, { matchedSteps: 0, timedSteps: 0, knownOutputSteps: 0 });
  assertUnknown(selectRoyCodexPerformance(oldA, { sessionId: "session-a", route: relay, epoch: newA.epoch }), "epoch-mismatch");
});

test("new step/turn is pending instead of lending the preceding completed rate", () => {
  const f = fixture(); assert.equal(f.view().reference.state, "available");
  f.events.push(f.event("step/start", { turn: 1, step: 2 }, 52000)); assertUnknown(f.view(), "pending");
  f.events.push(f.event("step/end", { turn: 1, step: 2 }, 53000)); assertUnknown(f.view(), "interrupted");
  f.events.push(f.event("turn/start", { turn: 2 }, 54000)); assertUnknown(f.view(), "pending");
  assert.deepEqual(f.view().coverage, { matchedSteps: 0, timedSteps: 0, knownOutputSteps: 0 });
});

test("replay is deterministic, duplicates are ignored, inherited prefix is not this Session's performance", () => {
  const f = fixture(); let state = createRoyCodexPerformanceState({ id: "session-a" });
  for (const event of f.events) state = applyRoyCodexPerformanceEvent(state, event);
  assert.deepEqual(viewRoyCodexPerformance(state), f.view());
  const checkpoint = JSON.parse(JSON.stringify(state));
  for (const event of f.events) assert.equal(applyRoyCodexPerformanceEvent(checkpoint, event), checkpoint);
  const replayed = applyRoyCodexPerformanceEvent(checkpoint, f.event("tool/result", {}, 999999999));
  assert.equal(viewRoyCodexPerformance(replayed), checkpoint.view, "irrelevant events keep raw wire view identity");
  const inherited = deriveRoyCodexPerformance(f.events, { id: "child" }, f.events.length);
  assertUnknown(inherited, "missing-current-route"); assert.equal(inherited.sessionId, "child");
});

test("session/project/model-selection fence rejects rapid Session and route ABA, no historical slot cache", () => {
  const a = fixture(relay).view(), b = fixture(connect, { sessionId: "session-b" }).view();
  const fence = createRoyPerformanceSelectionFence(); const ownerA = { sessionId: "session-a", route: relay };
  const ownerB = { sessionId: "session-b", route: connect };
  assert.equal(fence.select(a, ownerA).reference.state, "available");
  fence.invalidate(a); assertUnknown(fence.select(a, ownerA), "selection-changed"); // model A -> B -> A without a new request
  assertUnknown(fence.select(b, ownerB), "selection-changed"); // first B view sets its cut
  fence.invalidate(b); assertUnknown(fence.select(a, ownerA), "selection-changed"); // Session A -> B -> A
  const f = fixture(); f.events.push(f.event("request/header", { header: { config: relay }, reason: "resume" }, 52000));
  const fresh = f.view(); assertUnknown(fence.select(fresh, ownerA), "no-current-step");
  assertUnknown(selectRoyCodexPerformance(a, ownerB), "session-mismatch");
});

test("a proven true generic one-call first-NONreasoning interval remains reference, never model decode", () => {
  const owner = { sessionId: "s", epoch: 1, route: { provider: "generic", model: "m" }, turn: 1, step: 1 };
  const evidence = { owner, scope: "single-api-call", completed: true, callCount: 1, retried: false, parallel: false,
    internalTools: false, usage: { outputTokens: 100, reasoningTokens: 20 },
    provenance: { usage: "provider-single-api-call", complete: true, outputIncludesReasoning: true, nonReasoningScope: "visible-output" },
    timing: { kind: "first-nonreasoning-to-completion", complete: true, clock: "monotonic", source: "independent-call-clock",
      inputStartMs: 100, firstNonReasoningMs: 1100, completionMs: 2100, firstNonReasoningAligned: true } };
  const result = deriveRoyPerformanceReference(evidence, owner);
  assert.deepEqual(result, { state: "available", kind: "observed-nonreasoning", reason: "observed-nonreasoning-reference",
    tokens: 80, durationMs: 1000, tokensPerSecond: 80 });
  for (const change of [e => { delete e.provenance; }, e => { e.callCount = 2; }, e => { e.parallel = true; },
    e => { e.retried = true; }, e => { e.timing.firstNonReasoningAligned = false; },
    e => { delete e.usage.reasoningTokens; }, e => { e.internalTools = true; }]) {
    const value = structuredClone(evidence); change(value); assert.equal(deriveRoyPerformanceReference(value, owner).state, "unknown");
  }
  for (const route of [relay, connect]) {
    const codexOwner = { ...owner, route };
    assert.equal(deriveRoyPerformanceReference({ ...evidence, owner: codexOwner }, codexOwner).reason, "no-generation-clock");
  }
  assert.equal(deriveRoyCodexStepReference({ route: relay, usage: evidence.usage, startTime: 100, completionTime: 2100 }).kind,
    "end-to-end-nonreasoning");
});
