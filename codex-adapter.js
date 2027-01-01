import { sessionEvents, toolCallId as ToolCallId } from "./dsh-compat.mjs";
import { modelDisplayName } from './model-display-name.mjs';
import { catalogEffortIds } from './codex-catalog-refresh.mjs';
import { assertApiEffort } from './codex-api-catalog.mjs';
import { basename, posix } from "node:path";

import { createMessage, createToolResultMessage, LlmAdapter, LlmError } from "@deepseek-ai/dsh-llm";
import { CODEX_ACTIVITY_TOOL } from "./codex-activity-wire.mjs";
import { createRetryNoticeState, diagnoseRetryNotice, isRetryNotice, observeRetryNotice, settleRetryNotice } from "./codex-retry-notice.mjs";

import { RelayMedia, emptyMedia, mergeMedia, mediaMarkdown } from './relay-media.mjs';
import { materializeCodexAttachment } from "./codex-image-input.js";
import { CODEX_APP_DYNAMIC_TOOLS, codexDshToolSurface } from "./codex-tools.js";
import { rebindRequiredStatus } from "./connection-status.mjs";
import { CODEX_EXECUTION_GUIDANCE } from "./execution-guidance.mjs";
import { CodexTurnUsageAccumulator } from "./codex-usage.mjs";
import { prepareNativeRequestContext } from "./codex-request-context.mjs";
import { RelayQuestions, isSteerReceipt, questionTranscript } from './async-questions.mjs';

export const CODEX_PRESET = "relay-codex";
export const CODEX_PROVIDER = "relay-codex";
export const CODEX_THREAD_ACTIVE_WRITER = "CODEX_THREAD_ACTIVE_WRITER";
const CODEX_AUXILIARY_THREAD_SOURCE = "relay.codex.auxiliary";
const IMPORT_STATES = Object.freeze([
  "reserved", "session-created", "hydrated", "attached", "committed",
]);

export class CodexDshAdapter extends LlmAdapter {
  constructor({
    runtime,
    ready,
    linkStore = null,
    attachments = null,
    logger = console,
    dynamicTools = CODEX_APP_DYNAMIC_TOOLS,
    executionGuidance = true,
    executionMode = "enhanced",
    questionContext,
  }) {
    super();
    this.runtime = runtime;
    this.ready = ready;
    this.logger = logger;
    this.linkStore = linkStore;
    this.attachments = attachments;
    this.media = new RelayMedia({runtime,attachments,logger});
    this.mediaTurns = new Map();
    if (!["enhanced", "native"].includes(executionMode)) {
      throw new Error(`Unknown Codex execution mode: ${executionMode}`);
    }
    this.executionMode = executionMode;
    this.configuredDynamicTools = dynamicTools;
    this.configuredExecutionGuidance = executionGuidance ? CODEX_EXECUTION_GUIDANCE : undefined;
    this.links = new Map();
    this.settings = new Map();
    this.bindingModes = new Map();
    this.importStates = new Map();
    this.dshOwnedTurnIds = new Map();
    this.pendingThreads = new Map();
    this.agents = new Map();
    this.dshToolNames = new Map();
    this.appliedDynamicToolSignatures = new Map();
    this.rebindStates = new Map();
    this.bindingEpochs = new Map();
    this.bindingStateDomains = new Map();
    this.subagentBindings = new Map();
    this.subagentBindingConflicts = new Set();
    this.activeRootTurns = new Map();
    this.activeTurnSignals = new Map();
    this.interactionTurns = new Map();
    if (questionContext) {
      this.questions = new RelayQuestions(questionContext, this);
      this.askRelayQuestions = input => this.questions.ask(input);
    }
    for (const [sessionId, record] of linkStore?.entries() ?? []) {
      if (record.threadId) this.links.set(sessionId, record.threadId);
      if (typeof record.stateDomain === "string") this.bindingStateDomains.set(sessionId, record.stateDomain);
      this.settings.set(sessionId, record.config);
      this.bindingModes.set(sessionId, record.bindingMode === "imported" ? "imported" : "native");
      if (record.bindingMode === "imported" && IMPORT_STATES.includes(record.importState)) {
        this.importStates.set(sessionId, record.importState);
      }
      if (Array.isArray(record.dshTurnIds)) {
        this.dshOwnedTurnIds.set(sessionId, new Set(record.dshTurnIds));
      }
    }
  }

  async runtimeReady() {
    // Do not capture a one-time rejected (or one-time resolved) startup Promise.
    // Settings can replace an unavailable WSL backend later in this DSH process.
    await (typeof this.runtime.whenReady === "function" ? this.runtime.whenReady() : this.ready);
    const status = this.runtime.status?.();
    if (status && status.state !== "connected") {
      const error = new Error(status.message ?? "Codex App Server is unavailable.");
      error.code = status.code ?? "CODEX_APP_SERVER_NOT_RUNNING";
      throw error;
    }
  }

  isNativeExecution() {
    return this.executionMode === "native" || this.runtime.isNativeRuntime?.() === true
      || this.runtime.client?.isWsl === true;
  }

  get dynamicTools() {
    return this.isNativeExecution() ? [] : this.configuredDynamicTools;
  }

  get executionGuidance() {
    return this.isNativeExecution() ? undefined : this.configuredExecutionGuidance;
  }

  providerInfo() {
    return { id: CODEX_PROVIDER, name: "DSH-Codex Relay" };
  }

  async listModels() {
    await this.runtimeReady();
    return runtimeModels(this.runtime)
      .sort((left, right) => Number(Boolean(right.isDefault)) - Number(Boolean(left.isDefault)))
      .map((model) => ({
        provider: CODEX_PROVIDER,
        id: model.id,
        name: modelDisplayName(model),
        description: model.description,
        inputModalities: ["text", "image"],
      }));
  }

  async resolveModel(provider, model) {
    await this.runtimeReady();
    const info = runtimeModels(this.runtime).find((candidate) => candidate.id === model);
    const ids = catalogEffortIds(info);
    return {
      provider,
      id: model,
      name: modelDisplayName(info ?? { id: model }),
      inputModalities: ["text", "image"],
      ...(ids.length ? { reasoning: {
        efforts: ids.map(id => ({ id, name: reasoningEffortName(id) || id })),
        ...(ids.includes(info.defaultReasoningEffort) ? { defaultEffort: info.defaultReasoningEffort } : {}),
      } } : {}),
    };
  }

  async prepareCall(provider, model, signal) {
    // Same public SDK contract as LlmAdapter.prepareCall, retaining the exact
    // capability snapshot for metadata-only reconciliation at dispatch boundaries.
    const modelInfo = await this.resolveModel(provider, model, signal);
    const modelSnapshot = structuredClone(modelInfo);
    const prepared = { model: modelInfo, stream: options => {
      // Root capabilities are not part of today's PreparedAdapterCall, but a
      // future root declaration must never be erased by this compatibility fix.
      const known = ["model", "stream", "context"];
      const evidence = Object.keys(prepared).some(key => !known.includes(key)) ? undefined : {
        model: modelSnapshot,
        context: prepared.context !== undefined ? prepared.context : prepared.model?.context,
        systemPromptUpdate: modelSnapshot.systemPromptUpdate,
      };
      return this.stream(options, evidence);
    } };
    return prepared;
  }

  attachAgent(agent, requestedPreset = effectivePreset(agent.session)) {
    const previous = this.agents.get(String(agent.id));
    if (previous && (previous !== agent || requestedPreset !== CODEX_PRESET)) this.detachAgent(agent.id);
    this.agents.set(String(agent.id), agent);
    if (requestedPreset !== CODEX_PRESET) {
      this.workbench?.forget(String(agent.id));
      return false;
    }
    this.configuration(agent.id, agent.session.header.cwd);
    return true;
  }

  servesAgent(agent) {
    return effectivePreset(agent.session) === CODEX_PRESET;
  }

  detachAgent(sessionId) {
    const key = String(sessionId);
    this.workbench?.forget(key);
    this.agents.delete(key);
    this.dshToolNames.delete(key);
    this.appliedDynamicToolSignatures.delete(key);
    this.releaseSubagentBindings(key);
    this.bumpBindingEpoch(key);
  }

  configuration(sessionId, cwd) {
    const key = String(sessionId);
    const existing = this.settings.get(key);
    if (existing) return existing;
    const models = runtimeModels(this.runtime);
    const model = models.find((candidate) => candidate.isDefault) ?? models[0];
    const config = {
      model: model?.id ?? "gpt-5-codex",
      effort: model?.defaultReasoningEffort ?? null,
      sandbox: "workspace-write",
      approvalPolicy: "on-request",
      cwd: cwd ?? process.cwd(),
    };
    this.settings.set(key, config);
    return config;
  }

  currentStateDomain() {
    if (this.runtime.isNativeRuntime?.() !== true && this.runtime.client?.isWsl !== true) return null;
    const info = this.runtime.status?.()?.runtime;
    if (typeof info?.distribution !== "string" || !info.distribution.trim()
      || typeof info.codexHome !== "string" || !info.codexHome.startsWith("/")) return null;
    // Metadata only: no account identity, credential file or token is read.
    return JSON.stringify({ version: 1, kind: "wsl", distribution: info.distribution.trim().toLowerCase(),
      codexHome: posix.normalize(info.codexHome) });
  }

  assertBindingStateDomain(sessionId) {
    const key = String(sessionId);
    const domain = this.bindingStateDomains.get(key);
    if (domain !== undefined && domain !== this.currentStateDomain()) {
      const error = new LlmError(
        "This DSH Session belongs to another Linux Codex state directory. Return to its original WSL distribution and CODEX_HOME; the original binding was preserved and no Thread was created, adopted, or forked.",
        "CODEX_THREAD_STATE_DOMAIN_MISMATCH",
      );
      error.retryable = false;
      error.sessionId = key;
      error.threadId = this.links.get(key);
      throw error;
    }
  }

  stampBindingStateDomain(sessionId, domain = this.currentStateDomain()) {
    const key = String(sessionId);
    if (domain === null || this.bindingStateDomains.get(key) === domain) return false;
    this.bindingStateDomains.set(key, domain);
    return true;
  }

  configure(sessionId, patch = {}) {
    const key = String(sessionId);
    if (this.links.has(key)) this.assertBindingStateDomain(key);
    const previous = this.configuration(key);
    const next = { ...previous, ...compact(patch) };
    // Check before storing or silently replacing an old model's effort.
    if (this.runtime.isApiKeyProfile?.() === true) assertApiEffort(next.effort);
    if (next.model !== previous.model && patch.effort == null && previous.effort != null) {
      const selected = runtimeModels(this.runtime).find(model => model.id === next.model);
      const offered = catalogEffortIds(selected);
      if (Array.isArray(selected?.supportedReasoningEfforts) && !offered.includes(previous.effort)) {
        next.effort = offered.includes(selected.defaultReasoningEffort) ? selected.defaultReasoningEffort : null;
      }
    }
    this.settings.set(key, next);
    const threadId = this.links.get(key);
    if (threadId) {
      patchRuntimeSession(this.runtime, threadId, next);
    }
    this.persistLink(key);
    return structuredClone(next);
  }

  async ensureThread(sessionId, dynamicTools = this.dynamicTools, inheritedProvenance = null) {
    const key = String(sessionId);
    const pending = this.pendingThreads.get(key);
    if (pending) return pending;
    const blocked = this.rebindStates.get(key);
    if (blocked && !sameProvenance(blocked.details, inheritedProvenance)) {
      throw rebindRequiredError(blocked);
    }
    const operation = (!this.links.has(key) && inheritedProvenance?.threadId
      ? this.forkInheritedThread(key, dynamicTools, inheritedProvenance)
      : this.createOrResumeThread(key, dynamicTools)).finally(() => {
      this.pendingThreads.delete(key);
    });
    this.pendingThreads.set(key, operation);
    return operation;
  }

  async forkInheritedThread(sessionId, dynamicTools, provenance) {
    await this.runtimeReady();
    const sourceSessionId = this.dshSessionForThread(provenance.threadId);
    if (!provenance.turnId
      || !sourceSessionId
      || sourceSessionId === sessionId
      || this.rebindStates.has(sourceSessionId)) {
      this.logger.error(
        `Codex App Server thread/fork was not authorized for child ${sessionId}: `
        + `thread=${provenance.threadId}, turn=${provenance.turnId ?? "missing"}, `
        + `sourceSession=${sourceSessionId ?? "missing"}, `
        + `sourceRequiresRebind=${sourceSessionId ? this.rebindStates.has(sourceSessionId) : false}`,
      );
      throw this.enterRebindRequired(sessionId, provenance);
    }
    this.assertBindingStateDomain(sourceSessionId);
    const stateDomain = this.currentStateDomain();
    if (this.isNativeExecution()) dynamicTools = [];
    const settings = { ...this.configuration(sessionId), dynamicTools };
    if (this.runtime.isNativeRuntime?.() === true || this.runtime.client?.isWsl === true) {
      delete settings.developerInstructions;
    }
    let forked;
    try {
      forked = await this.runtime.forkSession(provenance.threadId, {
        ...settings,
        lastTurnId: provenance.turnId,
      });
    } catch (cause) {
      this.logger.error(
        `Codex App Server thread/fork failed for thread ${provenance.threadId}, `
        + `turn ${provenance.turnId}: ${cause?.stack ?? cause}`,
      );
      throw this.enterRebindRequired(sessionId, provenance, cause);
    }
    const existingSession = this.dshSessionForThread(forked?.id);
    if (!forked?.id || forked.id === provenance.threadId
      || (existingSession && existingSession !== sessionId)) {
      throw this.enterRebindRequired(sessionId, provenance,
        new Error("Codex App Server returned an invalid or already-bound forked Thread"));
    }

    this.links.set(sessionId, forked.id);
    this.stampBindingStateDomain(sessionId, stateDomain);
    this.bindingModes.set(sessionId, "native");
    this.rebindStates.delete(sessionId);
    this.bumpBindingEpoch(sessionId);
    this.persistLink(sessionId);

    const signature = JSON.stringify(dynamicTools);
    const sourceSignature = this.appliedDynamicToolSignatures.get(sourceSessionId);
    if (sourceSignature !== signature || this.runtime.isNativeRuntime?.() === true || this.runtime.client?.isWsl === true) {
      try {
        await this.runtime.resumeSession(forked.id, settings);
      } catch (error) {
        throw persistedResumeError(sessionId, forked.id, error, this);
      }
    }
    this.appliedDynamicToolSignatures.set(sessionId, signature);
    return forked.id;
  }

  enterRebindRequired(sessionId, provenance, cause) {
    const status = rebindRequiredStatus(provenance);
    this.rebindStates.set(String(sessionId), status);
    this.bumpBindingEpoch(sessionId);
    return rebindRequiredError(status, cause);
  }

  async createOrResumeThread(sessionId, dynamicTools) {
    await this.runtimeReady();
    this.assertBindingStateDomain(sessionId);
    const stateDomain = this.currentStateDomain();
    if (this.isNativeExecution()) dynamicTools = [];
    const settings = { ...this.configuration(sessionId), dynamicTools };
    if (this.runtime.isNativeRuntime?.() === true || this.runtime.client?.isWsl === true) {
      delete settings.developerInstructions;
    }
    const signature = JSON.stringify(dynamicTools);
    const linked = this.links.get(sessionId);
    if (linked && hasRuntimeSession(this.runtime, linked)) {
      if (this.appliedDynamicToolSignatures.get(sessionId) !== signature) {
        await this.runtime.resumeSession(linked, settings);
        this.appliedDynamicToolSignatures.set(sessionId, signature);
      }
      if (this.stampBindingStateDomain(sessionId, stateDomain)) this.persistLink(sessionId);
      return linked;
    }
    if (linked) {
      try {
        await this.runtime.resumeSession(linked, settings);
        this.appliedDynamicToolSignatures.set(sessionId, signature);
        if (this.stampBindingStateDomain(sessionId, stateDomain)) this.persistLink(sessionId);
        return linked;
      } catch (error) {
        throw persistedResumeError(sessionId, linked, error, this);
      }
    }
    const created = await this.runtime.createSession({
      ...settings,
      ...(this.executionGuidance ? { developerInstructions: settings.developerInstructions ?? this.executionGuidance } : {}),
    });
    this.links.set(sessionId, created.id);
    this.stampBindingStateDomain(sessionId, stateDomain);
    this.bumpBindingEpoch(sessionId);
    this.appliedDynamicToolSignatures.set(sessionId, signature);
    this.persistLink(sessionId);
    return created.id;
  }

  persistLink(sessionId) {
    this.linkStore?.set(sessionId, {
      threadId: this.links.get(sessionId) ?? null,
      config: this.configuration(sessionId),
      bindingMode: this.bindingModes.get(sessionId) ?? "native",
      ...(this.bindingStateDomains.has(sessionId) ? { stateDomain: this.bindingStateDomains.get(sessionId) } : {}),
      ...(this.importStates.has(sessionId) ? { importState: this.importStates.get(sessionId) } : {}),
      ...(this.dshOwnedTurnIds.has(sessionId)
        ? { dshTurnIds: [...this.dshOwnedTurnIds.get(sessionId)].sort() }
        : {}),
    });
  }

  bindImportedThread(sessionId, threadId, config = {}) {
    const key = String(sessionId ?? "").trim();
    const candidate = String(threadId ?? "").trim();
    if (!key) throw new Error("DSH sessionId is required for an imported binding");
    if (!candidate) throw new Error("Codex threadId is required for an imported binding");
    const existingSession = this.dshSessionForThread(candidate);
    if (existingSession && existingSession !== key) {
      throw new Error(`Codex thread ${candidate} is already bound to DSH session ${existingSession}`);
    }
    const existingThread = this.links.get(key);
    if (existingThread && existingThread !== candidate) {
      throw new Error(`DSH session ${key} is already bound to Codex thread ${existingThread}`);
    }
    if (existingThread) this.assertBindingStateDomain(key);
    const nextConfig = { ...this.configuration(key, config.cwd), ...compact(config) };
    this.links.set(key, candidate);
    this.stampBindingStateDomain(key);
    this.rebindStates.delete(key);
    this.bumpBindingEpoch(key);
    this.settings.set(key, nextConfig);
    this.bindingModes.set(key, "imported");
    if (!this.importStates.has(key)) this.importStates.set(key, "reserved");
    this.persistLink(key);
    return this.bindingForSession(key);
  }

  replaceImportedSession(oldSessionId, newSessionId) {
    const oldKey = String(oldSessionId ?? "").trim();
    const newKey = String(newSessionId ?? "").trim();
    if (!oldKey) throw new Error("Old DSH sessionId is required for an imported binding replacement");
    if (!newKey) throw new Error("New DSH sessionId is required for an imported binding replacement");
    if (oldKey === newKey) return this.bindingForSession(oldKey);
    if (this.bindingModes.get(oldKey) !== "imported") {
      throw new Error(`DSH session ${oldKey} is not an imported Codex binding`);
    }
    const threadId = this.links.get(oldKey);
    if (!threadId) throw new Error(`DSH session ${oldKey} is not bound to a Codex thread`);
    const existingSession = this.dshSessionForThread(threadId);
    if (existingSession && existingSession !== oldKey) {
      throw new Error(`Codex thread ${threadId} is already bound to DSH session ${existingSession}`);
    }
    const existingThread = this.links.get(newKey);
    if (existingThread && existingThread !== threadId) {
      throw new Error(`DSH session ${newKey} is already bound to Codex thread ${existingThread}`);
    }

    this.assertBindingStateDomain(oldKey);
    const stateDomain = this.bindingStateDomains.get(oldKey);
    const config = structuredClone(this.configuration(oldKey));
    const ownedTurnIds = this.dshOwnedTurnIds.get(oldKey);
    const replacementRecord = {
      threadId,
      config,
      bindingMode: "imported",
      importState: "committed",
      ...(stateDomain !== undefined ? { stateDomain } : {}),
      ...(ownedTurnIds ? { dshTurnIds: [...ownedTurnIds].sort() } : {}),
    };
    this.linkStore?.replace(oldKey, newKey, replacementRecord);

    this.links.delete(oldKey);
    this.bindingStateDomains.delete(oldKey);
    this.settings.delete(oldKey);
    this.bindingModes.delete(oldKey);
    this.importStates.delete(oldKey);
    this.dshOwnedTurnIds.delete(oldKey);
    this.appliedDynamicToolSignatures.delete(oldKey);

    this.links.set(newKey, threadId);
    if (stateDomain !== undefined) this.bindingStateDomains.set(newKey, stateDomain);
    this.rebindStates.delete(newKey);
    this.bumpBindingEpoch(oldKey);
    this.bumpBindingEpoch(newKey);
    this.settings.set(newKey, config);
    this.bindingModes.set(newKey, "imported");
    this.importStates.set(newKey, "committed");
    if (ownedTurnIds) this.dshOwnedTurnIds.set(newKey, new Set(ownedTurnIds));
    return this.bindingForSession(newKey);
  }

  markImportState(sessionId, state) {
    const key = String(sessionId);
    if (this.bindingModes.get(key) !== "imported") {
      throw new Error(`DSH session ${key} is not an imported Codex binding`);
    }
    const nextIndex = IMPORT_STATES.indexOf(state);
    if (nextIndex === -1) throw new Error(`unknown Codex import state ${state}`);
    const current = this.importStates.get(key) ?? "reserved";
    if (nextIndex >= IMPORT_STATES.indexOf(current)) {
      this.importStates.set(key, state);
      this.persistLink(key);
    }
    return this.bindingForSession(key);
  }

  bindingForSession(sessionId) {
    const key = String(sessionId);
    const threadId = this.links.get(key);
    if (!threadId) return null;
    return {
      sessionId: key,
      threadId,
      // In-memory ABA fence only; never changes the persisted Thread state domain.
      epoch: this.bindingEpochs.get(key) ?? 0,
      config: structuredClone(this.configuration(key)),
      bindingMode: this.bindingModes.get(key) ?? "native",
      importState: this.importStates.get(key) ?? null,
    };
  }

  bindingForThread(threadId) {
    const sessionId = this.dshSessionForThread(String(threadId));
    return sessionId ? this.bindingForSession(sessionId) : null;
  }

  ownedTurnIdsForSession(sessionId) {
    return new Set(this.dshOwnedTurnIds.get(String(sessionId)) ?? []);
  }

  recordOwnedTurn(sessionId, turnId) {
    const key = String(sessionId);
    if (this.bindingModes.get(key) !== "imported") return;
    const candidate = String(turnId ?? "").trim();
    if (!candidate) throw new Error("Codex turnId is required");
    let turns = this.dshOwnedTurnIds.get(key);
    if (!turns) {
      turns = new Set();
      this.dshOwnedTurnIds.set(key, turns);
    }
    if (turns.has(candidate)) return;
    turns.add(candidate);
    this.persistLink(key);
  }

  threadFor(sessionId) {
    return this.links.get(String(sessionId)) ?? null;
  }

  dshSessionForThread(threadId) {
    for (const [sessionId, candidate] of this.links) {
      if (candidate === threadId) return sessionId;
    }
    return null;
  }

  interactionBindingForThread(threadId) {
    const requestThreadId = optionalIdentity(threadId);
    if (!requestThreadId) return null;
    const directSessionId = this.dshSessionForThread(requestThreadId);
    if (directSessionId) {
      try { this.assertBindingStateDomain(directSessionId); }
      catch { return null; }
      return Object.freeze({
        sessionId: directSessionId,
        rootThreadId: requestThreadId,
        requestThreadId,
      });
    }

    if (this.subagentBindingConflicts.has(requestThreadId)) return null;
    const observed = this.subagentBindings.get(requestThreadId);
    if (observed) {
      try { this.assertBindingStateDomain(observed.sessionId); }
      catch { return null; }
      const visited = new Set();
      let currentThreadId = requestThreadId;
      while (currentThreadId !== observed.rootThreadId) {
        if (visited.has(currentThreadId) || this.subagentBindingConflicts.has(currentThreadId)) {
          return null;
        }
        visited.add(currentThreadId);
        const current = this.subagentBindings.get(currentThreadId);
        if (!current
          || current.sessionId !== observed.sessionId
          || current.rootThreadId !== observed.rootThreadId
          || current.epoch !== observed.epoch) {
          return null;
        }
        currentThreadId = current.parentThreadId;
      }
      if (this.links.get(observed.sessionId) !== observed.rootThreadId
        || (this.bindingEpochs.get(observed.sessionId) ?? 0) !== observed.epoch
        || this.rebindStates.has(observed.sessionId)
        || !this.activeRootTurns.has(observed.rootThreadId)) {
        return null;
      }
      return Object.freeze({
        sessionId: observed.sessionId,
        rootThreadId: observed.rootThreadId,
        requestThreadId,
      });
    }

    return null;
  }

  observeSubagentActivity(message) {
    if (message.method !== "item/started" && message.method !== "item/completed") return false;
    const item = message.params?.item;
    if (item?.type === 'collabAgentToolCall' && item.tool === 'spawnAgent' && item.status === 'completed'
      && message.method === 'item/completed' && item.senderThreadId === message.params?.threadId && Array.isArray(item.receiverThreadIds)) {
      let changed=false;
      for (const agentThreadId of item.receiverThreadIds.slice(0,64)) {
        if (this.observeSubagentActivity({method:message.method,params:{threadId:item.senderThreadId,item:{type:'subAgentActivity',agentThreadId}}}))changed=true;
      }
      return changed;
    }
    if (item?.type !== "subAgentActivity") return false;
    const parentThreadId = optionalIdentity(message.params?.threadId);
    const childThreadId = optionalIdentity(item.agentThreadId);
    if (!parentThreadId || !childThreadId || parentThreadId === childThreadId || this.dshSessionForThread(childThreadId)) return false;
    if (this.subagentBindingConflicts.has(childThreadId)) return false;
    const parent = this.interactionBindingForThread(parentThreadId);
    if (!parent) return false;
    const next = Object.freeze({
      sessionId: parent.sessionId,
      rootThreadId: parent.rootThreadId,
      parentThreadId,
      epoch: this.bindingEpochs.get(parent.sessionId) ?? 0,
    });
    const current = this.subagentBindings.get(childThreadId);
    if (current && !sameSubagentBinding(current, next)) {
      this.subagentBindings.delete(childThreadId);
      this.subagentBindingConflicts.add(childThreadId);
      return false;
    }
    this.subagentBindings.set(childThreadId, next);
    return true;
  }

  releaseSubagentBindings(sessionId, rootThreadId = null) {
    const key = String(sessionId);
    for (const [threadId, binding] of this.subagentBindings) {
      if (binding.sessionId === key && (!rootThreadId || binding.rootThreadId === rootThreadId)) {
        this.subagentBindings.delete(threadId);
      }
    }
  }

  dshSessionForInteractionThread(threadId) {
    return this.interactionBindingForThread(threadId)?.sessionId ?? null;
  }

  statusForSession(sessionId) {
    const key = String(sessionId);
    const status = this.rebindStates.get(key);
    if (status) return structuredClone(status);
    const questionIssue = this.questions?.issues.get(this.agents.get(key));
    return questionIssue ? { ...this.runtime.status(), questionIssue } : null;
  }

  captureRequestOwnership(request) {
    const threadId = requiredIdentity(
      request.params?.threadId ?? request.params?.conversationId,
      "threadId",
    );
    const binding = this.interactionBindingForThread(threadId);
    if (!binding) throw requestOwnershipError(request, "has no owning DSH Session");
    if (this.rebindStates.has(binding.sessionId)) throw requestOwnershipError(request, "requires rebind");
    return Object.freeze({
      requestId: String(request.id),
      sessionId: binding.sessionId,
      threadId,
      rootThreadId: binding.rootThreadId,
      turnId: optionalIdentity(request.params?.turnId),
      itemId: optionalIdentity(request.params?.itemId ?? request.params?.callId),
      epoch: this.bindingEpochs.get(binding.sessionId) ?? 0,
    });
  }

  assertRequestOwnership(ownership, request) {
    const currentBinding = this.interactionBindingForThread(ownership.threadId);
    const currentEpoch = this.bindingEpochs.get(ownership.sessionId) ?? 0;
    const currentTurn = optionalIdentity(request.params?.turnId);
    const currentItem = optionalIdentity(request.params?.itemId ?? request.params?.callId);
    if (String(request.id) !== ownership.requestId
      || currentBinding?.sessionId !== ownership.sessionId
      || currentBinding?.rootThreadId !== ownership.rootThreadId
      || this.links.get(ownership.sessionId) !== ownership.rootThreadId
      || currentEpoch !== ownership.epoch
      || currentTurn !== ownership.turnId
      || currentItem !== ownership.itemId
      || !this.agents.has(ownership.sessionId)
      || this.rebindStates.has(ownership.sessionId)) {
      throw requestOwnershipError(request,
        `is stale for DSH Session ${ownership.sessionId}; rebind required`, ownership);
    }
    return true;
  }

  bumpBindingEpoch(sessionId) {
    const key = String(sessionId);
    this.bindingEpochs.set(key, (this.bindingEpochs.get(key) ?? 0) + 1);
    this.interactionTurns.get(key)?.abort();
    this.questions?.forget(key);
  }

  disposeInteractions() {
    for (const controller of this.interactionTurns.values()) controller.abort();
    this.interactionTurns.clear();
    this.questions?.dispose();
  }

  hasDshTool(sessionId, name) {
    return this.dshToolName(sessionId, name) !== undefined;
  }

  dshToolName(sessionId, name) {
    if (this.isNativeExecution()) return undefined;
    return this.dshToolNames.get(String(sessionId))?.get(name);
  }

  signalForInteractionThread(threadId) {
    const binding = this.interactionBindingForThread(threadId);
    return binding ? this.activeTurnSignals.get(binding.rootThreadId) : undefined;
  }

  async *stream(options, contextMetadata) {
    if (options.purpose) {
      yield* this.streamAuxiliary(options);
      return;
    }
    const sessionId = String(options.sessionId ?? "");
    if (!sessionId) throw new Error("Relay Codex adapter requires a DSH session id");
    const linkedAgent=this.agents.get(sessionId);
    const work=linkedAgent && this.workbench && this.servesAgent(linkedAgent) && linkedAgent.session.header.origin!=='subagent'
      ? this.workbench.begin(sessionId) : undefined;
    let outcome='failed';
    try {
      for await (const chunk of this.streamRoot(options,contextMetadata,sessionId,work)) {
        if (chunk.type==='finish') outcome=work?.outcome??(chunk.reason.kind==='stop'?'completed':chunk.reason.kind==='aborted'?'aborted':'failed');
        yield chunk;
      }
    } finally { work?.finish(options.signal?.aborted?'aborted':outcome); }
  }

  async *streamRoot(options,contextMetadata,sessionId,work) {
    // Capture the immutable header/Agent/binding/connection epoch before ANY
    // input materialization or native Thread setup can await a user route change.
    const contextAgent = this.agents.get(sessionId);
    this.questions?.forget(sessionId);
    const reconcileRequestContext = prepareNativeRequestContext(this, contextAgent, options, contextMetadata);
    const input = await latestUserInput(options.messages, this.attachments, options.signal, contextAgent?.session);
    if (!input) throw new Error("Relay Codex adapter received no user text or image input");
    const agent = this.agents.get(sessionId);
    if (!agent || agent !== contextAgent) throw new Error(`Relay Codex adapter has no attached agent for ${sessionId}`);

    const events = sessionEvents(agent.session);
    const nativePermissions = permissionConfiguration(events);
    let config = this.configure(sessionId, {
      ...(options.provider === CODEX_PROVIDER ? { model: options.model } : {}),
      ...(options.provider === CODEX_PROVIDER ? { effort: options.reasoningEffort } : {}),
      ...nativePermissions,
      cwd: agent.session.header.cwd,
    });
    const selected = runtimeModels(this.runtime).find(model => model.id === config.model);
    if (this.runtime.isNativeRuntime?.() === true && config.serviceTier === "priority"
      && selected && !selected.serviceTiers?.some(tier => tier.id === "priority")) {
      // A model without a Fast service tier must not inherit an earlier model's
      // priority preference and make the new Codex Turn fail unexpectedly.
      const existing = this.threadFor(sessionId);
      if (existing && this.runtime.getSession?.(existing)) {
        await this.runtime.request("thread/settings/update", { threadId: existing, serviceTier: "default" });
      }
      config = this.configure(sessionId, { serviceTier: "default" });
    }
    const dshTools = this.isNativeExecution() ? [] : options.tools ?? [];
    const dshToolSurface = codexDshToolSurface(dshTools, this.dynamicTools);
    const threadId = await this.ensureThread(
      sessionId,
      dshToolSurface.dynamicTools,
      inheritedCodexProvenance(options.messages),
    );
    this.dshToolNames.set(sessionId, dshToolSurface.aliasToOriginal);
    const queue = new ActivityQueue(options.signal);
    const retryNotice = createRetryNoticeState(sessionId, threadId);
    let turnId = null;
    const state = createStreamState();
    const earlyEnd = new Map();
    const onActivity = (message) => {
      if (isRetryNotice(message) && !(message.params?.threadId ?? message.params?.thread?.id)) {
        diagnoseRetryNotice(retryNotice, this.logger, "missing ownership");
      }
      const candidate = message.params?.threadId ?? message.params?.thread?.id;
      if (candidate === threadId) {
        // Mark a completed native turn immediately, even if the stream is
        // still projecting older media or waiting for the turn/start reply.
        if (message.method === 'turn/completed') {
          const ended = message.params.turn;
          if (!turnId) earlyEnd.set(ended?.id, ended?.status);
          else if (ended?.id === turnId) this.questions?.end(state.questionTurn, ended.status);
        }
        if (!turnId || !message.params?.turnId || message.params.turnId===turnId) this.observeSubagentActivity(message);
        queue.push(message);
      } else if (candidate && this.interactionBindingForThread(candidate)?.rootThreadId===threadId) {
        this.observeSubagentActivity(message);
        if (work) queue.push({childActivity:message});
      }
    };
    const stopActivity = subscribeRuntimeActivity(this.runtime, onActivity);
    this.activeRootTurns.set(threadId, (this.activeRootTurns.get(threadId) ?? 0) + 1);
    const turnController = new AbortController();
    const turnSignal = options.signal ? AbortSignal.any([options.signal, turnController.signal]) : turnController.signal;
    this.interactionTurns.get(sessionId)?.abort();
    this.interactionTurns.set(sessionId, turnController);
    this.activeTurnSignals.set(threadId, turnSignal);
    state.retryNotice = retryNotice;
    let retryOutcome = "ended";
    const usage = new CodexTurnUsageAccumulator(this.runtime.getSession?.(threadId)?.tokenUsage?.total);
    const step = events.findLast(event => event.type === "step/start");
    const turn = events.findLast(event => event.type === "turn/start");
    state.location = { turn: turn?.data.turn ?? 1, step: step?.data.step ?? 1 };
    state.media = emptyMedia();
    const origin = this.runtime.status?.()?.runtime;
    state.context = { sessionId, threadId, cwd:agent.session.header.cwd, startedAt:Date.now(), seen:new Set(),
      distribution:origin?.distribution, codexHome:origin?.codexHome, epoch:this.bindingEpochs.get(sessionId) };
    try {
      // Core usually logged the correct metadata already. Repair only a proven
      // native conversation route whose later auxiliary context left stale capacity.
      reconcileRequestContext?.();
      this.assertBindingStateDomain(sessionId);
      work?.bind(threadId,state.location);
      const started = await this.runtime.sendMessage(threadId, {
        ...input,
        ...config,
        collaborationMode: work?.mode ?? 'default',
        reasoningSummary: "auto",
      });
      turnId = started.id;
      this.recordOwnedTurn(sessionId, turnId);
      state.context.turnId = turnId;
      this.mediaTurns.set(threadId,state);
      if (!turnSignal.aborted && this.agents.get(sessionId) === agent && this.threadFor(sessionId) === threadId) {
        state.questionTurn = this.questions?.begin(agent, threadId, turnId, options.signal);
        if (earlyEnd.has(turnId)) this.questions?.end(state.questionTurn, earlyEnd.get(turnId));
      }
      earlyEnd.clear();
      work?.started(turnId);
      let completedTurn = null;
      while (!completedTurn) {
        const message = await queue.next();
        if (message.childActivity) {work?.event(message.childActivity,true);continue;}
        const params = message.params ?? {};
        if (params.turnId && params.turnId !== turnId) continue;
        work?.event(message);
        if (params.turnId === turnId && (message.method === "thread/compacted"
          || message.method === "item/completed" && params.item?.type === "contextCompaction")) {
          reconcileRequestContext?.();
        }
        if (message.method === "thread/tokenUsage/updated") {
          // Lifetime totals include prior Codex Turns; bill only this Turn's delta.
          usage.observe(params.tokenUsage);
          continue;
        }
        if (message.method === "turn/completed") {
          if (params.turn?.id !== turnId) continue;
          this.questions?.end(state.questionTurn, params.turn.status);
          for (const item of params.turn.items ?? []) {
            for (const chunk of await this.completeItem(agent, threadId, turnId, item, state)) yield chunk;
          }
          // Some servers finish a turn without sending the final item again.
          // Preserve its text, but never ask using an unfinished payload.
          for (const [id, text] of state.questionDeltas) {
            for (const chunk of completeTextItem(state, id, 'text', text)) yield chunk;
          }
          state.questionDeltas.clear();
          completedTurn = params.turn;
          // Only drain already-issued steer RPCs, never user deliberation.
          if (state.questionTurn?.sending.size) await Promise.allSettled([...state.questionTurn.sending]);
          break;
        }
        for (const chunk of await this.projectActivity(agent, threadId, turnId, message, state)) yield chunk;
      }

      // A plan may be the sole native answer. Preserve it without synthesizing
      // another turn, and never echo it twice when an assistant answer exists.
      if (completedTurn.status==='completed' && work?.mode==='plan' && ![...state.blocks].some(([id,b])=>b.type==='text' && b.text.trim() && state.textPhases.get(id)!=='commentary')) {
        const proposal=state.planText || completedTurn.items?.findLast(i=>i.type==='plan')?.text;
        if(typeof proposal==='string' && proposal.trim()) {
          const id=`relay-plan:${turnId}`;state.textPhases.set(id,'final_answer');state.completed.add(id);
          for(const chunk of completeTextItem(state,id,'text',mediaMarkdown(proposal,state.context.cwd)))yield chunk;
        }
      }
      // Some App Servers send final deltas without a completed text item.
      for (const [id,block] of state.blocks) {
        if (block.closed) continue;
        block.closed = true;
        const phase=state.textPhases.get(id);
        if (block.type==='text' && !state.completed.has(id)) await this.collectMedia(agent,state,{id,type:'agentMessage',text:block.text,phase});
        const text=block.type==='text' && phase!=='commentary'?mediaMarkdown(block.text,state.context.cwd):block.text;
        yield { type:'block-end',index:block.index,block:{type:block.type,text} };
      }
      this.flushMedia(agent,state);
      retryOutcome = completedTurn.status === "failed" ? "failed"
        : ["interrupted", "cancelled", "canceled", "aborted"].includes(completedTurn.status) ? "aborted"
        : completedTurn.status === "completed" ? "completed" : "ended";
      if(work)work.outcome=retryOutcome;
      const settledRetry = settleRetryNotice(retryNotice, retryOutcome);
      if (settledRetry) this.appendActivity(agent, threadId, turnId, settledRetry, "completed", state);
      if (usage.usage !== undefined) yield { type: "usage", usage: usage.usage };
      if (completedTurn.status === "failed") {
        yield {
          type: "finish",
          reason: { kind: "error", failure: { message: completedTurn.error?.message ?? "Codex turn failed", code: "CODEX_TURN_FAILED" } },
        };
      } else {
        yield {
          type: "finish", reason: { kind: "stop" },
          replayState: { response: {
            threadId, turnId,
            codexPresentation: {
              version: 1,
              blocks: [...state.blocks].map(([itemId, block]) => ({
                index: block.index, itemId, phase: state.textPhases.get(itemId) ?? null,
              })),
            },
          } },
        };
      }
    } catch (error) {
      if (options.signal?.aborted) {
        yield await interruptedTurnFinish({
          runtime: this.runtime,
          logger: this.logger,
          threadId,
          turnId,
          cancelledMessage: "Codex turn cancelled",
        });
        return;
      }
      throw error;
    } finally {
      if (this.mediaTurns.get(threadId)===state) this.mediaTurns.delete(threadId);
      this.flushMedia(agent,state);
      this.questions?.finish(state.questionTurn, retryOutcome === 'completed' && !turnSignal.aborted);
      if (this.interactionTurns.get(sessionId) === turnController) this.interactionTurns.delete(sessionId);
      turnController.abort();
      if (this.activeTurnSignals.get(threadId) === turnSignal) this.activeTurnSignals.delete(threadId);
      // Interrupt RPCs can deliver the last stdout/settlement after next() has
      // rejected. Retain only already-owned commands, never new work or prose.
      if (options.signal?.aborted) {
        for (const message of queue.drain()) {
          const params = message.params ?? {};
          if ((params.turnId ?? params.turn?.id) !== turnId) continue;
          if (message.method === "item/commandExecution/outputDelta" && state.activityItems.has(params.itemId)
            || message.method === "item/codeModeShell/outputDelta"
              && [...state.commandKeys.values()].includes(commandProcessKey(params.processId))) {
            await this.projectActivity(agent, threadId, turnId, message, state);
          }
          const items = message.method === "item/completed" ? [params.item]
            : message.method === "turn/completed" ? params.turn.items ?? [] : [];
          for (const item of items) {
            if (item?.type === "commandExecution" && state.activityItems.has(item.id)) {
              await this.completeItem(agent, threadId, turnId, item, state);
            }
          }
        }
      }
      stopActivity();
      queue.close();
      const activeTurns = this.activeRootTurns.get(threadId) ?? 0;
      if (activeTurns <= 1) {
        this.releaseSubagentBindings(sessionId, threadId);
        this.activeRootTurns.delete(threadId);
      } else {
        this.activeRootTurns.set(threadId, activeTurns - 1);
      }
      const settledRetry = settleRetryNotice(retryNotice, options.signal?.aborted ? "aborted" : retryOutcome);
      if (settledRetry) this.appendActivity(agent, threadId, turnId, settledRetry, "completed", state);
      for (const [id, item] of state.activityItems) {
        if (!state.completedActivities.has(id)) {
          const finalItem = item.type === "commandExecution"
            ? withCommandOutput(state, state.commandKeys.get(id) ?? commandOutputKey(item), item)
            : item;
          this.appendActivity(agent, threadId, turnId, { ...finalItem, status: "failed" }, "completed", state);
        }
      }
      reconcileRequestContext?.();
    }
  }

  async *streamAuxiliary(options) {
    await this.runtimeReady();
    const text = auxiliaryInput(options.messages);
    if (!text) throw new Error(`Relay Codex adapter received no ${options.purpose} input`);
    const sessionId = String(options.sessionId ?? "");
    const agent = this.agents.get(sessionId);
    const cwd = agent?.session.header.cwd ?? this.settings.get(sessionId)?.cwd ?? process.cwd();
    const created = await this.runtime.createSession({
      model: options.model,
      effort: options.reasoningEffort,
      sandbox: "read-only",
      approvalPolicy: "never",
      cwd,
      dynamicTools: [],
      baseInstructions: options.system,
      developerInstructions: auxiliaryInstructions(options.purpose),
      ephemeral: true,
      serviceName: "relay_codex_auxiliary",
      threadSource: CODEX_AUXILIARY_THREAD_SOURCE,
    });
    const threadId = created.id;
    const queue = new ActivityQueue(options.signal);
    const retryNotice = createRetryNoticeState(sessionId, threadId);
    const onActivity = (message) => {
      const candidate = message.params?.threadId ?? message.params?.thread?.id;
      if (isRetryNotice(message) && !candidate) diagnoseRetryNotice(retryNotice, this.logger, "missing ownership");
      if (candidate === threadId) queue.push(message);
    };
    const stopActivity = subscribeRuntimeActivity(this.runtime, onActivity);

    let turnId = null;
    try {
      const started = await this.runtime.sendMessage(threadId, {
        text,
        model: options.model,
        effort: options.reasoningEffort,
        sandbox: "read-only",
        approvalPolicy: "never",
        reasoningSummary: "none",
      });
      turnId = started.id;
      const state = createStreamState();
      let completedTurn = null;
      while (!completedTurn) {
        const message = await queue.next();
        const params = message.params ?? {};
        if (params.turnId && params.turnId !== turnId) continue;
        if (message.method === "turn/completed") {
          if (params.turn?.id !== turnId) continue;
          for (const item of params.turn.items ?? []) {
            for (const chunk of completeAuxiliaryItem(state, item)) yield chunk;
          }
          completedTurn = params.turn;
          break;
        }
        if (observeRetryNotice(retryNotice, message, turnId, this.logger)) {
          diagnoseRetryNotice(retryNotice, this.logger, "auxiliary sampling is isolated");
        }
        for (const chunk of projectAuxiliaryActivity(message, state)) yield chunk;
      }
      for (const block of state.blocks.values()) {
        if (block.closed) continue;
        block.closed = true;
        yield { type: "block-end", index: block.index, block: { type: block.type, text: block.text } };
      }
      if (completedTurn.status === "failed") {
        yield {
          type: "finish",
          reason: { kind: "error", failure: { message: completedTurn.error?.message ?? `Codex ${options.purpose} failed`, code: "CODEX_AUXILIARY_FAILED" } },
        };
      } else {
        yield { type: "finish", reason: { kind: "stop" } };
      }
    } catch (error) {
      if (options.signal?.aborted) {
        yield await interruptedTurnFinish({
          runtime: this.runtime,
          logger: this.logger,
          threadId,
          turnId,
          cancelledMessage: `Codex ${options.purpose} cancelled`,
        });
        return;
      }
      throw error;
    } finally {
      stopActivity();
      queue.close();
      await this.runtime.releaseSession(threadId);
    }
  }

  async projectActivity(agent, threadId, turnId, message, state) {
    const params = message.params ?? {};
    if (state.retryNotice && isRetryNotice(message)) {
      const item = observeRetryNotice(state.retryNotice, message, turnId, this.logger);
      if (item) this.appendActivity(agent, threadId, turnId, item, "started", state);
      return [];
    }
    if (message.method === "item/reasoning/summaryTextDelta" || message.method === "item/reasoning/textDelta") {
      return textDelta(state, params.itemId, "reasoning", params.delta ?? "");
    }
    if (message.method === "item/agentMessage/delta") {
      if (state.completed.has(params.itemId)) return [];
      if (state.questionDeltas.has(params.itemId)) {
        state.questionDeltas.set(params.itemId, state.questionDeltas.get(params.itemId) + (params.delta ?? ''));
        return [];
      }
      return textDelta(state, params.itemId, "text", params.delta ?? "");
    }
    if (message.method === "item/codeModeShell/outputDelta") {
      const key = commandProcessKey(params.processId);
      if (state.closedCommands.has(key)) return [];
      recordCommandOutput(state, key, "raw", params.delta ?? "");
      return [];
    }
    if (message.method === "item/commandExecution/outputDelta") {
      if (state.completed.has(params.itemId)) return [];
      const key = state.commandKeys.get(params.itemId) ?? commandItemKey(params.itemId);
      recordCommandOutput(state, key, "native", params.delta ?? "");
      return [];
    }
    if (message.method === "item/started") {
      // Hold only known async questionnaires until their final questions are
      // available. Ordinary messages and independent work still stream live.
      const item = params.item;
      if (state.questionTurn && params.turnId === turnId && params.threadId === threadId
        && item?.type === 'agentMessage' && item.delivery === 'async' && item.id
        && Array.isArray(item.questions) && item.questions.length > 0
        && !state.completed.has(item.id) && !state.blocks.has(item.id) && !state.questionDeltas.has(item.id)) {
        state.questionDeltas.set(item.id, '');
      }
      if (params.item?.type === "agentMessage" && params.item.phase) {
        state.textPhases.set(params.item.id, params.item.phase);
      }
      if (params.item?.type === "commandExecution") {
        state.commandKeys.set(params.item.id, commandOutputKey(params.item));
      }
      if (isCodexActivityItem(params.item) && !isMediaItem(params.item)) this.appendActivity(agent, threadId, turnId, params.item, "started", state);
      return [];
    }
    if (message.method === "item/completed") {
      return this.completeItem(agent, threadId, turnId, params.item, state,
        params.threadId === threadId && params.turnId === turnId);
    }
    return [];
  }

  flushMedia(agent,state) {
    clearTimeout(state.mediaTimer);
    if (!state.media?.entries.length) return;
    if (this.agents.get(state.context.sessionId)!==agent || this.threadFor(state.context.sessionId)!==state.context.threadId ||
        this.bindingEpochs.get(state.context.sessionId)!==state.context.epoch) return;
    const batch=state.media;
    state.media=emptyMedia();
    try { this.media.append(agent.session,batch,{...state.context,location:state.location}); }
    catch { this.logger.warn?.('Relay could not commit a media group'); }
  }

  async collectMedia(agent,state,item) {
    if (!state.media || !state.context?.turnId) return;
    const batch=await this.media.collect([item],state.context);
    if (this.mediaTurns.get(state.context.threadId)!==state) return;
    if (this.agents.get(state.context.sessionId)!==agent || this.threadFor(state.context.sessionId)!==state.context.threadId ||
        this.bindingEpochs.get(state.context.sessionId)!==state.context.epoch) return;
    if (batch.entries.length+state.media.entries.length>32) this.flushMedia(agent,state);
    mergeMedia(state.media,batch);
    if (state.media.entries.length>=32) this.flushMedia(agent,state);
    else if (batch.entries.length) {
      // Show completed work while Codex keeps thinking. Batch bursts, not turns.
      clearTimeout(state.mediaTimer);
      state.mediaTimer=setTimeout(()=>{
        if (this.mediaTurns.get(state.context.threadId)===state) this.flushMedia(agent,state);
      },900);
      state.mediaTimer.unref?.();
    }
  }

  // DSH tool results already contain authorized, validated references. Never
  // accept such references directly from a native process or a model message.
  captureToolImages(threadId,sessionId,result) {
    const state=this.mediaTurns.get(threadId), agent=this.agents.get(sessionId);
    if (!agent || !state || state.context.sessionId!==sessionId || result?.isError) return;
    for (const block of result?.content??[]) {
      if (block.type!=='image'||!block.attachment?.attachmentId) continue;
      const image=block.attachment;
      state.media.entries.push({kind:'image',name:image.name||'Image',bytes:image.bytes,index:state.media.images.length});
      state.media.images.push(image);
      if (state.media.images.length>=32) this.flushMedia(agent,state);
    }
  }

  async completeItem(agent, threadId, turnId, item, state, owned = true) {
    if (!item?.id) return [];
    // Some servers only include the questions on the terminal snapshot, after
    // a text-only item/completed. The card has its own item-id deduplication.
    const offered = owned && item.type === 'agentMessage' && item.delivery === 'async'
      && this.questions?.offer(state.questionTurn, item);
    if (state.completed.has(item.id)) return [];
    state.completed.add(item.id);
    if (item.type === "reasoning") {
      return completeTextItem(state, item.id, "reasoning", reasoningText(item));
    }
    if (item.type==='plan' && typeof item.text==='string') state.planText=item.text;
    if (isMediaItem(item)) {
      await this.collectMedia(agent,state,item);
      return [];
    }
    if (item.type === "agentMessage") {
      const streamed = state.blocks.get(item.id)?.text;
      const text = item.text || state.questionDeltas.get(item.id) || streamed || '';
      state.questionDeltas.delete(item.id);
      const transcript = offered && !streamed ? questionTranscript(text, item.questions) : text;
      await this.collectMedia(agent,state,{...item,text:transcript,phase:item.phase??state.textPhases.get(item.id)});
      this.flushMedia(agent,state);
      if (item.phase) state.textPhases.set(item.id, item.phase);
      const chunks=completeTextItem(state, item.id, 'text', transcript);
      if (state.textPhases.get(item.id)!=='commentary') {
        for (const chunk of chunks) if(chunk.type==='block-end') chunk.block.text=mediaMarkdown(chunk.block.text,state.context.cwd);
      }
      return chunks;
    }
    if (item.type === "commandExecution") {
      const key = state.commandKeys.get(item.id) ?? commandOutputKey(item);
      state.closedCommands.add(key);
      this.appendActivity(agent, threadId, turnId, withCommandOutput(state, key, item), "completed", state);
      return [];
    }
    if (isCodexActivityItem(item)) this.appendActivity(agent, threadId, turnId, item, "completed", state);
    if (item.type === 'mcpToolCall' || item.type === 'dynamicToolCall') await this.collectMedia(agent,state,item);
    return [];
  }

  appendActivity(agent, threadId, turnId, item, phase, state) {
    const id = activityItemId(item);
    if (!id) return;
    const previous = state.activityItems.get(id) ?? {};
    const merged = mergeActivityItem(previous, item);
    state.activityItems.set(id, merged);
    if (!state.startedActivities.has(id)) {
      const payload = activityPayload(threadId, turnId, merged, "started");
      const callId = ToolCallId(`relay-codex:${JSON.stringify([threadId, turnId, id])}`);
      const args = JSON.stringify(payload);
      // Native tool envelopes survive the official persistence vocabulary check.
      agent.session.append("assistant/message", {
        ...state.location,
        stream: [],
        message: createMessage({
          role: "assistant",
          source: { kind: "model", provider: CODEX_PROVIDER, model: "codex" },
          content: [{ type: "tool-call", id: callId, name: CODEX_ACTIVITY_TOOL, arguments: args }],
        }),
      }, { surfaceOp: "append" });
      agent.session.append("tool/call", {
        ...state.location, callId, name: CODEX_ACTIVITY_TOOL, arguments: args,
      });
      state.startedActivities.add(id);
    }
    if (phase === "completed" && !state.completedActivities.has(id)) {
      const payload = activityPayload(threadId, turnId, merged, "completed");
      const callId = ToolCallId(`relay-codex:${JSON.stringify([threadId, turnId, id])}`);
      agent.session.append("tool/result", {
        ...state.location,
        message: createToolResultMessage({
          callId,
          content: [{ type: "text", text: payload.activity.output ?? payload.activity.title }],
          isError: payload.activity.status === "error",
        }),
        meta: { codexActivity: payload },
      }, { surfaceOp: "append" });
      state.completedActivities.add(id);
    }
  }
}

async function interruptedTurnFinish({ runtime, logger, threadId, turnId, cancelledMessage }) {
  if (!turnId) {
    return { type: "finish", reason: { kind: "aborted", failure: { message: cancelledMessage, code: "ABORTED" } } };
  }
  try {
    await runtime.interruptTurn(threadId, turnId);
    return { type: "finish", reason: { kind: "aborted", failure: { message: cancelledMessage, code: "ABORTED" } } };
  } catch (error) {
    logger.error?.("Codex interrupted work could not be confirmed terminated", {
      threadId,
      turnId,
      code: error?.code ?? "CODEX_TURN_INTERRUPT_CLEANUP_FAILED",
    });
    return {
      type: "finish",
      reason: {
        kind: "error",
        failure: {
          message: "Codex stopped the response, but could not confirm that its active command was terminated. Check the Workspace for late side effects.",
          code: "CODEX_TURN_INTERRUPT_CLEANUP_FAILED",
        },
      },
    };
  }
}

function importedResumeError(threadId, cause) {
  if (isActiveWriterError(cause)) {
    const error = new LlmError(
      `Codex thread ${threadId} is still owned by another Codex App Server. `
      + "Switching Sessions may not release this process-level writer. Fully quit or restart "
      + "the owning Codex app, CLI, or App Server process, then retry this message in DSH. "
      + "DSH kept the original thread binding and did not create a replacement.",
      CODEX_THREAD_ACTIVE_WRITER,
      { cause },
    );
    error.retryable = true;
    error.threadId = threadId;
    return error;
  }
  return new Error(`Relay could not resume imported Codex thread ${threadId}: ${cause.message}`, { cause });
}

function persistedResumeError(sessionId, threadId, cause, adapter) {
  if (isActiveWriterError(cause)) return importedResumeError(threadId, cause);
  if (/\b(?:not found|does not exist|unknown thread)\b/i.test(cause?.message ?? "")) {
    const status = rebindRequiredStatus({ threadId });
    adapter.rebindStates.set(String(sessionId), status);
    adapter.bumpBindingEpoch(sessionId);
    return rebindRequiredError(status, cause);
  }
  const error = new LlmError(
    `Relay could not resume the Codex binding for DSH Session ${sessionId} and thread ${threadId}. `
    + "The original binding was preserved and no replacement Codex Thread was created. Retry after the Codex connection recovers.",
    "CODEX_THREAD_RESUME_FAILED",
    { cause },
  );
  error.retryable = true;
  error.threadId = threadId;
  error.sessionId = String(sessionId);
  return error;
}

function rebindRequiredError(status, cause) {
  const error = new LlmError(
    `${status.message} ${status.action}`,
    status.code,
    cause ? { cause } : undefined,
  );
  error.retryable = false;
  Object.assign(error, status.details ?? {});
  return error;
}

function inheritedCodexProvenance(messages = []) {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message?.role !== "assistant" || message.source?.kind !== "model") continue;
    const replay = message.source.replayState?.response ?? message.source.replayState;
    if (message.source.provider !== CODEX_PROVIDER || !replay || typeof replay !== "object") continue;
    const threadId = optionalIdentity(replay.threadId);
    if (!threadId) continue;
    return {
      threadId,
      turnId: optionalIdentity(replay.turnId),
      itemId: optionalIdentity(replay.itemId),
    };
  }
  return null;
}

function sameProvenance(left, right) {
  return Boolean(left && right
    && left.threadId === right.threadId
    && (left.turnId ?? null) === (right.turnId ?? null)
    && (left.itemId ?? null) === (right.itemId ?? null));
}

function requestOwnershipError(request, reason, ownership = {}) {
  const threadId = optionalIdentity(request.params?.threadId) ?? ownership.threadId ?? "unknown";
  const turnId = optionalIdentity(request.params?.turnId) ?? ownership.turnId ?? "unknown";
  const itemId = optionalIdentity(request.params?.itemId) ?? ownership.itemId ?? "unknown";
  const error = new Error(
    `Codex approval ${request.id} ${reason}. Original thread ${threadId}, turn ${turnId}, item ${itemId}. `
    + "The approval was rejected without being sent to Codex.",
  );
  error.code = "CODEX_STALE_APPROVAL";
  error.threadId = threadId;
  error.turnId = turnId;
  error.itemId = itemId;
  return error;
}

function requiredIdentity(value, name) {
  const identity = optionalIdentity(value);
  if (!identity) throw new Error(`Codex request ${name} is required`);
  return identity;
}

function optionalIdentity(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function isActiveWriterError(error) {
  return typeof error?.message === "string"
    && /\balready has an active writer\b/i.test(error.message);
}

class ActivityQueue {
  constructor(signal) {
    this.signal = signal;
    this.values = [];
    this.waiters = [];
    this.closed = false;
  }

  push(value) {
    if (this.closed) return;
    const waiter = this.waiters.shift();
    if (waiter) waiter.resolve(value);
    else this.values.push(value);
  }

  next() {
    if (this.values.length) return Promise.resolve(this.values.shift());
    if (this.closed) return Promise.reject(new Error("Codex activity stream closed"));
    if (this.signal?.aborted) return Promise.reject(this.signal.reason ?? new Error("aborted"));
    return new Promise((resolve, reject) => {
      const waiter = { resolve, reject };
      this.waiters.push(waiter);
      if (this.signal) {
        const abort = () => {
          const index = this.waiters.indexOf(waiter);
          if (index >= 0) this.waiters.splice(index, 1);
          reject(this.signal.reason ?? new Error("aborted"));
        };
        this.signal.addEventListener("abort", abort, { once: true });
        waiter.resolve = (value) => {
          this.signal.removeEventListener("abort", abort);
          resolve(value);
        };
      }
    });
  }

  close() {
    this.closed = true;
    for (const waiter of this.waiters.splice(0)) waiter.reject(new Error("Codex activity stream closed"));
  }

  drain() {
    return this.values.splice(0);
  }
}

function createStreamState() {
  return {
    nextIndex: 0,
    blocks: new Map(),
    textPhases: new Map(),
    questionDeltas: new Map(),
    completed: new Set(),
    commandKeys: new Map(),
    commandSources: new Map(),
    closedCommands: new Set(),
    activityItems: new Map(),
    startedActivities: new Set(),
    completedActivities: new Set(),
  };
}

function textDelta(state, id, type, delta) {
  if (!id || !delta) return [];
  let block = state.blocks.get(id);
  const chunks = [];
  if (!block) {
    block = { index: state.nextIndex++, type, text: "", closed: false };
    state.blocks.set(id, block);
    chunks.push({ type: "block-start", index: block.index, blockType: type });
  }
  if (block.closed) return chunks;
  block.text += delta;
  chunks.push({ type: type === "reasoning" ? "reasoning-delta" : "text-delta", index: block.index, text: delta });
  return chunks;
}

function completeTextItem(state, id, type, completeText) {
  const chunks = [];
  let block = state.blocks.get(id);
  if (!block && !completeText) return chunks;
  if (!block) {
    block = { index: state.nextIndex++, type, text: "", closed: false };
    state.blocks.set(id, block);
    chunks.push({ type: "block-start", index: block.index, blockType: type });
  }
  if (completeText && completeText.startsWith(block.text) && completeText.length > block.text.length) {
    const delta = completeText.slice(block.text.length);
    block.text = completeText;
    chunks.push({ type: type === "reasoning" ? "reasoning-delta" : "text-delta", index: block.index, text: delta });
  }
  if (!block.closed) {
    block.closed = true;
    chunks.push({ type: "block-end", index: block.index, block: { type, text: block.text } });
  }
  return chunks;
}

function withCommandOutput(state, key, item) {
  const output = commandOutputSnapshot(state, key, item.aggregatedOutput);
  return output ? { ...item, aggregatedOutput: output } : item;
}

function commandOutputSnapshot(state, id, aggregatedOutput) {
  const completeText = typeof aggregatedOutput === "string" ? aggregatedOutput : "";
  const sources = state.commandSources.get(id);
  if (!sources) return completeText;
  const raw = sources.raw ?? "";
  const native = sources.native ?? "";
  if (raw && native) {
    if (raw === native) return completeText || native;
    if (native.startsWith(raw)) return native;
    if (raw.startsWith(native)) return raw;
    if (completeText && completeText !== native && !native.endsWith(completeText)) return completeText;
    return `${raw}${native}`;
  }
  if (completeText && raw && completeText !== raw) return raw.endsWith(completeText) ? raw : completeText;
  if (completeText && native && completeText !== native) return native.endsWith(completeText) ? native : completeText;
  if (completeText) return completeText;
  if (native) return native;
  return raw;
}

function recordCommandOutput(state, id, source, delta) {
  if (!id || !delta) return;
  let sources = state.commandSources.get(id);
  if (!sources) {
    sources = { raw: "", native: "" };
    state.commandSources.set(id, sources);
  }
  sources[source] += delta;
}

function commandOutputKey(item) {
  return item?.processId != null ? commandProcessKey(item.processId) : commandItemKey(item?.id);
}

function commandProcessKey(processId) {
  return processId == null ? null : `command-process:${processId}`;
}

function commandItemKey(itemId) {
  return itemId == null ? null : `command-item:${itemId}`;
}

function permissionConfiguration(events) {
  let sandbox = "workspace-write";
  let approvalPolicy = "on-request";
  for (const event of events) {
    if (event.type === "sandbox/mode") sandbox = event.data.mode;
    if (event.type === "approval/policy") approvalPolicy = event.data.policy === "never" ? "never" : "on-request";
  }
  return { sandbox, approvalPolicy };
}

function reasoningText(item) {
  return [...(item.summary ?? []), ...(item.content ?? [])].filter(Boolean).join("\n\n");
}

function activityPayload(threadId, turnId, item, phase) {
  const activity = normalizeCodexActivity(item, phase);
  return { version: 1, threadId, turnId, itemId: String(activityItemId(item)), phase, activity };
}

function normalizeCodexActivity(item, phase) {
  const type = String(item.type ?? "toolUse");
  const failed = ["failed", "declined", "cancelled", "canceled"].includes(item.status)
    || (item.exitCode != null && Number(item.exitCode) !== 0)
    || item.result?.isError === true || item.error != null
    || (item.type === "dynamicToolCall" && item.success === false);
  const status = phase === "started" ? "running" : failed ? "error" : "completed";
  return bounded({
    type,
    status,
    title: codexActivityTitle(item),
    summary: codexActivitySummary(item),
    input: codexActivityInput(item),
    output: codexActivityOutput(item),
    exitCode: item.exitCode,
    commandActions: item.commandActions,
  });
}

function codexActivityTitle(item) {
  if (item.type === "networkRetry") return "Codex sampling retry";
  if (item.type === "commandExecution") return "Ran commands";
  if (item.type === "fileChange") return activityCountTitle(item.changes, "Edited a file", "Edited files");
  if (item.type === "imageView") return "Viewed an image";
  if (item.type === "imageGeneration") return "Generated an image";
  if (item.type === "webSearch") return "Searched web";
  if (item.type === "mcpToolCall") return mcpActivityTitle(item);
  if (item.type === "dynamicToolCall") return [item.namespace, item.tool ?? item.name].filter(Boolean).join(" / ") || "Dynamic Tool Call";
  if (item.type === "plan") return "Updated plan";
  return humanize(item.type ?? "Activity");
}

function codexActivitySummary(item) {
  if (item.type === "commandExecution") return firstLine(item.command);
  if (item.type === "fileChange") return summarizeValue(item.path ?? item.filePath ?? firstChangedPath(item.changes) ?? item.changes);
  if (item.type === "imageView" || item.type === "imageGeneration") return summarizeValue(item.path ?? item.savedPath ?? item.prompt);
  if (item.type === "webSearch") return summarizeValue(item.query ?? item.prompt);
  if (item.type === "mcpToolCall") return summarizeValue(item.server ? `${item.server}/${item.tool ?? item.name ?? ""}` : item.tool ?? item.name);
  return summarizeValue(item.summary ?? item.message ?? item.input ?? item.arguments);
}

function codexActivityInput(item) {
  if (item.type === "commandExecution") return item.command ? `$ ${item.command}` : undefined;
  if (item.type === "mcpToolCall") return item.arguments ?? item.input;
  return item.input ?? item.arguments ?? item.prompt ?? item.changes;
}

function codexActivityOutput(item) {
  if (item.type==='mcpToolCall' && Array.isArray(item.result?.content) && item.result.content.some(c=>c?.type==='image')) {
    return item.result.content.map(c=>c?.type==='text' ? c.text : '[media]').join('\n');
  }
  if (item.type === "dynamicToolCall" && Array.isArray(item.contentItems) && item.contentItems.length > 0) {
    return item.contentItems.map(content => {
      if (typeof content.text === "string") return content.text;
      // Media is rendered through the attachment path, never as base64 text.
      return `[${content.type ?? "tool result"}]`;
    }).join("\n");
  }
  return item.aggregatedOutput ?? item.output ?? item.result ?? item.error;
}

function mcpActivityTitle(item) {
  const tool = String(item.tool ?? item.name ?? "");
  const server = String(item.server ?? "");
  const label = tool || server;
  if (!label) return "Used a tool";
  return humanize(label.replace(/[_-]+/g, " "));
}

function activityCountTitle(value, singular, plural) {
  return Array.isArray(value) && value.length > 1 ? plural : singular;
}

function firstChangedPath(changes) {
  if (!Array.isArray(changes)) return undefined;
  const first = changes.find(change => change?.path || change?.filePath);
  return first?.path ?? first?.filePath;
}

function bounded(value) {
  return Object.fromEntries(Object.entries(value).flatMap(([key, entry]) => {
    if (entry === undefined || entry === null || entry === "") return [];
    const text = typeof entry === "string" ? entry : JSON.stringify(entry, null, 2);
    return [[key, text.length > 20_000 ? `${text.slice(0, 20_000)}\n...` : text]];
  }));
}

function isMediaItem(item) {
  return item?.type==='imageView' || item?.type==='imageGeneration';
}

function isCodexActivityItem(item) {
  return item?.id && !["userMessage", "agentMessage", "reasoning"].includes(item.type);
}

function activityItemId(item) {
  return item?.id == null ? null : String(item.id);
}

function mergeActivityItem(previous, item) {
  return {
    ...previous,
    ...item,
    input: item.input ?? previous.input,
    arguments: item.arguments ?? previous.arguments,
    command: item.command ?? previous.command,
    tool: item.tool ?? previous.tool,
    name: item.name ?? previous.name,
    server: item.server ?? previous.server,
    aggregatedOutput: item.aggregatedOutput ?? previous.aggregatedOutput,
    output: item.output ?? previous.output,
    result: item.result ?? previous.result,
    error: item.error ?? previous.error,
  };
}

function summarizeValue(value) {
  if (value === undefined || value === null) return "";
  return firstLine(typeof value === "string" ? value : JSON.stringify(value));
}

function firstLine(value) {
  return String(value ?? "").split("\n")[0].slice(0, 240);
}

function humanize(value) {
  return String(value).replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, letter => letter.toUpperCase());
}

function reasoningEffortName(value) {
  return String(value) === "xhigh" ? "Extra high" : humanize(value);
}

async function latestUserInput(messages, attachments, signal, session) {
  // DSH can admit multiple next-step messages followed by one queued message.
  // Only merge messages proven to belong to this live step, never prior history.
  if (session && messages.length>1) {
    const log=sessionEvents(session);
    const start=log.findLastIndex(e=>['step/start','turn/end','assistant/message'].includes(e.type));
    if (start>=0 && log[start].type==='step/start') {
      const ids=new Set(log.slice(start+1).filter(e=>e.type==='user/message').map(e=>e.data?.message?.id??e.data?.id).filter(Boolean));
      const fresh=messages.filter(m=>m.role==='user' && m.source?.kind==='user' && ids.has(m.id) && !isSteerReceipt(session,m));
      if (fresh.length>1 && fresh.length===new Set(fresh.map(m=>m.id)).size) {
        return latestUserInput([{role:'user',source:{kind:'user'},content:fresh.flatMap(m=>m.content??[])}],attachments,signal);
      }
    }
  }
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message?.role !== "user") continue;
    if (isSteerReceipt(session, message)) continue;
    if (message.source?.kind !== "user" && !isRelayActivation(message.source)) continue;
    const text = (message.content ?? [])
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("\n")
      .trim();
    const localImages = [];
    for (const block of message.content ?? []) {
      const image = await localImage(block, attachments, signal);
      if (image) localImages.push(image);
    }
    if (text || localImages.length > 0) return { text, localImages };
  }
  return null;
}

async function localImage(block, attachments, signal) {
  if (block?.type !== "image" && block?.type !== "file") return null;
  if (block.type === "file" && !isImageFile(block)) return null;
  const path = block.path
    ?? block.fsPath
    ?? block.filePath
    ?? block.localPath
    ?? block.source?.path
    ?? block.source?.fsPath
    ?? block.attachment?.path
    ?? block.attachment?.fsPath
    ?? block.attachment?.filePath
    ?? block.attachment?.localPath;
  if (!path && (block.type === "image" || block.attachment)) {
    return materializeCodexAttachment(block, attachments, signal);
  }
  if (!path) return null;
  return {
    path,
    fsPath: block.fsPath ?? block.attachment?.fsPath ?? path,
    label: block.label ?? block.name ?? block.filename ?? block.attachment?.name ?? basename(path),
  };
}

function isImageFile(block) {
  const mediaType = block.mediaType ?? block.mimeType ?? block.attachment?.mediaType ?? block.attachment?.mimeType;
  if (typeof mediaType === "string" && mediaType.startsWith("image/")) return true;
  const name = block.name ?? block.filename ?? block.path ?? block.fsPath ?? block.attachment?.name ?? "";
  return /\.(png|jpe?g|gif|webp)$/i.test(name);
}

function auxiliaryInput(messages) {
  return messages.map((message) => {
    const text = (message?.content ?? [])
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("\n")
      .trim();
    return text ? `${message.role ?? "user"}: ${text}` : "";
  }).filter(Boolean).join("\n\n");
}

function auxiliaryInstructions(purpose) {
  return [
    `This is an isolated DSH ${purpose} request, not a user conversation turn.`,
    "Return only the requested text transformation.",
    "Do not call tools, inspect files, modify state, ask questions, or continue any other task.",
  ].join(" ");
}

function projectAuxiliaryActivity(message, state) {
  const params = message.params ?? {};
  if (message.method === "item/reasoning/summaryTextDelta" || message.method === "item/reasoning/textDelta") {
    return textDelta(state, params.itemId, "reasoning", params.delta ?? "");
  }
  if (message.method === "item/agentMessage/delta") {
    return textDelta(state, params.itemId, "text", params.delta ?? "");
  }
  if (message.method === "item/completed") return completeAuxiliaryItem(state, params.item);
  return [];
}

function completeAuxiliaryItem(state, item) {
  if (!item?.id || state.completed.has(item.id)) return [];
  state.completed.add(item.id);
  if (item.type === "reasoning") return completeTextItem(state, item.id, "reasoning", reasoningText(item));
  if (item.type === "agentMessage") return completeTextItem(state, item.id, "text", item.text ?? "");
  return [];
}

function isRelayActivation(source) {
  return source?.kind === "plugin" && source.plugin === "relay";
}

function compact(value) {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined && item !== null));
}

function sameSubagentBinding(left, right) {
  return left.sessionId === right.sessionId
    && left.rootThreadId === right.rootThreadId
    && left.parentThreadId === right.parentThreadId
    && left.epoch === right.epoch;
}

function runtimeModels(runtime) {
  return typeof runtime.listModels === "function" ? runtime.listModels() : [...runtime.models];
}

function hasRuntimeSession(runtime, sessionId) {
  return typeof runtime.hasSession === "function"
    ? runtime.hasSession(sessionId)
    : runtime.sessions.has(sessionId);
}

function patchRuntimeSession(runtime, sessionId, patch) {
  if (typeof runtime.patchSession === "function") return runtime.patchSession(sessionId, patch);
  const session = runtime.sessions.get(sessionId);
  if (session) Object.assign(session, patch);
  return Boolean(session);
}

function subscribeRuntimeActivity(runtime, listener) {
  if (typeof runtime.subscribeActivity === "function") return runtime.subscribeActivity(listener);
  runtime.on("activity", listener);
  return () => runtime.off("activity", listener);
}

function effectivePreset(session) {
  const events = sessionEvents(session);
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (event.type === "agent-preset/selected") return event.data.agentPreset;
  }
  return session.header.agentPreset;
}
