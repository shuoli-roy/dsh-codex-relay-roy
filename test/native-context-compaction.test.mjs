import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import "./native-peer-mocks.mjs";
import { CodexSessionRuntime } from "../session-runtime.mjs";
import { CodexTurnUsageAccumulator, codexContextUsage, codexCompactionContextUsage } from "../codex-usage.mjs";
const { CodexRelayControl } = await import("../codex-relay-control.mjs");
const { CodexDshAdapter } = await import("../codex-adapter.js");

const counters = (inputTokens, outputTokens = 0) => ({ inputTokens, outputTokens,
  cachedInputTokens: 0, cacheWriteInputTokens: 0, reasoningOutputTokens: 0,
  totalTokens: inputTokens + outputTokens });
const usage = (last = 80000, total = last, window = 100000) => ({
  last: counters(last), total: counters(total), modelContextWindow: window,
});
const estimate = (tokens = 15000, total = 80000, window = 100000) => ({
  last: { ...counters(0), totalTokens: tokens }, total: counters(total), modelContextWindow: window,
});

function fixture({ bindingMode = "native", quotaRead } = {}) {
  const client = new EventEmitter();
  let calls = 0;
  client.request = () => { calls++; throw new Error("Business RPC prohibited in pure context tests"); };
  const runtime = new CodexSessionRuntime({ client });
  runtime.connectionStatus = { state: "connected", changedAt: 10 };
  runtime.models = [{ id: "model-a", serviceTiers: [] }, { id: "model-b", serviceTiers: [] }];
  runtime.request = client.request;
  runtime.isNativeRuntime = () => true;
  runtime.listModels = () => runtime.models;
  const native = runtime.upsertThread({ id: "root", turns: [{ id: "turn-a", status: "completed", items: [] }] }, {});
  native.nativeSettings = { model: "model-a", serviceTier: "default" };
  const agent = { session: { events: [], seq: 0 } };
  let binding = { threadId: native.id, bindingMode, epoch: 1 };
  const adapter = { servesAgent: () => true, configuration: () => ({ model: "model-a", serviceTier: "default" }),
    bindingForSession: () => ({ ...binding }), pendingThreads: new Set(), activeRootTurns: new Map() };
  const control = new CodexRelayControl({ runtime, adapter, getAgent: () => agent,
    quotaReader: { invalidate() {}, async read() { return quotaRead ? quotaRead() : { available: false }; } } });
  const notify = (method, params = {}, emittedAtMs) => runtime.handleNotification({ method,
    ...(emittedAtMs === undefined ? {} : { emittedAtMs }),
    params: { threadId: "root", turnId: "turn-a", ...params } });
  const sample = (value = usage(), at) => notify("thread/tokenUsage/updated", { tokenUsage: value }, at);
  const start = (id = "compact-a", at = 100) => notify("item/started", {
    item: { type: "contextCompaction", id }, ...(at === undefined ? {} : { startedAtMs: at }),
  }, at);
  const complete = (id = "compact-a", at = 120) => notify("item/completed", {
    item: { type: "contextCompaction", id }, ...(at === undefined ? {} : { completedAtMs: at }),
  }, at);
  const view = async () => {
    const result = (await control.snapshot("session-synthetic")).context;
    assert.equal(calls, 0, "no live/account/config/model/compact RPC");
    return result;
  };
  return { runtime, native, agent, adapter, control, notify, sample, start, complete, view,
    setBinding(value) { binding = value; }, get calls() { return calls; } };
}
function compressed(f = fixture()) {
  f.sample(usage(), 90); f.start(); f.sample(estimate(), 110); f.complete(); return f;
}
const expectedEstimate = { kind: "estimated", usedTokens: 15000, contextWindow: 100000,
  percent: 15, source: "codex-compaction-recompute" };

test("normal native inference is measured, independent of cumulative total", async () => {
  const f = fixture(); f.sample(usage(80000, 160000));
  assert.deepEqual(await f.view(), { kind: "measured", usedTokens: 80000, contextWindow: 100000, percent: 80 });
});
test("same-Turn canonical completion with no new usage invalidates trust, not billing", async () => {
  const f = fixture(); f.sample(); const baseline = structuredClone(f.native.tokenUsage.total);
  f.start(); assert.deepEqual(await f.view(), { kind: "pending" }); f.complete();
  assert.deepEqual(await f.view(), { kind: "unavailable" });
  assert.deepEqual(f.native.tokenUsage.total, baseline); assert.equal(f.native.tokenUsageModel, null);
  f.sample(usage(), 130); assert.deepEqual(await f.view(), { kind: "unavailable" });
});
test("declared legacy completion alone is unknown and repeated legacy is idempotent", async () => {
  const f = fixture(); f.sample(); f.notify("thread/compacted");
  const revision = f.native.contextUsageState.revision;
  f.notify("thread/compacted"); assert.equal(f.native.contextUsageState.revision, revision);
  assert.deepEqual(await f.view(), { kind: "unavailable" });
});
test("official recompute before completion is labeled estimated, never measured zero", async () => {
  const f = compressed(); assert.deepEqual(await f.view(), expectedEstimate);
  assert.deepEqual(f.native.tokenUsage.total, counters(80000));
  assert.equal(codexContextUsage(estimate()), null);
  assert.equal(codexCompactionContextUsage(estimate()).usedTokens, 15000);
});
test("estimate-only sample without explicit lifecycle is unknown", async () => {
  const f = fixture(); f.sample(estimate()); assert.deepEqual(await f.view(), { kind: "unavailable" });
  f.complete(); assert.deepEqual(await f.view(), { kind: "unavailable" });
});
test("manual new Turn never inherits old sample and missing update settles unknown", async () => {
  const f = fixture(); f.sample();
  f.notify("turn/started", { turn: { id: "manual-turn", status: "inProgress", items: [] } });
  assert.deepEqual(await f.view(), { kind: "pending" });
  f.notify("turn/completed", { turn: { id: "manual-turn", status: "completed", items: [] } });
  assert.deepEqual(await f.view(), { kind: "unavailable" });
});
test("two 80K calls bill 160K but native occupancy remains last 80K", async () => {
  const f = fixture(); const accounting = new CodexTurnUsageAccumulator(counters(0));
  for (const total of [80000, 160000]) { const value = usage(80000, total); accounting.observe(value); f.sample(value); }
  assert.equal(accounting.usage.inputTokens, 160000);
  assert.equal((await f.view()).usedTokens, 80000);
});
test("native windows must be present, positive safe integers", async () => {
  for (const window of [null, undefined, 0, -1, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    const f = fixture(); const value = usage(); value.modelContextWindow = window; f.sample(value);
    assert.deepEqual(await f.view(), { kind: "unavailable" });
  }
});
test("malformed/missing required native counters never default to measured zero", async () => {
  for (const last of [{}, { ...counters(80000), inputTokens: undefined },
    { ...counters(80000), totalTokens: undefined }, { ...counters(-1) },
    { ...counters(100), cachedInputTokens: 101 }, { ...counters(100), reasoningOutputTokens: 1 }]) {
    const f = fixture(); f.sample({ ...usage(), last }); assert.deepEqual(await f.view(), { kind: "unavailable" });
  }
});
test("failed/interrupted Turn without compaction completion does not stay pending", async () => {
  for (const status of ["failed", "interrupted", "completed"]) {
    const f = fixture(); f.sample(); f.start();
    f.notify("turn/completed", { turn: { id: "turn-a", status, items: [] } });
    assert.deepEqual(await f.view(), { kind: "unavailable" });
    f.sample(usage(), 130); assert.deepEqual(await f.view(), { kind: "unavailable" });
  }
});
test("late start after the owner Turn settled cannot reopen pending compaction", async () => {
  const f = fixture(); f.sample();
  f.notify("turn/completed", { turn: { id: "turn-a", status: "completed", items: [] } });
  f.start(); assert.equal(f.native.contextUsageState.active, null);
  assert.equal((await f.view()).usedTokens, 80000);
  f.complete(); assert.deepEqual(await f.view(), { kind: "unavailable" });
});
test("canonical completion duplicate and trailing legacy preserve confirmed estimate", async () => {
  const f = compressed(); const revision = f.native.contextUsageState.revision;
  f.complete(); f.notify("thread/compacted"); f.notify("thread/compacted"); f.start("compact-a", 99);
  assert.equal(f.native.contextUsageState.revision, revision); assert.deepEqual(await f.view(), expectedEstimate);
});
test("legacy completing active canonical lifecycle and later canonical duplicate are idempotent", async () => {
  const f = fixture(); f.sample(usage(), 90); f.start(); f.sample(estimate(), 110);
  f.notify("thread/compacted", {}, 120); const revision = f.native.contextUsageState.revision; f.complete();
  assert.equal(f.native.contextUsageState.revision, revision); assert.deepEqual(await f.view(), expectedEstimate);
});
test("a second same-Turn compaction cannot borrow the first revision estimate", async () => {
  const f = compressed(); f.start("compact-b", 140); f.sample(estimate(), 150); f.complete("compact-b", 160);
  assert.deepEqual(await f.view(), { kind: "unavailable" });
  const g = compressed(); g.start("compact-b", 140); g.sample(estimate(12000), 150); g.complete("compact-b", 160);
  assert.equal((await g.view()).usedTokens, 12000); assert.equal((await g.view()).kind, "estimated");
});
test("wrong thread/old or unknown Turn compaction cannot change root owner", async () => {
  const f = fixture(); f.sample(); const revision = f.native.contextUsageState.revision;
  for (const params of [{ threadId: "child" }, { turnId: "previous" }, { turnId: "unobserved" }, { turnId: null }]) {
    f.notify("item/started", { item: { id: "wrong", type: "contextCompaction" }, ...params });
    f.notify("thread/compacted", params);
  }
  assert.equal(f.native.contextUsageState.revision, revision);
  assert.equal(f.native.turns.length, 1); assert.equal((await f.view()).usedTokens, 80000);
});
test("child compaction owns child only, never root accumulator/sample", async () => {
  const f = fixture(); f.sample(); const child = f.runtime.upsertThread({ id: "child", turns: [{ id: "child-turn", status: "completed", items: [] }] }, {});
  child.nativeSettings = { model: "model-a" };
  f.notify("item/started", { threadId: "child", turnId: "child-turn", item: { id: "child-compact", type: "contextCompaction" } });
  assert.ok(child.contextUsageState.active); assert.equal((await f.view()).usedTokens, 80000);
});
test("reconnect/adopt does not inherit context but retains raw billing baseline", async () => {
  const f = compressed(); const client = new EventEmitter(); const next = new CodexSessionRuntime({ client });
  next.connectionStatus = { state: "connected", changedAt: 20 }; next.adoptStateFrom(f.runtime);
  const adopted = next.sessions.get("root"); assert.equal(adopted.contextUsageState, null);
  assert.deepEqual(adopted.tokenUsage.total, counters(80000)); assert.equal(adopted.tokenUsageModel, null);
  next.handleNotification({ method: "thread/tokenUsage/updated", params: { threadId: "root", turnId: "turn-a", tokenUsage: usage() } });
  assert.equal(adopted.contextUsageState, null);
  f.runtime.connectionStatus = { state: "connected", changedAt: 20 };
  assert.deepEqual(await f.view(), { kind: "unavailable" });
});
test("binding epoch detects A -> B -> A during asynchronous quota await", async () => {
  let release; const blocked = new Promise(resolve => { release = resolve; });
  const f = fixture({ quotaRead: () => blocked }); f.sample(); const pending = f.control.snapshot("session-synthetic");
  f.setBinding({ threadId: "child", bindingMode: "native", epoch: 2 });
  f.setBinding({ threadId: "root", bindingMode: "native", epoch: 3 }); release({ available: false });
  assert.deepEqual((await pending).context, { kind: "unavailable" }); assert.equal(f.calls, 0);
});
test("context revision change during asynchronous snapshot is fenced", async () => {
  let release; const blocked = new Promise(resolve => { release = resolve; });
  const f = fixture({ quotaRead: () => blocked }); f.sample(); const pending = f.control.snapshot("session-synthetic");
  f.start(); f.sample(estimate(), 110); f.complete(); release({ available: false });
  assert.deepEqual((await pending).context, { kind: "unavailable" });
  assert.deepEqual(await f.view(), expectedEstimate);
});
test("native model A -> B -> A does not reset the asynchronous context revision fence", async () => {
  let release; const blocked = new Promise(resolve => { release = resolve; });
  const f = fixture({ quotaRead: () => blocked }); f.sample(); const revision = f.native.contextUsageState.revision;
  const pending = f.control.snapshot("session-synthetic");
  f.notify("thread/settings/updated", { threadSettings: { model: "model-b" } });
  f.notify("thread/settings/updated", { threadSettings: { model: "model-a" } });
  f.notify("turn/started", { turn: { id: "turn-b", status: "inProgress", items: [] } });
  f.notify("thread/tokenUsage/updated", { turnId: "turn-b", tokenUsage: usage(20000, 100000) });
  f.notify("turn/completed", { turn: { id: "turn-b", status: "completed", items: [] } });
  assert.ok(f.native.contextUsageState.revision > revision);
  release({ available: false }); assert.deepEqual((await pending).context, { kind: "unavailable" });
  assert.equal((await f.view()).usedTokens, 20000);
});
test("model switch and blocked current Turn cannot relabel old sample", async () => {
  const f = fixture(); f.sample(); f.notify("thread/settings/updated", { threadSettings: { model: "model-b" } });
  f.sample(usage(20000, 100000)); f.start(); f.complete();
  assert.deepEqual(await f.view(), { kind: "unavailable" }); assert.equal(f.native.tokenUsageModel, null);
  const g = compressed(); assert.deepEqual((await g.control.snapshot("session-synthetic", "model-b")).context, { kind: "unavailable" });
});
test("compaction recompute does not bill and subsequent cumulative delta still bills correctly", async () => {
  const f = compressed(); const accounting = new CodexTurnUsageAccumulator(counters(0));
  accounting.observe(usage()); accounting.observe(estimate()); assert.equal(accounting.usage.inputTokens, 80000);
  accounting.observe(usage(20000, 100000)); assert.equal(accounting.usage.inputTokens, 100000);
  const nextTurn = new CodexTurnUsageAccumulator(f.native.tokenUsage.total);
  nextTurn.observe(usage(20000, 100000)); assert.equal(nextTurn.usage.inputTokens, 20000);
});
test("rate-limit fingerprint replay is not freshness; late same-owner timestamp cannot revive", async () => {
  const f = compressed(); f.sample(estimate(), 130); assert.deepEqual(await f.view(), expectedEstimate);
  for (const at of [90, 110, 120]) { f.sample(usage(70000, 150000), at); assert.deepEqual(await f.view(), expectedEstimate); }
  assert.deepEqual(f.native.tokenUsage.total, counters(80000));
  const g = fixture(); g.sample(); g.start(); g.complete(); g.sample(usage(), 130);
  assert.deepEqual(await g.view(), { kind: "unavailable" });
});
test("a proven post-compaction actual call advances total+last and becomes measured", async () => {
  const f = compressed(); f.sample(usage(20000, 100000), 130);
  assert.deepEqual(await f.view(), { kind: "measured", usedTokens: 20000, contextWindow: 100000, percent: 20 });
  f.complete(); f.notify("thread/compacted", {}, 120); f.sample(usage(20000, 100000), 140);
  assert.equal((await f.view()).usedTokens, 20000);
});
test("post-compaction altered last with unchanged total, or old last with advanced total, is not proof", async () => {
  for (const value of [usage(20000, 80000), usage(80000, 160000)]) {
    const f = compressed(); f.sample(value, 130); assert.deepEqual(await f.view(), { kind: "unavailable" });
  }
});
test("same cumulative total with changed last after recovery is not a new inference", async () => {
  const f = compressed(); f.sample(usage(20000, 100000), 130);
  f.sample(usage(30000, 100000), 140); assert.deepEqual(await f.view(), { kind: "unavailable" });
});
test("legacy with intervening inference cannot safely be identified as an old duplicate", async () => {
  const f = compressed(); f.sample(usage(20000, 100000), 130);
  f.notify("thread/compacted", {}, 140); assert.deepEqual(await f.view(), { kind: "unavailable" });
  const revision = f.native.contextUsageState.revision;
  f.notify("thread/compacted", {}, 150); assert.equal(f.native.contextUsageState.revision, revision);
  f.sample(usage(30000, 130000), 160); assert.equal((await f.view()).usedTokens, 30000);
});
test("a pre-compaction last signature older than the latest sample cannot be recycled", async () => {
  const f = fixture(); f.sample(usage(70000, 70000), 80); f.sample(usage(80000, 150000), 90);
  f.start(); f.sample(estimate(15000, 150000), 110); f.complete();
  f.sample(usage(70000, 220000), 130); assert.deepEqual(await f.view(), { kind: "unavailable" });
});
test("null-window update cannot keep a previous compaction candidate or reading", async () => {
  const f = fixture(); f.sample(); f.start(); f.sample(estimate(), 110); f.sample(estimate(15000, 80000, null), 115); f.complete();
  assert.deepEqual(await f.view(), { kind: "unavailable" });
  const g = compressed(); g.sample(usage(20000, 100000, null), 130); assert.deepEqual(await g.view(), { kind: "unavailable" });
});
test("unrelated event names and completed-before-start do not establish a compaction estimate", async () => {
  const f = fixture(); f.sample(); f.notify("item/contextCompaction/completed"); f.sample(estimate());
  assert.deepEqual(await f.view(), { kind: "unavailable" });
  const g = fixture(); g.sample(); g.start(); g.sample(estimate(), 110); g.complete("compact-a", 99);
  assert.deepEqual(await g.view(), { kind: "pending" }); g.complete(); assert.deepEqual(await g.view(), expectedEstimate);
});
test("raw accounting/session surfaces cannot fill an unknown native measurement", async () => {
  const f = fixture(); f.agent.session.events = [{ type: "assistant/message", data: { usage: { inputTokens: 160000 } } }];
  f.native.tokenUsage = usage(0, 160000); assert.deepEqual(await f.view(), { kind: "unavailable" });
});
test("only truly empty DSH/native Turns establish unused zero", async () => {
  const f = fixture(); f.native.turns = []; assert.deepEqual(await f.view(), { kind: "unused", usedTokens: 0, contextWindow: null, percent: 0 });
  f.agent.session.events = [{ type: "turn/start", data: {} }]; assert.deepEqual(await f.view(), { kind: "unavailable" });
});
test("adapter binding epoch is transient and does not alter its configuration/state domain", () => {
  const config = { model: "model-a" }; const receiver = { links: new Map([["S", "root"]]),
    bindingEpochs: new Map([["S", 7]]), bindingModes: new Map(), importStates: new Map(), configuration: () => config };
  const binding = CodexDshAdapter.prototype.bindingForSession.call(receiver, "S");
  assert.equal(binding.epoch, 7); assert.equal(binding.threadId, "root"); assert.deepEqual(binding.config, config);
  assert.equal(CodexDshAdapter.prototype.bindingForSession.call(receiver, "unbound"), null);
});
test("same-model settings ACK during compaction preserves its owner/revision", async () => {
  const f = fixture(); f.sample(); f.start();
  const revision = f.native.contextUsageState.revision;
  f.notify("thread/settings/updated", { threadSettings: { model: "model-a", serviceTier: "default" } });
  assert.equal(f.native.contextUsageState.revision, revision);
  f.sample(estimate(), 110); f.complete(); assert.deepEqual(await f.view(), expectedEstimate);
});
test("malformed candidate/timestamps or absent connection epoch cannot prove context", async () => {
  const f = fixture(); f.sample(); f.start(); f.sample(estimate(), 110);
  f.sample({ ...estimate(), last: {} }, 115); f.complete();
  assert.deepEqual(await f.view(), { kind: "unavailable" });
  const g = compressed(); g.sample(usage(20000, 100000), "invalid");
  assert.deepEqual(await g.view(), expectedEstimate);
  const h = fixture(); delete h.runtime.connectionStatus.changedAt; h.sample();
  assert.deepEqual(await h.view(), { kind: "unavailable" });
});
test("estimated usage is not resized to the window and imported bindings remain unavailable", async () => {
  const f = fixture(); f.sample(); f.start(); f.sample(estimate(150000), 110); f.complete();
  assert.deepEqual(await f.view(), { ...expectedEstimate, usedTokens: 150000, percent: 100 });
  const imported = compressed(fixture({ bindingMode: "imported" })); assert.deepEqual(await imported.view(), { kind: "unavailable" });
});
