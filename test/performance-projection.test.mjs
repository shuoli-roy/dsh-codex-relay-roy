import test from "node:test";
import assert from "node:assert/strict";
import "./performance-peer-mocks.mjs";
const {
  royCodexPerformanceProjectionDefinition: unit, royCodexPerformanceViewSchema,
  royCodexPerformanceStateSchema, registerRoyCodexPerformanceProjection,
} = await import("../codex-performance-projection.mjs");

const route = { provider: "relay-codex", model: "model-a" };
function events() {
  return [
    { seq: 0, time: 1, type: "turn/start", data: { turn: 1 } },
    { seq: 1, time: 100, type: "step/start", data: { turn: 1, step: 1 } },
    { seq: 2, time: 101, type: "request/header", data: { header: { config: route }, reason: "initial" } },
    { seq: 3, time: 102, type: "request/context", data: route },
    { seq: 4, time: 2100, type: "assistant/message", data: { turn: 1, step: 1,
      usage: { inputTokens: 1, outputTokens: 100, reasoningTokens: 20 },
      message: { source: { kind: "model", ...route } } } },
    { seq: 5, time: 2101, type: "step/end", data: { turn: 1, step: 1 } },
  ];
}
function folded() { return events().reduce(unit.apply, unit.init({ id: "session-a" }, 0)); }

test("custom Host projection follows inspected contract and every checkpoint/wire value validates", () => {
  assert.deepEqual(Object.keys(unit).sort(), ["apply", "init", "key", "stateSchema", "stateVersion", "wire"]);
  assert.equal(unit.key, "royCodexPerformance"); assert.equal(unit.stateVersion, 3);
  let state = unit.init({ id: "session-a" }, 0);
  assert.equal(unit.stateSchema.safeParse(state).success, true);
  for (const event of events()) {
    state = unit.apply(state, event);
    assert.equal(unit.stateSchema.safeParse(state).success, true);
    assert.equal(unit.wire.viewSchema.safeParse(unit.wire.view(state)).success, true);
  }
  const checkpoint = JSON.parse(JSON.stringify(state));
  assert.deepEqual(unit.stateSchema.parse(checkpoint), state);
  assert.deepEqual(unit.wire.view(checkpoint), unit.wire.view(state));
  assert.equal(state.view.reference.tokensPerSecond, 80 / 2001 * 1000);
  assert.equal(state.view.decode.state, "unknown");
});

test("strict Codec rejects unsafe/non-numeric counts, forged decode, text fields and invalid reference math", () => {
  const original = folded();
  const mutate = change => { const value = structuredClone(original); change(value); return value; };
  for (const bad of [
    s => { s.view.reference.tokens = Number.MAX_SAFE_INTEGER + 1; },
    s => { s.view.reference.tokensPerSecond = Infinity; },
    s => { s.view.reference.tokensPerSecond = 548; },
    s => { s.view.reference.kind = "model-decode"; },
    s => { s.view.decode = { state: "available", tokensPerSecond: 548 }; },
    s => { s.view.messageText = "must not be persisted"; },
    s => { s.openStep = { text: "never" }; },
    s => { s.view.coverage.timedSteps = 99; },
    s => { s.view.route.model = "m".repeat(257); },
    s => { s.view.reference.reason = "provider error text is forbidden"; },
  ]) assert.equal(royCodexPerformanceStateSchema.safeParse(mutate(bad)).success, false);
  assert.equal(royCodexPerformanceViewSchema.safeParse({ ...original.view, stream: [] }).success, false);
});

test("projection remains constant-size across many routes and never persists stream/message/tool bodies", () => {
  let state = unit.init({ id: "session-a" }, 0); let seq = 0;
  for (let index = 0; index < 1000; index++) {
    const current = { provider: index % 2 ? "openai-codex" : "relay-codex", model: `model-${index}` };
    const samples = [
      { type: "step/start", data: { turn: index + 1, step: 1 }, time: index * 100 + 1 },
      { type: "request/header", data: { header: { config: current }, reason: "change" }, time: index * 100 + 2 },
      { type: "assistant/message", data: { turn: index + 1, step: 1, usage: { outputTokens: 20, reasoningTokens: 10 },
        message: { source: current, content: [{ type: "text", text: "SECRET-BODY" }] }, stream: ["SECRET-STREAM"] }, time: index * 100 + 90 },
      { type: "step/end", data: { turn: index + 1, step: 1 }, time: index * 100 + 91 },
      { type: "tool/result", data: { turn: index + 1, step: 1, content: "SECRET-TOOL" }, time: index * 100 + 99 },
    ];
    for (const event of samples) state = unit.apply(state, { ...event, seq: seq++ });
  }
  const serialized = JSON.stringify(state);
  assert.ok(serialized.length < 1800); assert.doesNotMatch(serialized, /SECRET|history|pendingCalls/);
  assert.equal(state.view.route.model, "model-999"); assert.equal(state.view.coverage.matchedSteps, 1);
  assert.equal(unit.stateSchema.safeParse(state).success, true);
});

test("optional Host registration only registers the custom key and disposes the injection fiber", () => {
  const calls = []; let disposed = 0;
  const scope = new Proxy({ sessionProjections: { register(definition) { calls.push(definition); } } }, {
    get(target, key) {
      assert.equal(key, "sessionProjections", "no business RPC, agent, auth, profile or model service can be read");
      return target[key];
    },
  });
  const release = registerRoyCodexPerformanceProjection({ inject(dependencies, mount) {
    assert.deepEqual(dependencies, ["sessionProjections"]); mount(scope); return { dispose() { disposed++; } };
  } });
  assert.deepEqual(calls, [unit]); release(); assert.equal(disposed, 1);
  assert.doesNotThrow(() => registerRoyCodexPerformanceProjection({})());
});

test("cold checkpoint tail replay equals a full unmodified log fold", () => {
  const log = events(); let state = unit.init({ id: "session-a" }, 0);
  for (const event of log.slice(0, 4)) state = unit.apply(state, event);
  state = unit.stateSchema.parse(JSON.parse(JSON.stringify(state)));
  for (const event of log.slice(4)) state = unit.apply(state, event);
  assert.deepEqual(state, folded());
  assert.deepEqual(log, events(), "neither schemas nor apply change original usage/timestamps/source events");
});
