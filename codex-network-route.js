import { parseNetworkProbeInput, networkError } from "./codex-network.mjs";
import { admissionAvailable, isInteractiveOwner, routeAdmission } from "./codex-request-authority.mjs";

export const CODEX_NETWORK_RPC_CHANNEL = "/relay-codex-network";
const METHODS = Object.freeze(["probe", "detect"]);
const SAFE_ERRORS = Object.freeze({
  CODEX_NETWORK_FORBIDDEN: "An authenticated local DSH operator session is required.",
  CODEX_NETWORK_INPUT_INVALID: "Invalid WSL network diagnostic request.",
  CODEX_NETWORK_WSL_REQUIRED: "A verified selected Linux runtime is required.",
  CODEX_NETWORK_SELECTION_PENDING: "Wait for the selected Linux runtime to finish switching.",
  CODEX_NETWORK_RUNTIME_CHANGED: "The Linux runtime or account changed; retry the diagnostic.",
  CODEX_NETWORK_BUSY: "Wait for the current network diagnostic.",
  CODEX_NETWORK_CANCELLED: "The network diagnostic was cancelled.",
  CODEX_NETWORK_UNAVAILABLE: "The WSL network diagnostic is unavailable.",
});

// Same strict Connection admission/operator and official unary wire boundary as
// cli-rpc-route/account RPC; not a header/cookie-text authentication substitute.
export function registerCodexNetworkRoutes(ctx, { runtime }) {
  if (typeof runtime?.probeNetwork !== "function" || typeof runtime?.detectNetwork !== "function") {
    throw new TypeError("The activated Codex execution capability must expose network DTO methods");
  }
  const releases = [];
  const cleanup = () => {
    const errors = [];
    for (const release of releases.splice(0).reverse()) {
      try { release(); } catch (error) { errors.push(error); }
    }
    if (errors.length) throw new AggregateError(errors, "Codex network route cleanup failed");
  };
  try {
    if (admissionAvailable(ctx.connection)) {
      for (const method of METHODS) releases.push(ctx.webServer.register({
        kind: "exact", path: `${CODEX_NETWORK_RPC_CHANNEL}/${method}`,
        handler: createCodexNetworkRpcHandler(runtime, ctx.connection, method),
      }));
    }
  } catch (error) {
    try { cleanup(); } catch { /* preserve registration failure */ }
    throw error;
  }
  return cleanup;
}

export function createCodexNetworkRpcHandler(runtime, connection, method, { maxBodyBytes = 4096 } = {}) {
  const operation = method === "probe" ? "probeNetwork" : "detectNetwork";
  if (!METHODS.includes(method) || typeof runtime?.[operation] !== "function"
    || !admissionAvailable(connection)) {
    throw new TypeError("An official Connection, network capability and exact method are required");
  }
  const limit = Number.isSafeInteger(maxBodyBytes) && maxBodyBytes > 0 ? Math.min(maxBodyBytes, 4096) : 4096;
  return async (request, response, admittedPeer) => {
    const admission = routeAdmission(connection, request, admittedPeer);
    if (!loopback(request.socket?.remoteAddress) || !sameOrigin(request)
      || request.headers?.["sec-fetch-site"] === "cross-site" || !isInteractiveOwner(admission?.peer)) {
      send(response, admission?.rejection === 401 ? 401 : 403,
        { code: "CODEX_NETWORK_FORBIDDEN", message: SAFE_ERRORS.CODEX_NETWORK_FORBIDDEN });
      return;
    }
    if (request.method !== "POST") {
      send(response, 405, { code: "CODEX_NETWORK_METHOD_INVALID", message: "Use POST." }, { allow: "POST" });
      return;
    }
    let rpcId;
    const cancel = new AbortController();
    const abort = () => cancel.abort();
    request.once?.("aborted", abort);
    response.once?.("close", abort);
    try {
      const envelope = await readBody(request, limit);
      if (typeof envelope.rpcId === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(envelope.rpcId)) rpcId = envelope.rpcId;
      if (Object.keys(envelope).length !== 4 || envelope.type !== "client-request" || rpcId === undefined
        || envelope.method !== method || !Object.hasOwn(envelope, "payload")) throw networkError("CODEX_NETWORK_INPUT_INVALID", 400);
      const input = envelope.payload;
      if (method === "probe") parseNetworkProbeInput(input);
      else if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).length) {
        throw networkError("CODEX_NETWORK_INPUT_INVALID", 400);
      }
      const value = await runtime[operation](input, { signal: cancel.signal });
      if (cancel.signal.aborted) throw networkError("CODEX_NETWORK_CANCELLED", 409);
      send(response, 200, { type: "server-response", rpcId, result: { ok: true, value } });
    } catch (error) {
      const code = Object.hasOwn(SAFE_ERRORS, error?.code) ? error.code : "CODEX_NETWORK_UNAVAILABLE";
      const failure = { code, message: SAFE_ERRORS[code], details: {} };
      if (rpcId !== undefined) send(response, 200, { type: "server-response", rpcId, result: { ok: false, error: failure } });
      else send(response, code === "CODEX_NETWORK_INPUT_INVALID" ? error.statusCode ?? 400 : 503,
        { code, message: SAFE_ERRORS[code] });
    } finally {
      request.off?.("aborted", abort);
      response.off?.("close", abort);
    }
  };
}

async function readBody(request, limit) {
  if (String(request.headers?.["content-type"] ?? "").split(";", 1)[0].trim().toLowerCase() !== "application/json") {
    throw networkError("CODEX_NETWORK_INPUT_INVALID", 400);
  }
  const declared = Number(request.headers?.["content-length"]);
  if (Number.isFinite(declared) && (!Number.isSafeInteger(declared) || declared < 0 || declared > limit)) {
    throw networkError("CODEX_NETWORK_INPUT_INVALID", 413);
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += Buffer.byteLength(chunk);
    if (bytes > limit) throw networkError("CODEX_NETWORK_INPUT_INVALID", 413);
    chunks.push(Buffer.from(chunk));
  }
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw networkError("CODEX_NETWORK_INPUT_INVALID", 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw networkError("CODEX_NETWORK_INPUT_INVALID", 400);
  return body;
}
function loopback(address) { return address === "127.0.0.1" || address === "::1" || address === "::ffff:127.0.0.1"; }
function sameOrigin(request) {
  const host = request.headers?.host, origin = request.headers?.origin;
  if (typeof host !== "string" || !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(host)) return false;
  if (origin === undefined) return true; // Still requires real signed Operator admission.
  if (typeof origin !== "string") return false;
  try {
    const url = new URL(origin);
    return url.protocol === (request.socket?.encrypted ? "https:" : "http:")
      && url.host === host && url.origin === origin && !url.username && !url.password;
  } catch { return false; }
}
function send(response, status, body, extra = {}) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store",
    "x-content-type-options": "nosniff", ...extra });
  response.end(`${JSON.stringify(body)}\n`);
}
