import { CodexRelayAuth } from "./codex-relay-auth.mjs";
import {
  admissionAvailable, authenticatedCodexHandler, isInteractiveOwner, readmittedOwner, routeAdmission,
} from "./codex-request-authority.mjs";

export const CODEX_RELAY_ACCOUNT_PATH = "/api/relay/codex/account";
export const CODEX_RELAY_LOGIN_PATH = `${CODEX_RELAY_ACCOUNT_PATH}/login`;
export const CODEX_RELAY_CANCEL_PATH = `${CODEX_RELAY_LOGIN_PATH}/cancel`;
export const CODEX_RELAY_REFRESH_PATH = `${CODEX_RELAY_ACCOUNT_PATH}/refresh`;
export const CODEX_RELAY_LOGOUT_PATH = `${CODEX_RELAY_ACCOUNT_PATH}/logout`;
export const CODEX_RELAY_QUOTA_PATH = `${CODEX_RELAY_ACCOUNT_PATH}/quota`;
// Official Connection unary RPC channel. Desktop supplies its signed framework
// session cookie while intentionally dropping Origin; ordinary HTTP stays strict.
export const CODEX_RELAY_ACCOUNT_RPC_CHANNEL = "/relay-codex-account";
const KEY_METHODS = ['apiKey', 'disconnectApiKey', 'revealApiKey', 'switchStatus'];
const RPC_METHODS = Object.freeze(["status", "start", "cancel", "refresh", "logout", "quota", ...KEY_METHODS]);

export function keyOwner(connection, peer, request) {
  // DSH 0.4: interactive browser/Desktop logins own separate owner Peers. API
  // Peers default to interactions 'none' and are excluded here; never compare
  // with connection.browserPeer, which is only the in-process operator.
  return isInteractiveOwner(peer)
    && (!request.headers?.['sec-fetch-site'] || ['same-origin', 'none'].includes(request.headers['sec-fetch-site']))
    && connection.allowsRemoteAuthorities === false && !request.aborted
    && !Object.keys(request.headers).some(name => /^(?:forwarded$|x-forwarded-|x-real-ip$|authorization$|proxy-authorization$|via$)/i.test(name));
}

const SAFE_ERRORS = Object.freeze({
  CODEX_AUTH_FORBIDDEN: "Local same-origin access is required.",
  CODEX_AUTH_INPUT_INVALID: "Invalid account request.",
  CODEX_AUTH_UNAVAILABLE: "Linux Codex authentication is unavailable.",
  CODEX_AUTH_WSL_REQUIRED: "Connect native WSL Codex before continuing.",
  CODEX_AUTH_BUSY: "Codex is busy; retry after the active operation finishes.",
  CODEX_AUTH_ALREADY_SIGNED_IN: "ChatGPT is already signed in.",
  CODEX_AUTH_API_KEY_ACTIVE: "An API-key account is active; switch accounts explicitly in Codex CLI.",
  CODEX_AUTH_METHOD_DENIED: "ChatGPT login is restricted by Codex configuration.",
  CODEX_AUTH_LOGIN_FAILED: "Linux Codex could not start sign-in.",
  CODEX_AUTH_FLOW_NOT_FOUND: "This sign-in is no longer pending.",
  CODEX_AUTH_RUNTIME_CHANGED: "The Linux Codex runtime changed; retry sign-in.",
  CODEX_AUTH_REFRESH_DENIED: "Only a signed-in ChatGPT account can be refreshed.",
  CODEX_AUTH_LOGOUT_FAILED: "Linux Codex could not sign out.",
});

/** Register all exact Host account routes after the native AppServer is connected. */
export function registerCodexRelayAuthRoutes(ctx, { runtime, onAccountChange }) {
  const auth = new CodexRelayAuth({ runtime, onAccountChange });
  const release = [];
  try {
    // Exact RPC routes reuse Connection's real admission/Operator principal,
    // rather than trusting any header, arbitrary loopback peer, or cookie text.
    if (admissionAvailable(ctx.connection)) {
      for (const method of RPC_METHODS) release.push(ctx.webServer.register({
        kind: "exact", path: `${CODEX_RELAY_ACCOUNT_RPC_CHANNEL}/${method}`,
        handler: createCodexRelayAccountRpcHandler(auth, ctx.connection, method),
      }));
    }
    for (const path of [
      CODEX_RELAY_ACCOUNT_PATH, CODEX_RELAY_LOGIN_PATH, CODEX_RELAY_CANCEL_PATH,
      CODEX_RELAY_REFRESH_PATH, CODEX_RELAY_LOGOUT_PATH, CODEX_RELAY_QUOTA_PATH,
    ]) {
      release.push(ctx.webServer.register({ kind: "exact", path, handler: authenticatedCodexHandler(ctx, createCodexRelayAuthHandler(auth, path)) }));
    }
  } catch (error) {
    for (const unregister of release.reverse()) unregister();
    void auth.dispose();
    throw error;
  }
  return async () => {
    for (const unregister of release.reverse()) unregister();
    await auth.dispose();
  };
}

export function createCodexRelayAuthHandler(auth, path, { maxBodyBytes = 2048 } = {}) {
  const validPath = [
    CODEX_RELAY_ACCOUNT_PATH, CODEX_RELAY_LOGIN_PATH, CODEX_RELAY_CANCEL_PATH,
    CODEX_RELAY_REFRESH_PATH, CODEX_RELAY_LOGOUT_PATH, CODEX_RELAY_QUOTA_PATH,
  ].includes(path);
  if (!auth?.read || !auth?.start || !auth?.cancel || !validPath
    || (path === CODEX_RELAY_REFRESH_PATH && typeof auth.refresh !== "function")
    || (path === CODEX_RELAY_QUOTA_PATH && typeof auth.quota !== "function")
    || (path === CODEX_RELAY_LOGOUT_PATH && typeof auth.logout !== "function")) {
    throw new TypeError("A Codex auth service and exact route path are required");
  }
  const get = path === CODEX_RELAY_ACCOUNT_PATH;
  const bodyLimit = Number.isSafeInteger(maxBodyBytes) && maxBodyBytes > 0 ? maxBodyBytes : 2048;
  return async (request, response) => {
    // All state changes require both a loopback peer and an exact Origin match.
    // GET intentionally permits an absent Origin for browser navigation/probing.
    if (!loopback(request.socket?.remoteAddress) || !sameOrigin(request, !get)) {
      send(response, 403, { code: "CODEX_AUTH_FORBIDDEN", message: "Local same-origin access is required." });
      return;
    }
    if (request.method !== (get ? "GET" : "POST")) {
      send(response, 405, { code: "CODEX_AUTH_METHOD_INVALID", message: `Use ${get ? "GET" : "POST"}.` },
        { allow: get ? "GET" : "POST" });
      return;
    }
    try {
      let result;
      if (get) result = await auth.read();
      else {
        const body = await readBody(request, bodyLimit);
        if (path === CODEX_RELAY_LOGIN_PATH) {
          if (!exactBody(body, "method")) throw routeError("CODEX_AUTH_INPUT_INVALID", "Unexpected sign-in input.", 400);
          result = await auth.start(body);
        } else if (path === CODEX_RELAY_CANCEL_PATH) {
          if (!exactBody(body, "flowId")) throw routeError("CODEX_AUTH_INPUT_INVALID", "Unexpected sign-in input.", 400);
          result = await auth.cancel(body);
        } else if (path === CODEX_RELAY_REFRESH_PATH) {
          if (!exactBody(body, "refreshToken") || body.refreshToken !== true) {
            throw routeError("CODEX_AUTH_INPUT_INVALID", "An explicit refreshToken confirmation is required.", 400);
          }
          result = await auth.refresh(body);
        } else if (path === CODEX_RELAY_QUOTA_PATH) {
          if (!exactBody(body, "accountFence")) throw routeError("CODEX_AUTH_INPUT_INVALID", "Invalid quota input.", 400);
          result = await auth.quota(body);
        } else {
          // A global native logout is destructive. Require a second explicit
          // confirmation in addition to the strict local POST/Origin boundary.
          if (!exactBody(body, "confirm") || body.confirm !== true) {
            throw routeError("CODEX_AUTH_INPUT_INVALID", "An explicit logout confirmation is required.", 400);
          }
          result = await auth.logout(body);
        }
      }
      send(response, 200, result);
    } catch (error) {
      const code = Object.hasOwn(SAFE_ERRORS, error?.code) ? error.code : "CODEX_AUTH_UNAVAILABLE";
      const status = Number.isInteger(error?.statusCode) && error.statusCode >= 400 && error.statusCode < 600
        ? error.statusCode : 503;
      // Never serialize native RPC text, even if it impersonates our error code.
      send(response, status, { code, message: SAFE_ERRORS[code] });
    }
  };
}

/** Strict DTO methods on the official Connection unary envelope and principal. */
export function createCodexRelayAccountRpcHandler(auth, connection, method, { maxBodyBytes = 2048 } = {}) {
  if (!RPC_METHODS.includes(method) || !admissionAvailable(connection)) {
    throw new TypeError("An official authenticated Connection and exact account method are required");
  }
  const limit = Number.isSafeInteger(maxBodyBytes) && maxBodyBytes > 0 ? maxBodyBytes : 2048;
  return async (request, response, admittedPeer) => {
    // A supplied Origin must match fully, not just hostname; framework admission
    // additionally rejects cross-site fetch markers and verifies its signed cookie.
    const admission = routeAdmission(connection, request, admittedPeer);
    if (!loopback(request.socket?.remoteAddress) || !sameOrigin(request, false)
      || request.headers?.["sec-fetch-site"] === "cross-site"
      || !isInteractiveOwner(admission?.peer)
      || (KEY_METHODS.includes(method) && !keyOwner(connection, admission.peer, request))) {
      send(response, admission?.rejection === 401 ? 401 : 403, { code: "CODEX_AUTH_FORBIDDEN", message: SAFE_ERRORS.CODEX_AUTH_FORBIDDEN });
      return;
    }
    if (request.method !== "POST") {
      send(response, 405, { code: "CODEX_AUTH_METHOD_INVALID", message: "Use POST." }, { allow: "POST" });
      return;
    }
    let rpcId;
    try {
      const envelope = await readBody(request, limit);
      if (Object.keys(envelope).length !== 4 || envelope.type !== "client-request"
        || typeof envelope.rpcId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(envelope.rpcId)
        || envelope.method !== method || !Object.hasOwn(envelope, "payload")) {
        throw routeError("CODEX_AUTH_INPUT_INVALID", "Invalid RPC envelope.", 400);
      }
      rpcId = envelope.rpcId;
      const input = envelope.payload;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw routeError("CODEX_AUTH_INPUT_INVALID", "Invalid RPC input.", 400);
      }
      let value;
      if (method === 'status' && Object.keys(input).length === 0) {
        value = await auth.read();
        if (!keyOwner(connection, admission.peer, request)) value = { ...value, canLoginApiKey: false, canDisconnectApiKey: false, canRevealApiKey: false };
      } else if (method === 'switchStatus' && Object.keys(input).length === 0) {
        const fresh = readmittedOwner(connection, request, admission.peer);
        if (!fresh || !keyOwner(connection, fresh, request)) {
          throw routeError('CODEX_AUTH_FORBIDDEN', 'Local owner required.', 403);
        }
        value = { canSwitch: auth.canSwitch() === true };
      } else if (method !== 'switchStatus' && KEY_METHODS.includes(method) && Object.keys(input).length === 2 && Object.hasOwn(input, 'accountFence')
        && (method === 'apiKey' ? Object.hasOwn(input, 'apiKey') : input.confirm === true)) {
        const checkOwner = () => {
          const fresh = readmittedOwner(connection, request, admission.peer);
          if (!fresh || !keyOwner(connection, fresh, request)
            || response.destroyed || request.socket?.destroyed) {
            throw routeError('CODEX_AUTH_FORBIDDEN', 'Local owner required.', 403);
          }
        };
        checkOwner();
        if (method === 'revealApiKey') {
          if (typeof input.accountFence !== 'string' || !input.accountFence || input.accountFence.length > 128) {
            throw routeError('CODEX_AUTH_INPUT_INVALID', 'Invalid account fence.', 400);
          }
          const apiKey = await auth.revealApiKey(input, checkOwner);
          checkOwner();
          if (typeof apiKey !== 'string' || !/^sk-[A-Za-z0-9_-]{20,500}$/.test(apiKey)) throw new Error();
          value = { apiKey };
        } else {
          // Never serialize native success objects for mutations.
          await auth[method](input);
          value = null;
        }
      }
      else if (method === "start" && exactBody(input, "method")) value = await auth.start(input);
      else if (method === "cancel" && exactBody(input, "flowId")) value = await auth.cancel(input);
      else if (method === "refresh" && exactBody(input, "refreshToken") && input.refreshToken === true) value = await auth.refresh(input);
      else if (method === "quota" && exactBody(input, "accountFence")) value = await auth.quota(input);
      else if (method === "logout" && exactBody(input, "confirm") && input.confirm === true) value = await auth.logout(input);
      else throw routeError("CODEX_AUTH_INPUT_INVALID", "Invalid RPC input.", 400);
      send(response, 200, { type: "server-response", rpcId, result: { ok: true, value } });
    } catch (error) {
      const code = Object.hasOwn(SAFE_ERRORS, error?.code) ? error.code : "CODEX_AUTH_UNAVAILABLE";
      if (rpcId !== undefined) send(response, 200, { type: "server-response", rpcId,
        result: { ok: false, error: { code, message: SAFE_ERRORS[code], details: {} } } });
      else send(response, code === "CODEX_AUTH_INPUT_INVALID" ? error.statusCode ?? 400 : 503,
        { code, message: SAFE_ERRORS[code] });
    }
  };
}

async function readBody(request, limit) {
  if (String(request.headers?.["content-type"] ?? "").split(";", 1)[0].trim().toLowerCase() !== "application/json") {
    throw routeError("CODEX_AUTH_INPUT_INVALID", "Content-Type must be application/json.", 400);
  }
  const declared = Number(request.headers?.["content-length"]);
  if (Number.isFinite(declared) && (!Number.isSafeInteger(declared) || declared < 0 || declared > limit)) {
    throw routeError("CODEX_AUTH_INPUT_INVALID", "Request body is too large.", 413);
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += Buffer.byteLength(chunk);
    if (bytes > limit) throw routeError("CODEX_AUTH_INPUT_INVALID", "Request body is too large.", 413);
    chunks.push(Buffer.from(chunk));
  }
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw routeError("CODEX_AUTH_INPUT_INVALID", "A JSON object is required.", 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw routeError("CODEX_AUTH_INPUT_INVALID", "A JSON object is required.", 400);
  }
  return body;
}

function exactBody(body, key) {
  return Object.keys(body).length === 1 && Object.hasOwn(body, key);
}
function loopback(address) {
  return address === "127.0.0.1" || address === "::1" || address === "::ffff:127.0.0.1";
}
function sameOrigin(request, requireOrigin) {
  const host = request.headers?.host;
  const origin = request.headers?.origin;
  if (typeof host !== "string" || !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(host)) return false;
  if (origin === undefined) return !requireOrigin;
  if (typeof origin !== "string") return false;
  try {
    const url = new URL(origin);
    return url.protocol === (request.socket?.encrypted ? "https:" : "http:")
      && url.host === host && url.origin === origin && !url.username && !url.password;
  } catch { return false; }
}
function routeError(code, message, statusCode) {
  return Object.assign(new Error(message), { code, statusCode });
}
function send(response, status, body, extra = {}) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8", "cache-control": "no-store",
    "x-content-type-options": "nosniff", ...extra,
  });
  response.end(`${JSON.stringify(body)}\n`);
}
