import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import "./native-peer-mocks.mjs";
import { captureNativeRequestContext, reconcileNativeRequestContext, prepareNativeRequestContext } from "../codex-request-context.mjs";
const { CodexDshAdapter } = await import("../codex-adapter.js");

const modelMeta = { provider: "relay-codex", id: "model-a" };
const meta = { model: modelMeta };
function fixture({ provider = "relay-codex", model = "model-a", preset = "relay-codex",
  context = { provider: "old-provider", model: "old-model", contextWindow: 872000 }, native = true } = {}) {
  let header = Object.freeze({ config: Object.freeze({ provider, model, maxTokens: 14000 }), tools: [] });
  let current = Object.freeze({ ...context });
  const events = [{ type: "request/header", data: { header, reason: "initial" }, seq: 0 },
    { type: "request/context", data: current, seq: 1 }];
  const session = { header: { agentPreset: preset }, events,
    get seq() { return events.length; }, eventAt(seq) { return events[seq]; },
    requestHeader: () => header, requestContext: () => current,
    append(type, data) { const event = { type, data: Object.freeze({ ...data }), seq: events.length };
      events.push(event); if (type === "request/context") current = event.data; return event; } };
  const agent = { id: "S", session };
  const config = { model: "model-a", maxTokens: 14000, effort: "high" };
  const status = { state: "connected", changedAt: 100 };
  const adapter = { agents: new Map([["S", agent]]), bindingEpochs: new Map([["S", 1]]),
    servesAgent: a => a.session.header.agentPreset === "relay-codex", configuration: () => config,
    runtime: { isNativeRuntime: () => native, status: () => status },
    resolveModel: () => { throw new Error("No capability or business RPC may run in reconciliation"); } };
  const options = { sessionId: "S", provider: "relay-codex", model: "model-a" };
  return { adapter, agent, session, options, config, status, events,
    capture: () => captureNativeRequestContext(adapter, agent, options),
    reconcile: (fence, info = meta) => reconcileNativeRequestContext(adapter, fence, info),
    setHeader(next) { header = Object.freeze({ config: Object.freeze({ ...next }), tools: [] });
      events.push({ type: "request/header", data: { header, reason: "change" }, seq: events.length }); },
    setContext(value) { session.append("request/context", value); } };
}

test("stale capacity becomes one metadata-only current route record, without defaults/usage/limits changes", () => {
  const f = fixture(); const header = f.session.requestHeader(); const config = structuredClone(f.config);
  const billing = { inputTokens: 1600000, outputTokens: 500, cacheReadTokens: 1000 };
  const originalBilling = structuredClone(billing); const fence = f.capture();
  assert.equal(f.reconcile(fence), true);
  assert.deepEqual(f.session.requestContext(), { provider: "relay-codex", model: "model-a" });
  assert.equal(f.events.length, 3); assert.equal(f.events[2].type, "request/context");
  assert.equal(Object.hasOwn(f.events[2].data, "contextWindow"), false);
  assert.equal(f.session.requestHeader(), header); assert.deepEqual(f.config, config); assert.deepEqual(billing, originalBilling);
  assert.equal(f.reconcile(fence), false); assert.equal(f.events.length, 3);
});
test("same-route validated systemPromptUpdate survives, invalid values never get copied", () => {
  for (const marker of ["in-history", "unsupported", undefined]) {
    const f = fixture({ context: { provider: "relay-codex", model: "model-a", contextWindow: 872000,
      ...(marker === undefined ? {} : { systemPromptUpdate: marker }) } });
    assert.equal(f.reconcile(f.capture()), true);
    assert.equal(f.session.requestContext().systemPromptUpdate, marker === "in-history" ? marker : undefined);
  }
});
test("foreign route cannot lend its systemPrompt capability to this call", () => {
  const f = fixture({ context: { provider: "old-provider", model: "old-model", contextWindow: 872000, systemPromptUpdate: "in-history" } });
  f.reconcile(f.capture()); assert.equal(f.session.requestContext().systemPromptUpdate, undefined);
  const g = fixture(); g.reconcile(g.capture(), { ...meta, systemPromptUpdate: "in-history" });
  assert.equal(g.session.requestContext().systemPromptUpdate, "in-history");
});
test("no true or unknown advertised generic capacity is ever erased", () => {
  for (const context of [{ contextWindow: 1000000 }, { contextWindow: 0 }, {}, null, Promise.resolve({ contextWindow: 1000000 })]) {
    const f = fixture(); assert.equal(f.reconcile(f.capture(), { ...meta, context }), false);
    assert.equal(f.session.requestContext().contextWindow, 872000); assert.equal(f.events.length, 2);
  }
});
test("nested prepared model capacity is independently protected", () => {
  for (const context of [{ contextWindow: 1000000 }, null, Promise.resolve({ contextWindow: 1000000 })]) {
    const f = fixture(); assert.equal(f.reconcile(f.capture(), { model: { ...modelMeta, context } }), false);
    assert.equal(f.events.length, 2);
  }
});
test("only an exact known prepared model/capability can authorize reconciliation", () => {
  for (const info of [null, {}, { model: { ...modelMeta, provider: "openai-codex" } },
    { model: { ...modelMeta, id: "model-b" } }, { model: { ...modelMeta, contextWindow: 1000000 } },
    { ...meta, contextWindow: 1000000 },
    { ...meta, futureContext: Promise.resolve({ contextWindow: 1000000 }) },
    { ...meta, systemPromptUpdate: "unsupported" }]) {
    const f = fixture(); assert.equal(f.reconcile(f.capture(), info), false); assert.equal(f.events.length, 2);
  }
  const f = fixture(); assert.equal(prepareNativeRequestContext(f.adapter, f.agent, f.options), null);
});
test("non-Relay provider, preset, model header or native mode cannot change metadata", () => {
  for (const f of [fixture({ provider: "openai-codex" }), fixture({ model: "model-b" }),
    fixture({ preset: "connector" }), fixture({ native: false })]) {
    assert.equal(f.capture(), null); assert.equal(f.events.length, 2);
  }
  const f = fixture(); f.options.provider = "openai-codex"; assert.equal(f.capture(), null);
});
test("auxiliary compaction/title calls are not restored to a conversation route", () => {
  for (const purpose of ["compaction", "session-title", "title"]) {
    const f = fixture(); f.options.purpose = purpose; assert.equal(f.capture(), null);
    assert.equal(f.events.length, 2);
  }
});
test("native config model mismatch at commit is a no-op", () => {
  const f = fixture(); const fence = f.capture(); f.config.model = "model-b";
  assert.equal(f.reconcile(fence), false); assert.equal(f.events.length, 2);
});
test("header object identity fences same-route epoch/ABA changes without private state", () => {
  const f = fixture(); const fence = f.capture();
  f.setHeader({ provider: "other", model: "model-b" }); f.setHeader({ provider: "relay-codex", model: "model-a", maxTokens: 14000 });
  const length = f.events.length; assert.equal(f.reconcile(fence), false); assert.equal(f.events.length, length);
});
test("Agent, Session, preset, binding and connection changes reject stale writes", () => {
  for (const change of [f => f.adapter.agents.delete("S"), f => f.adapter.agents.set("S", { ...f.agent }),
    f => { f.agent.session = { ...f.session }; }, f => { f.session.header.agentPreset = "connector"; },
    f => f.adapter.bindingEpochs.set("S", 3), f => { f.status.changedAt = 200; },
    f => { f.status.state = "disconnected"; }]) {
    const f = fixture(); const fence = f.capture(); change(f);
    assert.equal(f.reconcile(fence), false); assert.equal(f.events.length, 2);
  }
});
test("cancelled or legacy API calls leave history untouched", () => {
  const f = fixture(); const controller = new AbortController(); f.options.signal = controller.signal;
  const fence = f.capture(); controller.abort(); assert.equal(f.reconcile(fence), false);
  assert.equal(f.capture(), null); assert.equal(f.events.length, 2);
  const g = fixture(); delete g.session.requestHeader; assert.equal(g.capture(), null);
});
test("normal SDK metadata already lacking capacity is a no-op", () => {
  const f = fixture({ context: { provider: "relay-codex", model: "model-a" } });
  assert.equal(f.reconcile(f.capture()), false); assert.equal(f.events.length, 2);
});
test("metadata cannot interrupt the SDK's adjacent shadow-price and surface replace transaction", () => {
  for (const type of ["compaction/summary", "compaction/prune"]) {
    const f = fixture(); const fence = f.capture(); f.session.append(type, { shadowedRange: { start: 0, end: 0 }, shadowedTokenCount: 100 });
    assert.equal(f.reconcile(fence), false); assert.equal(f.events.length, 3);
    f.session.append("user/message", { message: { role: "user", content: [] } });
    assert.equal(f.reconcile(fence), true);
  }
});
test("one synchronous prepared-capability helper remains fenced across asynchronous setup", async () => {
  const f = fixture(); const repair = prepareNativeRequestContext(f.adapter, f.agent, f.options, meta);
  assert.equal(typeof repair, "function"); await Promise.resolve(); f.setHeader({ provider: "other", model: "model-b" });
  assert.equal(repair(), false); assert.equal(f.events.length, 3);
});
test("future root prepared capacity/unknown fields cannot be erased by an old helper", async () => {
  for (const extra of [{ context: { contextWindow: 1000000 } }, { context: Promise.resolve({ contextWindow: 1000000 }) },
    { context: null }, { contextWindow: 1000000 }, { futureCapability: true }]) {
    const f = fixture(); let received;
    const receiver = { resolveModel: async () => ({ ...modelMeta }), stream(options, evidence) { received = evidence; return "mock"; } };
    const prepared = await CodexDshAdapter.prototype.prepareCall.call(receiver, modelMeta.provider, modelMeta.id);
    Object.assign(prepared, extra); prepared.stream(f.options);
    const commit = prepareNativeRequestContext(f.adapter, f.agent, f.options, received);
    assert.equal(commit?.() ?? false, false); assert.equal(f.events.length, 2);
  }
});
test("actual native stream boundaries reconcile stale metadata while two calls still bill 160K", async () => {
  const f = fixture(); const runtime = new EventEmitter(); let forbidden = 0;
  const count = n => ({ inputTokens: n, cachedInputTokens: 0, cacheWriteInputTokens: 0, outputTokens: 0, reasoningOutputTokens: 0, totalTokens: n });
  Object.assign(runtime, { status: () => f.status, isNativeRuntime: () => true,
    listModels: () => [{ id: "model-a", isDefault: true }], whenReady: async () => {},
    hasSession: () => true, patchSession() {}, resumeSession: async () => {},
    getSession: () => ({ id: "root", nativeSettings: { model: "model-a" }, tokenUsage: { total: count(0) } }),
    request() { forbidden++; throw Error("No real business RPC"); } });
  const emit = (method, params = {}) => runtime.emit("activity", { method, params: { threadId: "root", turnId: "turn-root", ...params } });
  runtime.sendMessage = async () => {
    assert.equal(f.session.requestContext().contextWindow, undefined, "pre-dispatch metadata repaired");
    f.setContext({ provider: "foreign", model: "foreign", contextWindow: 872000 });
    emit("item/completed", { item: { id: "compact", type: "contextCompaction" } });
    for (const total of [80000, 160000]) emit("thread/tokenUsage/updated", { tokenUsage: { last: count(80000), total: count(total), modelContextWindow: 1000000 } });
    emit("turn/completed", { turn: { id: "turn-root", status: "completed", items: [] } });
    return { id: "turn-root" };
  };
  const adapter = new CodexDshAdapter({ runtime, ready: Promise.resolve(), executionMode: "native" });
  adapter.attachAgent(f.agent); adapter.links.set("S", "root"); adapter.bindingModes.set("S", "native"); adapter.bindingEpochs.set("S", 1);
  const prepared = await adapter.prepareCall("relay-codex", "model-a");
  const chunks = [];
  for await (const chunk of prepared.stream({ ...f.options, messages: [{ role: "user", source: { kind: "user" }, content: [{ type: "text", text: "synthetic input" }] }] })) {
    if (chunk.type === "finish") f.setContext({ provider: "last-foreign", model: "last-foreign", contextWindow: 872000 });
    chunks.push(chunk);
  }
  assert.equal(chunks.find(chunk => chunk.type === "usage").usage.inputTokens, 160000);
  assert.deepEqual(f.session.requestContext(), { provider: "relay-codex", model: "model-a" });
  assert.equal(forbidden, 0); assert.equal(f.session.requestHeader().config.maxTokens, 14000);
});
test("native prepareCall retains the same public model/dispatch contract and detached capability evidence", async () => {
  const modelInfo = { ...modelMeta, context: { contextWindow: 1000000 }, defaultMaxTokens: 1234, systemPromptUpdate: "in-history" };
  let resolved = 0; let dispatchArgs;
  const receiver = { async resolveModel(provider, model, signal) { resolved++; assert.equal(provider, modelMeta.provider);
    assert.equal(model, modelMeta.id); assert.equal(signal, undefined); return modelInfo; },
    stream(options, evidence) { dispatchArgs = [options, evidence]; return "mock-iterable"; } };
  const prepared = await CodexDshAdapter.prototype.prepareCall.call(receiver, modelMeta.provider, modelMeta.id);
  assert.equal(prepared.model, modelInfo); assert.equal(resolved, 1);
  delete modelInfo.context; const options = { provider: modelMeta.provider, model: modelMeta.id, maxTokens: 1234 };
  assert.equal(prepared.stream(options), "mock-iterable"); assert.equal(dispatchArgs[0], options);
  assert.equal(dispatchArgs[1].model.context.contextWindow, 1000000); assert.equal(dispatchArgs[1].model.defaultMaxTokens, 1234);
  assert.notEqual(dispatchArgs[1].model, modelInfo);
});
