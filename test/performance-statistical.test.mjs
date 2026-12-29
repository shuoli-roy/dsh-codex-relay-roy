import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { officialPerformanceHelperAvailable } from "./performance-peer-mocks.mjs";
import { createRoyCodexPerformanceState, applyRoyCodexPerformanceEvent, deriveRoyCodexPerformance,
  selectRoyCodexPerformance } from "../codex-performance.mjs";
const { royCodexPerformanceProjectionDefinition: unit, createRoyCodexPerformanceHostApply } = await import("../codex-performance-projection.mjs");
const { assistantStreamFirstTokenTime } = await import("@deepseek-ai/dsh-llm");
const sdkOnly = { skip: officialPerformanceHelperAvailable ? false : "Optional unmodified official SDK reference is unavailable" };
const route = { provider: "relay-codex", model: "metric-model" };
function samples() {
  return [
    { seq: 0, type: "step/start", time: 1000, data: { turn: 1, step: 1 } },
    { seq: 1, type: "request/header", time: 1001, data: { header: { config: route } } },
    { seq: 2, type: "assistant/message", time: 1500, data: { turn: 1, step: 1, message: { source: { provider: "relay-codex", model: "codex" } } } },
    { seq: 3, type: "tool/call", time: 1501, data: { turn: 1, step: 1 } },
    { seq: 4, type: "tool/result", time: 2499, data: { turn: 1, step: 1 } },
    { seq: 5, type: "assistant/message", time: 3000, data: { turn: 1, step: 1,
      message: { source: { kind: "model", ...route } }, usage: { outputTokens: 100, reasoningTokens: 80 },
      stream: [{ type: "reasoning-chunks", time0: 2500, index: 0, dt: [], texts: ["dummy"] }] } },
    { seq: 6, type: "step/end", time: 8000, data: { turn: 1, step: 1 } },
  ];
}
const owner = { id: "numeric-statistical-test" };
function evidence(state, event, firstTokenTime = 2500) {
  return { kind: "sdk-first-token-time", eventSeq: event.seq, epoch: state.view.epoch,
    turn: event.data.turn, step: event.data.step, firstTokenTime };
}
function numericFold(log = samples(), first = 2500) {
  return deriveRoyCodexPerformance(log, owner, 0, (state, event) => event.type === "assistant/message" && event.data.usage
    ? evidence(state, event, first) : undefined);
}
function hostFold(log = samples(), apply = unit.apply) {
  let state = unit.init(owner, 0); for (const event of log) state = apply(state, event); return state;
}
function statisticalUnknown(view, reason) {
  assert.equal(view.statistical.state, "unknown"); assert.equal(view.statistical.kind, "dsh-observed-output");
  if (reason) assert.equal(view.statistical.reason, reason);
  for (const key of ["outputTokens", "observedDurationMs", "tokensPerSecond"]) assert.equal(Object.hasOwn(view.statistical, key), false);
  assert.deepEqual(view.decode, { state: "unknown", reason: "no-generation-clock" });
}

test("numeric evidence computes DSH statistical TPS, distinct from whole-step non-reasoning reference", () => {
  const log = samples(), before = JSON.stringify(log), view = numericFold(log);
  assert.equal(view.version, 2);
  assert.deepEqual(view.statistical, { state: "available", kind: "dsh-observed-output", outputTokens: 100,
    observedDurationMs: 500, tokensPerSecond: 200, reason: "dsh-observed-output-reference" });
  assert.equal(view.reference.tokens, 20); assert.equal(view.reference.durationMs, 7000);
  assert.equal(view.reference.tokensPerSecond, 20 / 7000 * 1000);
  assert.deepEqual(view.decode, { state: "unknown", reason: "no-generation-clock" });
  assert.equal(JSON.stringify(log), before);
});

test("Host uses exact official packed/raw helper semantics, including first reasoning and empty deltas", sdkOnly, () => {
  const streams = [
    [{ type: "reasoning-chunks", time0: 2500, index: 0, dt: [], texts: ["dummy"] }],
    [{ type: "text-chunks", time0: 1100, index: 0, dt: [200, 300], texts: ["", "", "dummy"] }],
    [{ type: "chunk", time: 1100, chunk: { type: "text-delta", index: 0, text: "" } },
      { type: "chunk", time: 2600, chunk: { type: "reasoning-delta", index: 0, text: "dummy" } }],
    [{ type: "tool-call-chunks", time0: 2400, index: 0, dt: [], args: [""], name: "dummy", id: "test-tool" }],
  ];
  for (const stream of streams) {
    const log = samples(); log[5].data.stream = stream; const first = assistantStreamFirstTokenTime(stream);
    const state = hostFold(log);
    assert.equal(state.view.statistical.tokensPerSecond, 100 / ((3000 - first) / 1000));
    assert.equal(state.view.statistical.observedDurationMs, 3000 - first, "not step/end=8000 minus first");
    assert.equal(unit.stateSchema.safeParse(state).success, true);
  }
});

test("only matched final usage goes through the Host SDK helper; pure fold never reads a stream", () => {
  const log = samples(); let calls = 0;
  const noRead = () => { throw new Error("Body/sidecar stream read is forbidden"); };
  Object.defineProperty(log[2].data, "stream", { get: noRead });
  Object.defineProperty(log[5].data.message, "content", { get: noRead });
  Object.defineProperty(log[5].data.message.source, "replayState", { get: noRead });
  const wrapped = createRoyCodexPerformanceHostApply(stream => { calls++; assert.equal(stream, log[5].data.stream); return 2500; });
  assert.equal(hostFold(log, wrapped).view.statistical.tokensPerSecond, 200); assert.equal(calls, 1);
  Object.defineProperty(log[5].data, "stream", { get: noRead });
  assert.equal(numericFold(log).statistical.tokensPerSecond, 200, "pure fold sees independent numeric evidence only");
});

test("missing SDK evidence gives a precise unknown; event-embedded timing fields cannot forge it", () => {
  const log = samples(); log[5].data.firstTokenTime = 2500; log[5].firstTokenTime = 2500;
  const view = deriveRoyCodexPerformance(log, owner);
  statisticalUnknown(view, "missing-first-token-time"); assert.equal(view.reference.state, "available");
  const empty = samples(); empty[5].data.stream = [];
  statisticalUnknown(hostFold(empty, createRoyCodexPerformanceHostApply(() => undefined)).view, "missing-first-token-time");
  statisticalUnknown(hostFold(empty, createRoyCodexPerformanceHostApply(() => { throw Error("not leaked"); })).view, "invalid-first-token-time");
});

test("first timestamp must be safe, bound to exact event/epoch/position and inside the final settlement interval", () => {
  for (const bad of [-1, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, "2500", 999, 3000, 4000]) statisticalUnknown(numericFold(samples(), bad), "invalid-first-token-time");
  for (const key of ["eventSeq", "epoch", "turn", "step"]) {
    const view = deriveRoyCodexPerformance(samples(), owner, 0, (state, event) => {
      if (event.seq !== 5) return;
      return { ...evidence(state, event), [key]: 999 };
    });
    statisticalUnknown(view, "invalid-first-token-time");
  }
});

test("reasoning is included in statistical numerator; missing reasoning affects only e2e reference", () => {
  const log = samples(); delete log[5].data.usage.reasoningTokens;
  const view = numericFold(log); assert.equal(view.statistical.tokensPerSecond, 200);
  assert.equal(view.reference.state, "unknown"); assert.equal(view.reference.reason, "missing-reasoning");
  for (const bad of [Number.MAX_SAFE_INTEGER + 1, -1, 0.1, NaN]) {
    const invalid = samples(); invalid[5].data.usage.reasoningTokens = bad;
    statisticalUnknown(numericFold(invalid), "invalid-usage");
  }
  const zero = samples(); zero[5].data.usage = { outputTokens: 0, reasoningTokens: 0 };
  assert.equal(numericFold(zero).statistical.tokensPerSecond, 0, "explicit zero follows stock arithmetic");
});

test("step/end only gates availability; retry, competing/foreign final and interrupted Turn stay unknown", () => {
  statisticalUnknown(numericFold(samples().slice(0, -1)), "pending");
  const retry = samples(); retry.splice(5, 0, { type: "assistant/attempt", time: 2998, data: { turn: 1, step: 1 } });
  retry.forEach((event, seq) => { event.seq = seq; }); statisticalUnknown(numericFold(retry), "retry-or-parallel");
  const duplicate = samples(); duplicate.splice(6, 0, structuredClone(duplicate[5]));
  duplicate.forEach((event, seq) => { event.seq = seq; }); statisticalUnknown(numericFold(duplicate), "ambiguous-step");
  const foreign = samples(); foreign[5].data.message.source.model = "foreign";
  statisticalUnknown(numericFold(foreign), "route-mismatch");
  const aborted = samples(); aborted.push({ seq: 7, time: 8001, type: "turn/end", data: { turn: 1, reason: { kind: "aborted" } } });
  statisticalUnknown(numericFold(aborted), "interrupted");
});

test("current route/Session/ABA and forged statistical scalar cannot borrow an old output rate", () => {
  const view = numericFold(), current = { sessionId: owner.id, route };
  assert.equal(selectRoyCodexPerformance(view, current).statistical.tokensPerSecond, 200);
  statisticalUnknown(selectRoyCodexPerformance(view, { ...current, route: { ...route, model: "different" } }), "route-mismatch");
  statisticalUnknown(selectRoyCodexPerformance(view, { ...current, sessionId: "other" }), "session-mismatch");
  statisticalUnknown(selectRoyCodexPerformance(view, { ...current, epoch: 999 }), "epoch-mismatch");
  const forged = structuredClone(view); forged.statistical.tokensPerSecond = 548;
  statisticalUnknown(selectRoyCodexPerformance(forged, current), "missing-provenance");
  const log = samples(); log.push({ seq: 7, time: 8001, type: "request/header", data: { header: { config: { ...route, model: "other" } } } },
    { seq: 8, time: 8002, type: "request/header", data: { header: { config: route } } });
  statisticalUnknown(numericFold(log), "no-current-step");
});

test("actual Luna numeric stream evidence gives 69.0 then current-turn 32.9 statistical TPS, not prior e2e 21.1", () => {
  const actual = JSON.parse(readFileSync(new URL("./performance-luna-numeric.json", import.meta.url), "utf8"));
  const timing = JSON.parse(readFileSync(new URL("./performance-luna-timing.json", import.meta.url), "utf8"));
  const originals = JSON.stringify(actual); const bySeq = new Map(timing.timings.map(row => [row.eventSeq, row]));
  let state = createRoyCodexPerformanceState(actual.header); const completed = [];
  for (const event of actual.events) {
    const row = bySeq.get(event.seq); let first;
    if (row) {
      assert.equal(row.completionTime, event.time); assert.equal(row.outputTokens, event.data.usage.outputTokens);
      assert.equal(row.reasoningTokens, event.data.usage.reasoningTokens);
      assert.equal(row.provider, event.data.message.source.provider); assert.equal(row.model, event.data.message.source.model);
      first = { kind: "sdk-first-token-time", eventSeq: row.eventSeq, epoch: state.view.epoch,
        turn: row.turn, step: row.step, firstTokenTime: row.firstTokenTime };
    }
    state = applyRoyCodexPerformanceEvent(state, event, first);
    assert.equal(unit.stateSchema.safeParse(state).success, true, `actual seq ${event.seq} validates`);
    if (event.type === "step/end") completed.push(state.view);
  }
  assert.equal(completed.length, 2);
  for (const [index, row] of timing.timings.entries()) {
    assert.deepEqual(completed[index].statistical, { state: "available", kind: "dsh-observed-output",
      outputTokens: row.outputTokens, observedDurationMs: row.observedDurationMs, tokensPerSecond: row.tokensPerSecond,
      reason: "dsh-observed-output-reference" });
    assert.deepEqual(completed[index].decode, { state: "unknown", reason: "no-generation-clock" });
    assert.deepEqual(completed[index].coverage, { matchedSteps: 1, timedSteps: 1, knownOutputSteps: 1 });
  }
  assert.equal(state.view.turn, 2); assert.equal(state.view.statistical.tokensPerSecond.toFixed(1), "32.9");
  assert.equal(state.view.reference.tokensPerSecond.toFixed(1), "21.1");
  assert.equal(JSON.stringify(actual), originals, "original numeric ledger/timestamps/source remain byte-identical");
});

test("actual compact-record timestamps run through the unmodified SDK helper and default Host projection", sdkOnly, () => {
  const actual = JSON.parse(readFileSync(new URL("./performance-luna-numeric.json", import.meta.url), "utf8"));
  const timing = JSON.parse(readFileSync(new URL("./performance-luna-timing.json", import.meta.url), "utf8"));
  const fixtureBefore = JSON.stringify(timing); const bySeq = new Map();
  for (const row of timing.timings) {
    // Actual record types/time/time0/memberCount are retained. Only synthetic
    // nonempty markers are supplied, never original text. Inter-member dt is
    // deliberately zero here: only the first member of the first qualifying
    // run decides this helper result; this is NOT a full-stream reconstruction.
    const stream = row.records.map((record, index) => {
      if (record.type === "chunk") {
        const chunk = { type: record.chunkType, index };
        if (["text-delta", "reasoning-delta"].includes(chunk.type)) chunk.text = "DUMMY_NONEMPTY";
        if (chunk.type === "tool-call-delta") Object.assign(chunk, { id: "dummy-tool", argumentsDelta: "DUMMY_NONEMPTY" });
        return { type: "chunk", time: record.time, chunk };
      }
      assert.ok(["text-chunks", "reasoning-chunks", "tool-call-chunks"].includes(record.type));
      assert.ok(Number.isSafeInteger(record.memberCount) && record.memberCount > 0);
      const packed = { type: record.type, time0: record.time0, index,
        dt: Array(record.memberCount - 1).fill(0) };
      const markers = Array(record.memberCount).fill("DUMMY_NONEMPTY");
      return record.type === "tool-call-chunks" ? { ...packed, args: markers, id: "dummy-tool" } : { ...packed, texts: markers };
    });
    assert.equal(assistantStreamFirstTokenTime(stream), row.firstTokenTime, `actual seq ${row.eventSeq} exact first timestamp`);
    const changed = structuredClone(stream);
    const firstRun = changed.find(record => record.type === "reasoning-chunks" || record.type === "text-chunks");
    firstRun.texts.fill("");
    assert.ok(assistantStreamFirstTokenTime(changed) > row.firstTokenTime, "real helper tests nonempty delta, not a hardcoded fixture timestamp");
    const final = actual.events.find(event => event.seq === row.eventSeq);
    final.data.stream = stream; bySeq.set(row.eventSeq, row);
  }
  for (const event of actual.events) if (event.type === "assistant/message" && !event.data.usage) {
    Object.defineProperty(event.data, "stream", { get() { throw Error("Native sidecar stream must not be read"); } });
  }
  const inputBefore = JSON.stringify(actual); let state = unit.init(actual.header, 0); const completed = [];
  for (const event of actual.events) {
    state = unit.apply(state, event); // DEFAULT Host apply uses the imported official SDK export, no injected numeric answer.
    if (event.type === "step/end") completed.push(state.view);
  }
  assert.equal(completed[0].statistical.tokensPerSecond, timing.timings[0].tokensPerSecond);
  assert.equal(completed[1].statistical.tokensPerSecond, timing.timings[1].tokensPerSecond);
  assert.equal(Math.round(state.view.statistical.tokensPerSecond), 33);
  assert.equal(state.view.reference.tokensPerSecond.toFixed(1), "21.1");
  assert.deepEqual(state.view.decode, { state: "unknown", reason: "no-generation-clock" });
  assert.equal(unit.stateSchema.safeParse(state).success, true);
  assert.equal(JSON.stringify(actual), inputBefore); assert.equal(JSON.stringify(timing), fixtureBefore);
  assert.doesNotMatch(JSON.stringify(state), /DUMMY_NONEMPTY|texts|stream|replayState/);
});

test("strict wire2/state3 schemas reject forged math and never persist stream or body", () => {
  const state = hostFold(samples(), createRoyCodexPerformanceHostApply(() => 2500));
  assert.equal(unit.stateVersion, 3); assert.equal(unit.stateSchema.safeParse(state).success, true);
  const changed = structuredClone(state); changed.view.statistical.tokensPerSecond = 548;
  assert.equal(unit.stateSchema.safeParse(changed).success, false);
  assert.doesNotMatch(JSON.stringify(state), /stream|texts|content|replayState|arguments/);
  const oldWire = { ...state.view, version: 1 }; assert.equal(unit.wire.viewSchema.safeParse(oldWire).success, false);
});
