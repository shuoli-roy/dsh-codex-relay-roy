import { CodexCliSettings } from "./codex-cli-settings.mjs";
import { keyOwner } from './codex-relay-auth-route.js';
import {
  admissionAvailable, authenticatedCodexHandler, isInteractiveOwner, routeAdmission,
} from "./codex-request-authority.mjs";

export const CODEX_CLI_SETTINGS_PATH = "/api/relay/codex/cli-settings";
export const CODEX_CLI_RPC_CHANNEL = "/relay-codex-cli";
const RPC_METHODS = Object.freeze(["read", "refreshModels", "write"]);
const WRITE_FIELDS = Object.freeze(["model", "effort", "serviceTier", "contextWindow", "autoCompactTokenLimit", "autoCompactScope"]);
// Never pass through native error text, even when it impersonates a known code.
const SAFE_ERRORS = Object.freeze({
  CODEX_CLI_FORBIDDEN: "An authenticated local DSH operator session is required.",
  CODEX_CLI_INPUT_INVALID: "Invalid Codex CLI settings request.",
  CODEX_CLI_UNAVAILABLE: "Linux Codex CLI settings are unavailable.",
  CODEX_CLI_WSL_REQUIRED: "Connect native WSL Codex before continuing.",
  CODEX_CLI_WRITE_BUSY: "Wait for the current Codex operation.",
  CODEX_CLI_WRITE_FAILED: "Linux Codex rejected this configuration change.",
  CODEX_CLI_OVERRIDDEN: "A higher-priority Codex configuration overrides this default.",
  CODEX_CLI_RUNTIME_CHANGED: "The Codex runtime changed; reload its settings.",
  CODEX_CLI_MODELS_ACCOUNT_REQUIRED: "A signed-in Codex account is required.",
  CODEX_CLI_MODELS_STALE: "The Codex account or runtime changed; retry model retrieval.",
  CODEX_CLI_MODELS_UNAVAILABLE: "The Codex model catalog is unavailable.",
  CODEX_CLI_MODELS_MALFORMED: "Codex returned an invalid model catalog.",
  CODEX_CLI_MODELS_CURSOR_REPEATED: "Codex repeated a model catalog cursor.",
  CODEX_CLI_MODELS_PAGE_LIMIT: "The Codex model catalog exceeded its page limit.",
  CODEX_CLI_API_PROFILE: 'Check the private API profile and login policy.',
  CODEX_CLI_API_NETWORK: 'API catalog network or timeout error.',
  CODEX_CLI_API_PROXY: 'Unsupported API catalog proxy.',
  CODEX_CLI_API_HTTP: 'API catalog request failed.',
  CODEX_CLI_API_DENIED: 'API catalog access denied.',
  CODEX_CLI_API_LIMIT: 'API catalog rate limited.',
  CODEX_CLI_API_INVALID: 'Invalid API model catalog.',
});

export function registerCodexCliSettingsRoute(ctx, { runtime }) {
  const settings = new CodexCliSettings({ runtime });
  const release = [];
  const cleanup = () => {
    const errors = [];
    // A faulty unregister must not leave the remaining routes active.
    for (const unregister of release.splice(0).reverse()) {
      try { unregister(); } catch (error) { errors.push(error); }
    }
    if (errors.length) throw new AggregateError(errors, "Codex CLI route cleanup failed");
  };
  try {
    if (admissionAvailable(ctx.connection)) {
      for (const method of RPC_METHODS) release.push(ctx.webServer.register({
        kind: "exact", path: `${CODEX_CLI_RPC_CHANNEL}/${method}`,
        handler: createCodexCliRpcHandler(settings, ctx.connection, method),
      }));
    }
    release.push(ctx.webServer.register({
      kind: "exact", path: CODEX_CLI_SETTINGS_PATH,
      handler: authenticatedCodexHandler(ctx, createCodexCliSettingsHandler(settings)),
    }));
  } catch (error) {
    try { cleanup(); } catch { /* preserve the registration failure */ }
    throw error;
  }
  return cleanup;
}

/** Official Connection unary envelope; only its admitted operator is authority. */
export function createCodexCliRpcHandler(settings, connection, method, { maxBodyBytes = 4096 } = {}) {
  if (!RPC_METHODS.includes(method) || typeof settings?.[method] !== "function"
    || !admissionAvailable(connection)) {
    throw new TypeError("An official Connection, CLI settings service and exact method are required");
  }
  const limit = Number.isSafeInteger(maxBodyBytes) && maxBodyBytes > 0 ? maxBodyBytes : 4096;
  return async (request, response, admittedPeer) => {
    const admission = routeAdmission(connection, request, admittedPeer);
    if (!isLoopback(request.socket?.remoteAddress) || !sameOrigin(request)
      || request.headers?.["sec-fetch-site"] === "cross-site" || !isInteractiveOwner(admission?.peer)) {
      send(response, admission?.rejection === 401 ? 401 : 403,
        { code: "CODEX_CLI_FORBIDDEN", message: SAFE_ERRORS.CODEX_CLI_FORBIDDEN });
      return;
    }
    if (request.method !== "POST") {
      send(response, 405, { code: "CODEX_CLI_METHOD_INVALID", message: "Use POST." }, { allow: "POST" });
      return;
    }
    let rpcId;
    try {
      const envelope = await readJsonBody(request, limit);
      if (typeof envelope.rpcId === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(envelope.rpcId)) rpcId = envelope.rpcId;
      if (Object.keys(envelope).length !== 4 || envelope.type !== "client-request"
        || rpcId === undefined || envelope.method !== method || !Object.hasOwn(envelope, "payload")) throw inputError();
      const input = envelope.payload;
      if (!input || typeof input !== "object" || Array.isArray(input)) throw inputError();
      const keys = Object.keys(input);
      if (method === "write") {
        if (!keys.length || keys.some(key => !WRITE_FIELDS.includes(key))) throw inputError();
      } else if (keys.length) throw inputError();
      if (method === 'refreshModels' && settings.runtime?.isApiKeyProfile?.()
        && !keyOwner(connection, admission.peer, request)) {
        throw Object.assign(new Error(), { code: 'CODEX_CLI_FORBIDDEN' });
      }
      const value = await settings[method](...(method === "write" ? [input] : []));
      send(response, 200, { type: "server-response", rpcId, result: { ok: true, value } });
    } catch (error) {
      const code = Object.hasOwn(SAFE_ERRORS, error?.code) ? error.code : "CODEX_CLI_UNAVAILABLE";
      const failure = { code, message: SAFE_ERRORS[code], details: {} };
      if (rpcId !== undefined) send(response, 200, { type: "server-response", rpcId, result: { ok: false, error: failure } });
      else send(response, code === "CODEX_CLI_INPUT_INVALID" ? error.statusCode ?? 400 : 503,
        { code, message: SAFE_ERRORS[code] });
    }
  };
}

export function createCodexCliSettingsHandler(settings, { maxBodyBytes = 4096 } = {}) {
  if (!settings?.read || !settings?.write) throw new TypeError("Codex CLI settings service is required");
  return async (request, response) => {
    if (!isLoopback(request.socket?.remoteAddress) || !sameOrigin(request)) {
      send(response, 403, { code: "CODEX_CLI_FORBIDDEN", message: "Local same-origin access is required." });
      return;
    }
    try {
      if (request.method === "GET") {
        send(response, 200, await settings.read());
        return;
      }
      if (request.method === "POST") {
        const changes = await readJsonBody(request, maxBodyBytes);
        if (changes.action === "refreshModels" && Object.keys(changes).length === 1) {
          if (settings.runtime?.isApiKeyProfile?.()) {
            send(response, 403, { code: 'CODEX_CLI_FORBIDDEN', message: SAFE_ERRORS.CODEX_CLI_FORBIDDEN });
            return;
          }
          send(response, 200, await settings.refreshModels());
        } else {
          send(response, 200, await settings.write(changes));
        }
        return;
      }
      send(response, 405, { code: "CODEX_CLI_METHOD_INVALID", message: "Use GET or POST." }, { allow: "GET, POST" });
    } catch (error) {
      const status = Number.isInteger(error?.statusCode) && error.statusCode >= 400 && error.statusCode < 600
        ? error.statusCode : 500;
      const code = Object.hasOwn(SAFE_ERRORS, error?.code) ? error.code : "CODEX_CLI_UNAVAILABLE";
      send(response, status, { code, message: SAFE_ERRORS[code] });
    }
  };
}

async function readJsonBody(request, limit) {
  if (String(request.headers?.["content-type"] ?? "").split(";", 1)[0].trim() !== "application/json") {
    throw inputError("Content-Type must be application/json.");
  }
  limit = Number.isSafeInteger(limit) && limit > 0 ? limit : 4096;
  const declared = Number(request.headers?.["content-length"]);
  if (Number.isFinite(declared) && (!Number.isSafeInteger(declared) || declared < 0 || declared > limit)) {
    const error = inputError();
    error.statusCode = 413;
    throw error;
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
  let value;
  try { value = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw inputError("A JSON object is required."); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw inputError("A JSON object is required.");
  return value;
}

function inputError(message) {
  const error = new Error(message);
  error.code = "CODEX_CLI_INPUT_INVALID";
  error.statusCode = 400;
  return error;
}
function isLoopback(value) { return value === "127.0.0.1" || value === "::1" || value === "::ffff:127.0.0.1"; }
function sameOrigin(request) {
  const host = request.headers?.host;
  const origin = request.headers?.origin;
  if (typeof host !== "string" || !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(host)
    || request.headers?.["sec-fetch-site"] === "cross-site") return false;
  if (origin === undefined) return true; // RPC still requires signed-session admission.
  if (typeof origin !== "string") return false;
  try {
    const url = new URL(origin);
    return url.protocol === (request.socket?.encrypted ? "https:" : "http:")
      && url.host === host && url.origin === origin && !url.username && !url.password;
  } catch { return false; }
}
function send(response, status, body, extra = {}) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    ...extra,
  });
  response.end(`${JSON.stringify(body)}\n`);
}
