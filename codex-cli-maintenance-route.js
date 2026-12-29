import { CodexCliMaintenance, maintenanceError, validUpgradeInput } from './codex-cli-maintenance.mjs';
import { admissionAvailable, isInteractiveOwner, routeAdmission } from './codex-request-authority.mjs';

export const CODEX_MAINTENANCE_CHANNEL = '/relay-codex-maintenance';
export const CODEX_MAINTENANCE_PATH = '/api/relay/codex/cli-maintenance';
const METHODS = ['read', 'check', 'upgrade', 'status'];
export const MAINTENANCE_SAFE_ERRORS = Object.freeze({
  CODEX_MAINTENANCE_FORBIDDEN: 'An authenticated local browser owner is required; upgrades are user-only.',
  CODEX_MAINTENANCE_INPUT: 'Invalid CLI maintenance request.',
  CODEX_MAINTENANCE_UNAVAILABLE: 'A verified selected Linux Codex executable is required.',
  CODEX_MAINTENANCE_BUSY: 'Wait for all relay turns, interactions, login flows and runtime switches to finish.',
  CODEX_MAINTENANCE_STALE: 'The runtime, executable or confirmation changed; check updates again.',
  CODEX_MAINTENANCE_CANCELLED: 'The operation was cancelled; check the actual CLI version before retrying.',
  CODEX_MAINTENANCE_REGISTRY: 'The official npm registry could not be checked.',
  CODEX_MAINTENANCE_MANIFEST: 'The official release metadata or platform checksum is unavailable. Check access to releases.openai.com.',
  CODEX_MAINTENANCE_DOWNLOAD: 'WSL could not download the official archive. Check the selected Linux network and proxy settings.',
  CODEX_MAINTENANCE_INTEGRITY: 'The download did not match its expected length or SHA-256. Do not use this archive.',
  CODEX_MAINTENANCE_PACKAGE: 'The official archive did not pass package layout checks. Check installer compatibility.',
  CODEX_MAINTENANCE_CONFLICT: 'Another installer is active or the target release already exists. Inspect the install before retrying.',
  CODEX_MAINTENANCE_STORAGE: 'Check free space, ownership and write access in the selected Linux installation.',
  CODEX_MAINTENANCE_TIMEOUT: 'The maintenance operation timed out. Check connectivity and the actual installed version before retrying.',
  CODEX_MAINTENANCE_INTERNAL: 'The maintenance host failed unexpectedly. Check the actual version before retrying.',
  CODEX_MAINTENANCE_PROBE: 'The actual Linux CLI could not be probed.',
  CODEX_MAINTENANCE_INSTALL: 'The selected installer did not confirm the upgrade. Check network access and the actual CLI version before retrying.',
  CODEX_MAINTENANCE_VERIFY: 'The selected executable did not verify the target version; inspect its installation manually.',
  CODEX_MAINTENANCE_CLEANUP: 'The installer could not be confirmed stopped. Relay operations remain blocked; stop the owned installer manually and restart Harness before retrying.',
});
function safeError(error) {
  const code = typeof error?.code === 'string' && Object.hasOwn(MAINTENANCE_SAFE_ERRORS, error.code)
    ? error.code : 'CODEX_MAINTENANCE_INTERNAL';
  return { code, message: MAINTENANCE_SAFE_ERRORS[code], details: {} };
}
export function validateMaintenanceInput(method, input) {
  if (!METHODS.includes(method) || !input || typeof input !== 'object' || Array.isArray(input)) throw maintenanceError('CODEX_MAINTENANCE_INPUT', 400);
  if (method === 'upgrade') {
    if (!validUpgradeInput(input)) throw maintenanceError('CODEX_MAINTENANCE_INPUT', 400);
  } else if (method === 'status') {
    if (Object.keys(input).length !== 1 || !Object.hasOwn(input, 'jobId') || typeof input.jobId !== 'string'
      || !/^[A-Za-z0-9_-]{1,128}$/.test(input.jobId)) throw maintenanceError('CODEX_MAINTENANCE_INPUT', 400);
  } else if (Object.keys(input).length) throw maintenanceError('CODEX_MAINTENANCE_INPUT', 400);
}

// One service, both callers. The Tool has no mutation/confirmation vocabulary
// and receives no browser intent, even if it supplies undeclared parameters.
export function createCodexMaintenanceTool(service) {
  return {
    name: 'relay_codex_cli',
    description: 'Read the selected Linux Codex CLI version/path or check the latest stable official npm release. Installation requires separate user confirmation in Connection settings.',
    parameters: { type: 'object', properties: { action: { type: 'string', enum: ['read', 'check'] } }, required: ['action'], additionalProperties: false },
    output: { schema: { type: 'object' }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] },
    timeoutMs: 60_000,
    async execute(args, exec) {
      if (!args || Object.keys(args).length !== 1 || !['read', 'check'].includes(args.action)) throw maintenanceError('CODEX_MAINTENANCE_INPUT', 400);
      return service[args.action]({}, { signal: exec?.signal });
    },
  };
}
export function registerCodexMaintenanceRoutes(ctx, { runtime, service = new CodexCliMaintenance({ runtime }) }) {
  const releases = [];
  const cleanup = () => {
    service.dispose();
    const errors = [];
    for (const release of releases.splice(0).reverse()) { try { release(); } catch (error) { errors.push(error); } }
    if (errors.length) throw new AggregateError(errors, 'CLI maintenance cleanup failed');
  };
  try {
    if (admissionAvailable(ctx.connection)) {
      for (const method of METHODS) releases.push(ctx.webServer.register({ kind: 'exact', path: `${CODEX_MAINTENANCE_CHANNEL}/${method}`,
        handler: createCodexMaintenanceHandler(service, ctx.connection, method, { rpc: true }) }));
      releases.push(ctx.webServer.register({ kind: 'exact', path: CODEX_MAINTENANCE_PATH,
        handler: createCodexMaintenanceHandler(service, ctx.connection) }));
    }
    if (typeof ctx.tools?.register === 'function') releases.push(ctx.tools.register(createCodexMaintenanceTool(service)));
  } catch (error) { try { cleanup(); } catch {} throw error; }
  return cleanup;
}
export function createCodexMaintenanceHandler(service, connection, fixedMethod, { rpc = false, maxBodyBytes = 4096 } = {}) {
  if (!admissionAvailable(connection)) throw new TypeError('Official browser Connection required');
  return async (request, response, admittedPeer) => {
    const admission = routeAdmission(connection, request, admittedPeer);
    if (!localRequest(request) || !isInteractiveOwner(admission?.peer)) {
      send(response, admission?.rejection === 401 ? 401 : 403, safeError({ code: 'CODEX_MAINTENANCE_FORBIDDEN' })); return;
    }
    if (request.method !== 'POST' && !(request.method === 'GET' && !rpc)) {
      send(response, 405, safeError({ code: 'CODEX_MAINTENANCE_INPUT' }), { allow: rpc ? 'POST' : 'GET, POST' }); return;
    }
    const abort = new AbortController();
    const stop = () => abort.abort();
    request.once?.('aborted', stop); response.once?.('close', stop);
    let rpcId;
    try {
      let method = fixedMethod ?? 'read', input = {};
      if (request.method === 'POST') {
        const body = await readBody(request, Math.min(maxBodyBytes, 4096));
        if (rpc) {
          if (typeof body.rpcId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(body.rpcId)) rpcId = body.rpcId;
          if (Object.keys(body).length !== 4 || body.type !== 'client-request' || !rpcId || body.method !== method || !Object.hasOwn(body, 'payload')) throw maintenanceError('CODEX_MAINTENANCE_INPUT', 400);
          input = body.payload;
        } else {
          if (Object.keys(body).some(key => !['action', 'intent', 'confirmed', 'background', 'jobId'].includes(key))) throw maintenanceError('CODEX_MAINTENANCE_INPUT', 400);
          const { action, ...payload } = body; method = action; input = payload;
        }
      }
      validateMaintenanceInput(method, input);
      const value = await service[method](input, { signal: abort.signal, browser: true });
      if (abort.signal.aborted) throw maintenanceError('CODEX_MAINTENANCE_CANCELLED');
      send(response, 200, rpc ? { type: 'server-response', rpcId, result: { ok: true, value } } : value);
    } catch (error) {
      const failure = safeError(error);
      if (rpc && rpcId) send(response, 200, { type: 'server-response', rpcId, result: { ok: false, error: failure } });
      else send(response, error?.statusCode >= 400 && error?.statusCode < 600 ? error.statusCode : 503, failure);
    } finally { request.off?.('aborted', stop); response.off?.('close', stop); }
  };
}
async function readBody(request, limit) {
  if (String(request.headers?.['content-type'] ?? '').split(';')[0].trim() !== 'application/json') throw maintenanceError('CODEX_MAINTENANCE_INPUT', 400);
  const declared = Number(request.headers?.['content-length']);
  if (Number.isFinite(declared) && (!Number.isSafeInteger(declared) || declared < 0 || declared > limit)) throw maintenanceError('CODEX_MAINTENANCE_INPUT', 413);
  const chunks = []; let size = 0;
  for await (const chunk of request) { size += Buffer.byteLength(chunk); if (size > limit) throw maintenanceError('CODEX_MAINTENANCE_INPUT', 413); chunks.push(Buffer.from(chunk)); }
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw maintenanceError('CODEX_MAINTENANCE_INPUT', 400); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw maintenanceError('CODEX_MAINTENANCE_INPUT', 400);
  return body;
}
function localRequest(request) {
  if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(request.socket?.remoteAddress) || request.headers?.['sec-fetch-site'] === 'cross-site') return false;
  const { host, origin } = request.headers ?? {};
  if (typeof host !== 'string' || !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(host)) return false;
  if (origin === undefined) return true; // Desktop strips Origin; signed browser admission is still mandatory.
  try { const url = new URL(origin); return url.origin === origin && url.host === host && !url.username && !url.password
    && url.protocol === (request.socket?.encrypted ? 'https:' : 'http:'); } catch { return false; }
}
function send(response, status, body, extra = {}) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...extra });
  response.end(JSON.stringify(body) + '\n');
}
