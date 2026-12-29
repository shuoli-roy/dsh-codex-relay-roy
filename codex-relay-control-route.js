import { CodexRelayControl } from "./codex-relay-control.mjs";
import { authenticatedCodexHandler } from "./codex-request-authority.mjs";

export const CODEX_RELAY_TELEMETRY_PATH = "/api/relay/codex/telemetry";

export function registerCodexRelayControlRoute(ctx, { runtime, adapter, controls: providedControls }) {
  const controls = providedControls ?? new CodexRelayControl({
    runtime, adapter, getAgent: sessionId => ctx.agents.get(sessionId),
  });
  return ctx.webServer.register({
    kind: "exact",
    path: CODEX_RELAY_TELEMETRY_PATH,
    handler: authenticatedCodexHandler(ctx, createCodexRelayControlHandler(controls)),
  });
}

export function createCodexRelayControlHandler(controls, { maxBodyBytes = 2048 } = {}) {
  if (!controls?.snapshot || !controls?.setFast) throw new TypeError("Codex relay controls are required");
  return async (request, response) => {
    if (!isLoopback(request.socket?.remoteAddress) || !sameOrigin(request)) {
      write(response, 403, { code: "CODEX_RELAY_FORBIDDEN", message: "Local same-origin access is required." });
      return;
    }
    try {
      if (request.method === "GET") {
        const url = new URL(request.url ?? CODEX_RELAY_TELEMETRY_PATH, "http://relay.invalid");
        const sessionId = requiredString(url.searchParams.get("sessionId"), "sessionId");
        const modelId = optionalString(url.searchParams.get("modelId"), "modelId");
        const view = url.searchParams.get('view');
        write(response, 200, view === 'context' ? controls.contextSnapshot(sessionId)
          : view === 'performance' ? controls.performanceSnapshot(sessionId) : await controls.snapshot(sessionId, modelId));
        return;
      }
      if (request.method === "POST") {
        const body = await readBody(request, maxBodyBytes);
        const sessionId = requiredString(body.sessionId, "sessionId");
        const modelId = optionalString(body.modelId, "modelId");
        if (typeof body.enabled !== "boolean") throw inputError("enabled must be a boolean.");
        write(response, 200, await controls.setFast(sessionId, modelId, body.enabled));
        return;
      }
      response.setHeader?.("allow", "GET, POST");
      write(response, 405, { code: "CODEX_RELAY_METHOD_INVALID", message: "Use GET or POST." });
    } catch (error) {
      const status = Number.isInteger(error?.statusCode) && error.statusCode >= 400 && error.statusCode < 600
        ? error.statusCode : 500;
      write(response, status, {
        code: typeof error?.code === "string" && /^CODEX_RELAY_[A-Z_]+$/.test(error.code)
          ? error.code : "CODEX_RELAY_UNAVAILABLE",
        message: status < 500 ? error.message : "Linux Codex controls are unavailable; check the runtime status.",
      });
    }
  };
}

async function readBody(request, limit) {
  if (String(request.headers?.["content-type"] ?? "").split(";", 1)[0].trim() !== "application/json") {
    throw inputError("Content-Type must be application/json.");
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += Buffer.byteLength(chunk);
    if (size > limit) {
      const error = inputError("Request body exceeds the size limit.");
      error.statusCode = 413;
      throw error;
    }
    chunks.push(Buffer.from(chunk));
  }
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw inputError("A JSON object is required."); }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw inputError("A JSON object is required.");
  return body;
}

function requiredString(value, name) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 160) {
    throw inputError(`${name} must be a non-empty string of at most 160 characters.`);
  }
  return value.trim();
}

function optionalString(value, name) {
  if (value == null || value === "") return undefined;
  return requiredString(value, name);
}

function inputError(message) {
  const error = new Error(message);
  error.code = "CODEX_RELAY_INPUT_INVALID";
  error.statusCode = 400;
  return error;
}

function isLoopback(value) {
  return value === "127.0.0.1" || value === "::1" || value === "::ffff:127.0.0.1";
}

function sameOrigin(request) {
  const origin = request.headers?.origin;
  if (origin === undefined) return true;
  try {
    const url = new URL(origin);
    return (url.protocol === "http:" || url.protocol === "https:")
      && url.host === request.headers.host;
  } catch { return false; }
}

function write(response, status, value) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  response.end(`${JSON.stringify(value)}\n`);
}
