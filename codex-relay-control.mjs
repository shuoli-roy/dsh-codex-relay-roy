import { nativeTurnThroughputView } from "./codex-turn-throughput.mjs";
import { CodexQuotaReader } from "./codex-relay-quota.mjs";
import { codexNativeContextView } from "./codex-context-sample.mjs";
import { sessionEvents } from "./dsh-compat.mjs";

/** Browser-safe, session-scoped view of the Linux Codex App Server. */
export class CodexRelayControl {
  constructor({ runtime, adapter, getAgent, quotaReader, now = Date.now }) {
    if (!runtime?.request || !adapter?.servesAgent || typeof getAgent !== "function") {
      throw new TypeError("Codex relay controls require a runtime, binding adapter and Agent lookup");
    }
    this.runtime = runtime;
    this.adapter = adapter;
    this.getAgent = getAgent;
    this.now = now;
    this.quotaReader = quotaReader ?? new CodexQuotaReader({ request: (method, params) => runtime.request(method, params) });
    this.pending = new Set();
    this.configTier = null;
    this.configTierAt = 0;
    this.connection = null;
    this.accountGeneration = 0;
  }

  invalidateAccount() {
    this.accountGeneration++;
    this.quotaReader.invalidate({ fresh: true });
    this.configTier = null;
    this.configTierAt = 0;
  }

  invalidateQuota() { this.quotaReader.invalidate(); }

  requireSession(sessionId) {
    if (typeof sessionId !== "string" || !sessionId.trim() || sessionId.length > 160) {
      throw controlError("CODEX_RELAY_SESSION_INVALID", "A valid DSH Session id is required.", 400);
    }
    const agent = this.getAgent(sessionId);
    if (!agent || !this.adapter.servesAgent(agent)) {
      throw controlError("CODEX_RELAY_SESSION_NOT_FOUND", "This DSH Session does not use DSH-Codex Relay.", 404);
    }
    if (this.runtime.isNativeRuntime?.() !== true) {
      throw controlError("CODEX_RELAY_WSL_REQUIRED", "The native WSL Codex runtime is not connected.", 503);
    }
    try { this.adapter.assertBindingStateDomain?.(sessionId); }
    catch { throw controlError("CODEX_RELAY_STATE_DOMAIN_MISMATCH", "Return to this Session's original Linux account profile before using Codex controls.", 409); }
    return agent;
  }

  selectedModel(sessionId, modelId) {
    const models = this.runtime.listModels();
    const fallback = this.adapter.configuration(sessionId).model;
    const candidate = modelId || fallback;
    const model = models.find(entry => entry.id === candidate);
    if (!model) throw controlError("CODEX_RELAY_MODEL_UNKNOWN", "The selected model is unavailable in Linux Codex.", 400);
    return model;
  }

  // Read-only, binding-owned context survives closing the view. It does not
  // create an Agent, resume a Thread, read credentials or wait for account RPCs.
  contextSnapshot(sessionId) {
    if (typeof sessionId !== 'string' || !sessionId.trim() || sessionId.length > 160) {
      throw controlError('CODEX_RELAY_SESSION_INVALID', 'A valid DSH Session id is required.', 400);
    }
    this.adapter.assertBindingStateDomain?.(sessionId);
    const unavailable = { sessionId, model: null, hasNativeHistory: false, context: { kind: 'unavailable' } };
    const agent = this.getAgent(sessionId);
    if (agent && !this.adapter.servesAgent(agent) || this.runtime.isNativeRuntime?.() !== true) return unavailable;
    const binding = this.adapter.bindingForSession(sessionId);
    if (!binding || binding.bindingMode !== 'native') return unavailable;
    const native = this.runtime.getSession(binding.threadId);
    if (!native || native.id !== binding.threadId) return { ...unavailable, hasNativeHistory: true };
    const model = typeof native.nativeSettings?.model === 'string' ? native.nativeSettings.model : null;
    const history = Boolean(native.turns?.length > 0);
    const status = this.runtime.status();
    const sample = codexNativeContextView(native, status);
    const trusted = sample?.kind === 'pending' || native.tokenUsageModel === model
      && native.tokenUsageTurnId === native.turns?.at(-1)?.id
      && native.tokenUsageConnectionAt === status?.changedAt;
    const context = (trusted ? sample : null)
      ?? (history ? { kind: 'unavailable' } : { kind: 'unused', usedTokens: 0, contextWindow: null, percent: 0 });
    return { sessionId, model, hasNativeHistory: history, context };
  }

  performanceSnapshot(sessionId) {
    const { model } = this.contextSnapshot(sessionId);
    const binding = model ? this.adapter.bindingForSession(sessionId) : null;
    const native = binding ? this.runtime.getSession(binding.threadId) : null;
    return { sessionId, model, throughput: nativeTurnThroughputView(native, this.runtime.status()) };
  }

  async snapshot(sessionId, modelId) {
    const agent = this.requireSession(sessionId);
    const connection = this.runtime.status()?.changedAt;
    if (connection !== this.connection) {
      this.connection = connection;
      this.invalidateAccount();
    }
    const accountGeneration = this.accountGeneration;
    const model = this.selectedModel(sessionId, modelId);
    const binding = this.adapter.bindingForSession(sessionId);
    const native = binding ? this.runtime.getSession(binding.threadId) : null;
    const configured = this.adapter.configuration(sessionId).serviceTier;
    const nativeTier = native?.nativeSettings?.serviceTier;
    const tier = configured ?? nativeTier ?? await this.nativeConfigTier();
    const supportsFast = model.serviceTiers?.some(entry => entry?.id === "priority") === true;
    // API-key profiles have no ChatGPT rate-limit windows and the official CLI
    // rejects account/rateLimits/read for them. Skip that RPC and report no quota.
    const quota = this.runtime.isApiKeyProfile?.() === true
      ? { available: false }
      : await this.quotaReader.read({ modelSlug: model.id });
    // A runtime change while asynchronous quota/config reads were in flight
    // must not show another Linux account's quota under this Session.
    if (this.runtime.status()?.changedAt !== connection || this.accountGeneration !== accountGeneration) {
      return { model: model.id, fast: { available: false, enabled: false }, quota: { available: false }, context: { kind: "unavailable" } };
    }
    // Re-read after asynchronous quota/config work: the Session may have rebound
    // or its native model/Turn may have changed while that work was in flight.
    const currentBinding = this.adapter.bindingForSession(sessionId);
    const currentNative = currentBinding ? this.runtime.getSession(currentBinding.threadId) : null;
    const latestTurn = currentNative?.turns?.at(-1);
    const contextRevisionChanged = currentNative?.contextUsageState?.revision !== native?.contextUsageState?.revision;
    const sampleMatches = !contextRevisionChanged && currentBinding?.epoch === binding?.epoch
      && currentBinding?.threadId === binding?.threadId
      && currentNative?.id === currentBinding?.threadId
      && currentNative?.tokenUsageConnectionAt === connection
      && typeof currentNative?.tokenUsageModel === "string"
      && currentNative.tokenUsageModel === model.id
      && currentNative.nativeSettings?.model === model.id
      && typeof currentNative?.tokenUsageTurnId === "string"
      && currentNative.tokenUsageTurnId === latestTurn?.id;
    return {
      model: model.id,
      fast: { available: supportsFast && tier !== undefined, enabled: supportsFast && tier === "priority" },
      quota,
      context: this.contextState({
        sessionId, agent, binding, currentBinding, currentNative, sampleMatches, contextRevisionChanged,
      }),
    };
  }

  contextState({ sessionId, agent, binding, currentBinding, currentNative, sampleMatches, contextRevisionChanged = false }) {
    const unavailable = { kind: "unavailable" };
    // A new Agent or binding after the quota/config awaits must never inherit
    // context (including a zero reading) from the earlier state domain.
    if (this.getAgent(sessionId) !== agent || currentBinding?.threadId !== binding?.threadId
      || currentBinding?.epoch !== binding?.epoch || contextRevisionChanged) return unavailable;
    if (currentBinding && currentBinding.bindingMode !== "native") return unavailable;
    if (currentBinding && (!currentNative || currentNative.id !== currentBinding.threadId)) return unavailable;

    const pendingThreads = this.adapter.pendingThreads;
    const activeRootTurns = this.adapter.activeRootTurns;
    if (typeof pendingThreads?.has !== "function" || typeof activeRootTurns?.get !== "function"
      || currentNative && !Array.isArray(currentNative.turns)) return unavailable;
    if (pendingThreads.has(sessionId)
      || currentBinding && activeRootTurns.get(currentBinding.threadId) > 0
      || currentNative?.turns?.some(turn => turn?.status === "inProgress")) {
      return { kind: "pending" };
    }
    const nativeContext = codexNativeContextView(currentNative, this.runtime.status());
    if (nativeContext?.kind === "pending") return nativeContext;
    if (sampleMatches && nativeContext) return nativeContext;

    // model/list does not supply a context window. Zero is established only by
    // the absence of DSH Turns and native Turns, never from a missing/stale sample.
    if (currentNative?.turns.length) return unavailable;
    let events;
    let seq;
    try {
      events = sessionEvents(agent.session);
      seq = agent.session.seq;
    } catch {
      return unavailable;
    }
    if (!Array.isArray(events) || events.some(event => typeof event?.type !== "string")) return unavailable;
    // A truncated/partial event snapshot cannot establish that there were no Turns.
    if (Number.isSafeInteger(seq) && seq > events.length) return unavailable;
    if (events.some(event => event.type.startsWith("turn/"))) return unavailable;
    return { kind: "unused", usedTokens: 0, contextWindow: null, percent: 0 };
  }

  async setFast(sessionId, modelId, enabled) {
    this.requireSession(sessionId);
    if (typeof enabled !== "boolean") {
      throw controlError("CODEX_RELAY_FAST_INVALID", "enabled must be a boolean.", 400);
    }
    const model = this.selectedModel(sessionId, modelId);
    if (!model.serviceTiers?.some(entry => entry?.id === "priority")) {
      throw controlError("CODEX_RELAY_FAST_UNSUPPORTED", "Fast service tier is unavailable for this model.", 409);
    }
    if (this.pending.has(sessionId)) {
      throw controlError("CODEX_RELAY_FAST_BUSY", "A speed change is already running for this Session.", 409);
    }
    this.pending.add(sessionId);
    try {
      const selectedConnection = this.runtime.status()?.changedAt;
      const binding = this.adapter.bindingForSession(sessionId);
      const native = binding ? this.runtime.getSession(binding.threadId) : null;
      if (this.adapter.pendingThreads?.has(sessionId)
        || binding && this.adapter.activeRootTurns?.get(binding.threadId) > 0
        || native?.turns?.some(turn => turn.status === "inProgress")) {
        throw controlError("CODEX_RELAY_FAST_BUSY", "Wait for this Codex Turn to finish before changing speed.", 409);
      }
      if (this.runtime.status()?.changedAt !== selectedConnection) {
        throw controlError("CODEX_RELAY_RUNTIME_CHANGED", "Linux Codex runtime changed; retry the speed selection.", 409);
      }
      const serviceTier = enabled ? "priority" : "default";
      // Blank/not-loaded Threads persist the pending choice in their DSH link;
      // thread/start or thread/resume applies it when the Thread actually loads.
      if (binding && native) {
        try {
          await this.runtime.request("thread/settings/update", { threadId: binding.threadId, serviceTier });
        } catch (cause) {
          throw controlError("CODEX_RELAY_FAST_FAILED", "Linux Codex rejected the speed change.", 502, cause);
        }
        if (this.runtime.status()?.changedAt !== selectedConnection) {
          throw controlError("CODEX_RELAY_RUNTIME_CHANGED", "Linux Codex runtime changed; retry the speed selection.", 409);
        }
        this.runtime.patchSession?.(binding.threadId, {
          nativeSettings: { ...native.nativeSettings, serviceTier },
        });
      }
      this.adapter.configure(sessionId, { serviceTier });
      return this.snapshot(sessionId, model.id);
    } finally {
      this.pending.delete(sessionId);
    }
  }

  async nativeConfigTier() {
    if (this.now() < this.configTierAt) return this.configTier;
    this.configTierAt = this.now() + 60_000;
    const generation = this.accountGeneration;
    const connection = this.runtime.status()?.changedAt;
    try {
      const result = await this.runtime.request("config/read", { includeLayers: false });
      if (generation !== this.accountGeneration || connection !== this.runtime.status()?.changedAt) return undefined;
      const tier = result?.config?.service_tier;
      this.configTier = tier === "priority" ? "priority" : tier == null || tier === "default" ? "default" : undefined;
    } catch {
      if (generation === this.accountGeneration && connection === this.runtime.status()?.changedAt) this.configTier = undefined;
    }
    return this.configTier;
  }
}

function controlError(code, message, statusCode, cause) {
  const error = new Error(message, cause ? { cause } : undefined);
  error.code = code;
  error.statusCode = statusCode;
  return error;
}
