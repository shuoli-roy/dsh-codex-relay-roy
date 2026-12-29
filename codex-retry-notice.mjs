// Native retries are observations, never DSH llm/retry or a new sampling request.
export function isRetryNotice(message) {
  if (!["error", "warning"].includes(message?.method)) return false;
  const params = message.params ?? {};
  const detail = params[message.method];
  const willRetry = params.willRetry ?? detail?.willRetry;
  if (willRetry === true) return true;
  if (willRetry === false) return false;
  const text = typeof detail === "string" ? detail : detail?.message ?? params.message;
  return typeof text === "string" && /\bretrying\b/i.test(text)
    && !/\b(?:not|never|no longer|without)\s+retrying\b/i.test(text);
}

export function createRetryNoticeState(sessionId, threadId) {
  return { sessionId, threadId, item: null, diagnosed: new Set() };
}

export function diagnoseRetryNotice(state, logger, reason) {
  if (state.diagnosed.has(reason)) return;
  state.diagnosed.add(reason);
  // Do not log upstream prose, URLs, credentials, accounts or identifiers.
  logger.warn?.(`Codex retry notice not projected: ${reason}.`);
}

export function observeRetryNotice(state, message, turnId, logger) {
  if (!isRetryNotice(message)) return null;
  const params = message.params ?? {};
  const thread = params.threadId ?? params.thread?.id;
  const turn = params.turnId ?? params.turn?.id;
  if (typeof thread !== "string" || !thread || typeof turn !== "string" || !turn) {
    diagnoseRetryNotice(state, logger, "missing ownership");
    return null;
  }
  if ((params.threadId != null && params.thread?.id != null && params.threadId !== params.thread.id)
    || (params.turnId != null && params.turn?.id != null && params.turnId !== params.turn.id)) {
    diagnoseRetryNotice(state, logger, "conflicting ownership");
    return null;
  }
  if (thread !== state.threadId || turn !== turnId) return null;
  // Coalesce all native attempts in one turn: bounded persistence and no raw
  // error-message fingerprints. A new native turn gets a fresh sequence.
  if (state.item) return null;
  state.item = {
    id: `networkRetry:${JSON.stringify([state.sessionId, state.threadId, turnId, 1])}`,
    type: "networkRetry",
    status: "inProgress",
    summary: "Codex is retrying sampling internally. Waiting for the current turn.",
  };
  return state.item;
}

export function settleRetryNotice(state, outcome) {
  if (!state.item) return null;
  const outputs = {
    completed: "Codex sampling retry notice closed: turn completed.",
    failed: "Codex sampling retry notice closed: turn failed.",
    aborted: "Codex sampling retry notice closed: turn cancelled.",
    ended: "Codex sampling retry notice closed: stream ended; recovery unconfirmed.",
  };
  return { ...state.item, status: outcome === "completed" ? "completed" : "failed",
    output: outputs[outcome] ?? outputs.ended };
}
