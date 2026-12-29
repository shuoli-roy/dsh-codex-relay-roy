const PROVIDER = "relay-codex";
const identity = value => typeof value === "string" && value.trim() ? value : null;

/** Capture one real native conversation call; never normalize an attached idle Agent. */
export function captureNativeRequestContext(adapter, agent, options) {
  if (!options || !agent?.session || options.purpose || options.signal?.aborted || options.provider !== PROVIDER
    || !identity(options.model) || adapter.runtime.isNativeRuntime?.() !== true
    || adapter.agents.get(String(options.sessionId)) !== agent || !adapter.servesAgent(agent)) return null;
  const session = agent.session;
  if (typeof session?.requestHeader !== "function" || typeof session?.requestContext !== "function"
    || typeof session?.append !== "function") return null;
  const header = session.requestHeader();
  const status = adapter.runtime.status?.();
  if (header?.config?.provider !== PROVIDER || header.config.model !== options.model
    || status?.state !== "connected" || !Number.isSafeInteger(status.changedAt)) return null;
  return { agent, session, header, sessionId: String(options.sessionId), model: options.model,
    epoch: adapter.bindingEpochs.get(String(options.sessionId)) ?? 0, connectionAt: status.changedAt,
    signal: options.signal };
}

/**
 * Append only the public request/context metadata for the captured native route.
 * Exact adapter metadata is the authority: a real advertised context MUST survive.
 * No header, surface, usage, limits, configuration or native Thread is changed.
 */
export function reconcileNativeRequestContext(adapter, fence, prepared) {
  // Current SDK derives final PreparedLlmCall.context solely from model.context.
  // Also reject any root context/unknown root capability, including promises/null,
  // rather than assuming future preparation contracts still use that derivation.
  const modelInfo = prepared?.model;
  if (!fence || !prepared || !modelInfo
    || Object.keys(prepared).some(key => !["model", "context", "systemPromptUpdate"].includes(key))
    || Object.keys(modelInfo).some(key => !["provider", "id", "name", "description", "inputModalities", "context",
      "defaultMaxTokens", "reasoning", "systemPromptUpdate", "toolUpdate"].includes(key))
    || modelInfo.provider !== PROVIDER || modelInfo.id !== fence.model
    || prepared.context !== undefined || modelInfo.context !== undefined
    || prepared.systemPromptUpdate !== undefined && prepared.systemPromptUpdate !== "in-history"
    || modelInfo.systemPromptUpdate !== undefined && modelInfo.systemPromptUpdate !== "in-history") return false;
  const { agent, session, header, sessionId, model } = fence;
  const status = adapter.runtime.status?.();
  if (fence.signal?.aborted || adapter.runtime.isNativeRuntime?.() !== true
    || adapter.agents.get(sessionId) !== agent || agent.session !== session || !adapter.servesAgent(agent)
    || (adapter.bindingEpochs.get(sessionId) ?? 0) !== fence.epoch
    || status?.state !== "connected" || status.changedAt !== fence.connectionAt
    || session.requestHeader() !== header || header.config.provider !== PROVIDER || header.config.model !== model
    || adapter.configuration(sessionId).model !== model) return false;
  // Never interrupt the SDK's adjacent shadow-price + surface-replacement pair.
  if (typeof session.eventAt === "function" && Number.isSafeInteger(session.seq) && session.seq > 0) {
    const tail = session.eventAt(session.seq - 1);
    if (!tail || ["compaction/summary", "compaction/prune"].includes(tail.type)) return false;
  }
  const current = session.requestContext();
  if (!current || typeof current !== "object") return false;
  const sameRoute = current.provider === PROVIDER && current.model === model;
  if (sameRoute && current.contextWindow === undefined) return false;
  // Preserve only a validated same-route marker. Never borrow a foreign model's capability.
  const systemPromptUpdate = prepared.systemPromptUpdate ?? modelInfo.systemPromptUpdate
    ?? (sameRoute && current.systemPromptUpdate === "in-history" ? "in-history" : undefined);
  session.append("request/context", { provider: PROVIDER, model,
    ...(systemPromptUpdate === undefined ? {} : { systemPromptUpdate }) });
  return true;
}

/** Use this call's registration-bound prepared metadata, never a second capability lookup. */
export function prepareNativeRequestContext(adapter, agent, options, prepared) {
  if (!prepared) return null;
  const fence = captureNativeRequestContext(adapter, agent, options);
  return fence ? () => reconcileNativeRequestContext(adapter, fence, prepared) : null;
}
