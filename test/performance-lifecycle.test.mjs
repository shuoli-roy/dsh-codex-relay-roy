import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createRoyCodexPerformanceState, applyRoyCodexPerformanceEvent, deriveRoyCodexPerformance,
} from "../codex-performance.mjs";
import "./performance-peer-mocks.mjs";
const { royCodexPerformanceProjectionDefinition: unit } = await import("../codex-performance-projection.mjs");

// This is the user's actual two-Turn Roy10 Luna event topology, not a fabricated
// one-assistant-per-step fixture. Only numeric timing/usage and route identity
// survived the allowlist; the Session id is anonymized. No body/replay/auth data.
const fixtureUrl = new URL("./performance-luna-numeric.json", import.meta.url);
const fixture = JSON.parse(readFileSync(fixtureUrl, "utf8"));
const route = { provider: "relay-codex", model: "gpt-6-luna" };
function copy() { return structuredClone(fixture); }
function fold(value) { return deriveRoyCodexPerformance(value.events, value.header); }
function unknown(view, reason) {
  assert.deepEqual(view.decode, { state: "unknown", reason: "no-generation-clock" });
  assert.equal(view.reference.state, "unknown");
  if (reason) assert.equal(view.reference.reason, reason);
  assert.equal(Object.hasOwn(view.reference, "tokensPerSecond"), false);
}

test("actual Roy10 two-Turn native tool sidecars preserve the full step lifecycle and final usage", () => {
  const before = JSON.stringify(fixture); let state = createRoyCodexPerformanceState(fixture.header);
  const completed = [];
  for (const event of fixture.events) {
    state = applyRoyCodexPerformanceEvent(state, event);
    if ([31, 34, 37, 40, 43, 46, 57, 60, 63].includes(event.seq)) {
      assert.ok(state.openStep, `native activity sidecar ${event.seq} cannot close its root step`);
      assert.deepEqual(state.openStep.route, route);
    }
    if (event.seq === 49 || event.seq === 66) {
      assert.ok(state.openStep, "usage settlement is a candidate; step/end owns closure");
      unknown(state.view, "pending");
    }
    if (event.type === "step/end") completed.push(state.view);
    assert.equal(unit.stateSchema.safeParse(state).success, true, `checkpoint after actual seq ${event.seq}`);
  }
  assert.equal(completed.length, 2);
  for (const [index, expected] of [
    { tokens: 1323, durationMs: 35391 },
    { tokens: 925, durationMs: 43759 },
  ].entries()) {
    const view = completed[index];
    assert.deepEqual(view.decode, { state: "unknown", reason: "no-generation-clock" });
    assert.deepEqual(view.reference, { state: "available", kind: "end-to-end-nonreasoning", ...expected,
      tokensPerSecond: expected.tokens / expected.durationMs * 1000, reason: "end-to-end-reference" });
    assert.deepEqual(view.coverage, { matchedSteps: 1, timedSteps: 1, knownOutputSteps: 1 });
  }
  assert.equal(state.view.epoch, 26); assert.equal(state.view.turn, 2); assert.equal(state.view.step, 1);
  assert.deepEqual(state.view.reference, completed[1].reference);
  assert.equal(JSON.stringify(fixture), before, "original billing, source and timestamps remain byte-identical");
});

test("actual native tools are inside the single step wall clock, not independently summed or called decode", () => {
  const value = copy();
  for (const event of value.events) {
    if (event.type === "tool/result") event.time = event.data.turn === 1 ? 1792150803400 : 1792150885900;
    if (event.type === "assistant/message" && !event.data.usage) event.data.message.source.model = route.model;
  }
  const result = fold(value);
  assert.equal(result.reference.state, "available");
  assert.equal(result.reference.durationMs, 43759); assert.equal(result.reference.tokens, 925);
  assert.deepEqual(result.decode, { state: "unknown", reason: "no-generation-clock" });
});

test("actual topology derives only numeric/route metadata and never reads body, stream, replay or Tool payloads", () => {
  const value = copy(); const forbidden = () => { throw new Error("Forbidden non-numeric payload read"); };
  for (const event of value.events) {
    if (event.type === "assistant/message") {
      Object.defineProperty(event.data, "stream", { get: forbidden });
      Object.defineProperty(event.data.message, "content", { get: forbidden });
      Object.defineProperty(event.data.message.source, "replayState", { get: forbidden });
    }
    if (event.type === "tool/call" || event.type === "tool/result") {
      for (const key of ["name", "arguments", "message", "meta"]) Object.defineProperty(event.data, key, { get: forbidden });
    }
  }
  const result = fold(value);
  assert.equal(result.reference.state, "available"); assert.equal(result.reference.tokens, 925);
});

test("actual second Turn cannot borrow the first Turn's output when final usage is missing or unsafe", () => {
  for (const [mutate, reason] of [
    [data => { delete data.usage; }, "missing-usage"],
    [data => { delete data.usage.reasoningTokens; }, "missing-reasoning"],
    [data => { data.usage.outputTokens = Number.MAX_SAFE_INTEGER + 1; }, "invalid-usage"],
    [data => { data.message.source.model = "wrong-model"; }, "route-mismatch"],
    [data => { data.interrupted = true; }, "interrupted"],
  ]) {
    const value = copy(); mutate(value.events.find(event => event.seq === 66).data);
    unknown(fold(value), reason);
  }
});

test("actual topology still rejects real retry, overlapping step and multiple usage settlements", () => {
  for (const [extra, reason] of [
    [{ type: "assistant/attempt", data: { turn: 2, step: 1 } }, "retry-or-parallel"],
    [{ type: "step/start", data: { turn: 2, step: 1 } }, "ambiguous-step"],
    [{ type: "assistant/message", data: structuredClone(fixture.events.find(event => event.seq === 66).data) }, "ambiguous-step"],
  ]) {
    const value = copy(); const at = value.events.findIndex(event => event.seq === 66);
    value.events.splice(at, 0, { ...extra, time: value.events[at].time - 1 });
    value.events.forEach((event, seq) => { event.seq = seq; });
    unknown(fold(value), reason);
  }
});

test("usage before a missing step/end is not falsely available; final settlement time must fit the whole step", () => {
  const missing = copy(); missing.events = missing.events.filter(event => event.seq !== 67);
  unknown(fold(missing), "interrupted");
  for (const bad of [undefined, -1, Number.MAX_SAFE_INTEGER + 1, 1792150842170, 1792150885931]) {
    const value = copy(); value.events.find(event => event.seq === 66).time = bad;
    unknown(fold(value));
  }
});

test("foreign or duplicate final usage cannot replace a confirmed current-route candidate", () => {
  let state = createRoyCodexPerformanceState(fixture.header);
  for (const event of fixture.events.filter(event => event.seq <= 66)) state = applyRoyCodexPerformanceEvent(state, event);
  const confirmed = state.openStep.settlement;
  const final = fixture.events.find(event => event.seq === 66);
  assert.equal(confirmed.tokens, 925);
  assert.equal(applyRoyCodexPerformanceEvent(state, final), state, "exact replay seq is idempotent");
  const foreign = structuredClone(final); foreign.seq = 67;
  foreign.data.message.source = { kind: "model", provider: "foreign-provider", model: "foreign-model" };
  foreign.data.usage = { outputTokens: 999999, reasoningTokens: 1 };
  state = applyRoyCodexPerformanceEvent(state, foreign);
  assert.equal(state.openStep.settlement, confirmed, "foreign real usage never overwrites confirmed root usage");
  state = applyRoyCodexPerformanceEvent(state, { ...fixture.events.find(event => event.seq === 67), seq: 68 });
  unknown(state.view, "ambiguous-step");
});

test("failed step clock, interrupted Turn and usage-only Host messages remain unknown without inventing a call", () => {
  const failedEnd = copy(); failedEnd.events.find(event => event.seq === 67).time = 1792150842171;
  unknown(fold(failedEnd), "invalid-timing");
  for (const kind of ["aborted", "interrupted", "error", "blocked"]) {
    const failedTurn = copy(); failedTurn.events.find(event => event.seq === 68).data.reason = { kind };
    unknown(fold(failedTurn), "interrupted");
  }
  const usageOnly = copy(); usageOnly.events = usageOnly.events.filter(event => [26, 27, 66].includes(event.seq));
  unknown(fold(usageOnly), "missing-step-boundary");
  const noActualCall = copy(); noActualCall.events = noActualCall.events.filter(event => event.seq === 66);
  noActualCall.events[0].data.message.source.model = "NoActualCall";
  unknown(fold(noActualCall), "missing-step-boundary");
});

test("stateVersion 3 refolds old v1/v2 cache; actual open-step checkpoint tail equals full replay", () => {
  assert.equal(unit.stateVersion, 3, "v1/v2 caches must be refolded from zero by the SDK version gate");
  let state = unit.init(fixture.header, 0);
  for (const event of fixture.events.filter(event => event.seq <= 65)) state = unit.apply(state, event);
  assert.ok(state.openStep); state = unit.stateSchema.parse(JSON.parse(JSON.stringify(state)));
  for (const event of fixture.events.filter(event => event.seq > 65)) state = unit.apply(state, event);
  assert.deepEqual(state.view, fold(fixture));
  assert.equal(unit.wire.viewSchema.safeParse(state.view).success, true);
  assert.doesNotMatch(JSON.stringify(state), /replayState|content|arguments|threadId|turnId|itemId/);
});
