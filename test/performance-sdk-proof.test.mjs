// Offline proof against the read-only, unmodified official SDK references.
// No installed/profile/current-GUI state or model/business RPC is involved.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { registerHooks } from "node:module";
import { deriveRoyCodexPerformance, selectRoyCodexPerformance } from "../codex-performance.mjs";

const statsUrl = new URL("../.verification/references/speed-ref-dsh-session-stats.js", import.meta.url);
const llmUrl = new URL("../.verification/references/budget-ref-dsh-llm-lib_index.js", import.meta.url);
const haveReferences = existsSync(statsUrl) && existsSync(llmUrl);
const hash = data => createHash("sha256").update(data).digest("hex");

test("unmodified official stats reproduces 4918/8975=548; safe current Codex decode remains unknown", {
  skip: haveReferences ? false : "read-only official SDK references are not shipped in a manual package",
}, async () => {
  const officialStats = readFileSync(statsUrl, "utf8"), officialLlm = readFileSync(llmUrl, "utf8");
  const beforeStats = hash(officialStats), beforeLlm = hash(officialLlm);
  // Only these pure exports are needed. Their original function source is used
  // verbatim, rather than reimplementing first-delta semantics or loading an LLM
  // runtime. The stats module itself is imported entirely unchanged.
  const names = ["isTokenDelta", "firstRunMemberTime", "runFirstTokenTime", "assistantStreamFirstTokenTime"];
  const functions = names.map(name => {
    const match = officialLlm.match(new RegExp(`function ${name}\\([^]*?\\n\\}`));
    assert.ok(match, `official pure helper ${name} exists`); return match[0];
  }).join("\n");
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      return specifier === "@deepseek-ai/dsh-llm"
        ? { url: "mock:official-pure-performance-helpers", shortCircuit: true } : next(specifier, context);
    },
    load(url, context, next) {
      return url === "mock:official-pure-performance-helpers"
        ? { format: "module", source: `${functions}\nexport { assistantStreamFirstTokenTime };`, shortCircuit: true }
        : next(url, context);
    },
  });
  let officialUnit;
  try {
    const sdk = await import(statsUrl.href + "?roy-performance-pure-proof");
    sdk.apply({ sessionProjections: { register(definition) { officialUnit = definition; } } });
  } finally { hooks.deregister(); }
  assert.equal(officialUnit.key, "sessionStats");

  const log = []; const append = (type, data, time) => log.push({ seq: log.length, type, data, time });
  const samples = [
    { route: { provider: "relay-codex", model: "relay-history" }, start: 1000, ttft: 40000, interval: 2281, output: 481, reasoning: 386 },
    { route: { provider: "openai-codex", model: "connect-history-a" }, start: 100000, ttft: 40000, interval: 4767, output: 1302, reasoning: 1034 },
    { route: { provider: "openai-codex", model: "connect-history-b" }, start: 200000, ttft: 44945, interval: 1927, output: 3135, reasoning: 3001 },
  ];
  for (const [index, sample] of samples.entries()) {
    const turn = index + 1, first = sample.start + sample.ttft, complete = first + sample.interval;
    append("turn/start", { turn }, sample.start - 1);
    append("step/start", { turn, step: 1 }, sample.start);
    append("request/header", { header: { config: sample.route }, reason: index ? "change" : "initial" }, sample.start + 1);
    append("request/context", sample.route, sample.start + 2);
    append("assistant/message", { turn, step: 1,
      usage: { inputTokens: 100, outputTokens: sample.output, reasoningTokens: sample.reasoning },
      message: { role: "assistant", source: { kind: "model", ...sample.route }, content: [] },
      stream: [
        { type: "reasoning-chunks", time0: first, index: 0, dt: [], texts: ["mock hidden reasoning"] },
        { type: "text-chunks", time0: complete - 1, index: 1, dt: [], texts: ["mock visible output"] },
      ],
    }, complete);
    append("step/end", { turn, step: 1 }, complete + 1);
    append("turn/end", { turn, reason: { kind: "completed" } }, complete + 2);
  }
  // Whole-session llm/tool clocks include other historical work; they must not
  // be rewritten merely to make the old TPS look different.
  append("step/start", { turn: 4, step: 1 }, 300000);
  append("assistant/message", { turn: 4, step: 1, message: { source: samples[2].route, content: [] }, stream: [] }, 1003988);
  append("step/end", { turn: 4, step: 1 }, 1003989);
  append("tool/call", { turn: 4, step: 1, callId: "mock-tool" }, 1004000);
  append("tool/result", { turn: 4, step: 1, message: { source: { callId: "mock-tool" } } }, 5769939);
  const current = { provider: "openai-codex", model: "current-model-with-no-sample" };
  append("request/header", { header: { config: current }, reason: "change" }, 5769940);
  append("request/context", current, 5769941);
  const originalBytes = JSON.stringify(log);
  function freeze(value) {
    if (value && typeof value === "object" && !Object.isFrozen(value)) {
      Object.freeze(value); for (const child of Object.values(value)) freeze(child);
    }
    return value;
  }
  freeze(log);
  const official = log.reduce(officialUnit.apply, officialUnit.init());
  assert.equal(official.decodeTokens, 4918); assert.equal(official.decodeMs, 8975);
  assert.equal(Math.round(official.decodeTokens / (official.decodeMs / 1000)), 548);
  assert.equal(samples.reduce((sum, sample) => sum + sample.reasoning, 0), 4421);
  assert.equal(official.ttftMs, 124945); assert.equal(official.ttftSteps, 3);
  assert.equal((official.ttftMs / official.ttftSteps / 1000).toFixed(1), "41.6");
  assert.equal(official.llmMs, 837908); assert.equal(official.toolMs, 4765939);
  const safe = selectRoyCodexPerformance(deriveRoyCodexPerformance(log, { id: "mock-session" }),
    { sessionId: "mock-session", route: current });
  assert.deepEqual(safe.decode, { state: "unknown", reason: "no-generation-clock" });
  assert.equal(safe.reference.state, "unknown"); assert.equal(safe.reference.reason, "no-current-step");
  assert.equal(safe.statistical.state, "unknown"); assert.equal(safe.statistical.reason, "no-current-step");
  assert.deepEqual(safe.coverage, { matchedSteps: 0, timedSteps: 0, knownOutputSteps: 0 });
  assert.equal(JSON.stringify(log), originalBytes, "billing, real timing, source records and original streams stay byte-identical");
  assert.equal(hash(readFileSync(statsUrl)), beforeStats); assert.equal(hash(readFileSync(llmUrl)), beforeLlm);
});
