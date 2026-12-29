// DSH 0.4 admission model: the WebServer verifies the credential, then passes
// the admitted Peer to the route handler as its third argument. Browser and
// Desktop logins own dedicated owner Peers; `connection.browserPeer` is only
// the trusted in-process operator and is NOT returned for cookie-authenticated
// requests. Relay therefore authorizes the admitted Peer's principal and
// interactive capability, never identity with browserPeer.
//
// A Peer explicitly supplied by WebServer is authoritative: never try to
// replace a non-interactive, non-owner or revoked Peer with a different one.
export function isOwnerPeer(peer) {
  return peer?.principal?.kind === 'owner' && peer?.signal?.aborted !== true;
}

/** Whether the Peer may interact (answer prompts) as the local owner. API-only
 * Peers default to `interactions: 'none'` and fail this interactive check. */
export function isInteractiveOwner(peer) {
  return isOwnerPeer(peer) && peer?.interactions === 'answer';
}

/** The connection can admit requests at all (0.4 and older hosts). */
export function admissionAvailable(connection) {
  return typeof connection?.admit === 'function';
}

/** Only direct callers without WebServer's third argument need first admission. */
export function routeAdmission(connection, request, admittedPeer) {
  if (admittedPeer !== undefined) return { peer: admittedPeer };
  try { return connection.admit(request); }
  catch { return { rejection: 403 }; }
}

/**
 * Re-admit one request and return its interactive owner Peer, when still valid.
 * Used after asynchronous work to confirm the credential was not revoked.
 */
export function readmittedOwner(connection, request, original) {
  try {
    if (original !== undefined && !isInteractiveOwner(original)) return undefined;
    const decision = connection?.admit?.(request);
    if (!isInteractiveOwner(decision?.peer) || (original?.id !== undefined && decision.peer.id !== original.id)) return undefined;
    return decision.peer;
  } catch {
    return undefined;
  }
}

/** Resolve the interactive owner Peer from WebServer admission, else re-admit. */
export function admittedOwnerPeer(connection, request, admittedPeer) {
  const peer = routeAdmission(connection, request, admittedPeer)?.peer;
  return isInteractiveOwner(peer) ? peer : undefined;
}

// DSH routes are behind the same authenticated owner session as official RPC.
// Desktop's owned proxy may strip Origin; missing Origin is not authority.
// WebServer admission verifies trusted Host, browser fence and credential.
export function authenticatedCodexHandler(ctx, handler) {
  return async (request, response, admittedPeer) => {
    const connection = ctx?.connection;
    const address = request.socket?.remoteAddress;
    if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(address)
      || !admissionAvailable(connection) || !strictOrigin(request)) {
      return deny(response, 403);
    }
    const peer = admittedOwnerPeer(connection, request, admittedPeer);
    if (!peer) return deny(response, 403);
    return handler(request, response, peer);
  };
}

function strictOrigin(request) {
  if (request.headers?.["sec-fetch-site"] === "cross-site") return false;
  const origin = request.headers?.origin;
  if (origin === undefined) return true; // only AFTER the authenticated peer is admitted
  const host = request.headers?.host;
  if (typeof origin !== "string" || typeof host !== "string") return false;
  try {
    const url = new URL(origin);
    return url.protocol === (request.socket?.encrypted ? "https:" : "http:")
      && url.origin === origin && url.host === host && !url.username && !url.password;
  } catch { return false; }
}

function deny(response, status) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8", "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  response.end(JSON.stringify({ code: "CODEX_RELAY_FORBIDDEN", message: "An authenticated local DSH operator session is required." }) + "\n");
}
