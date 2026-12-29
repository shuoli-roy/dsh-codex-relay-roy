import { lstat } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { CodexAppServerClient, RELAY_CODEX_APP_SERVER_ARGS } from './app-server-client.mjs';
import { isVerifiedWslNetworkRuntime, readWslApiCatalog, resolveWslLaunch } from './wsl-runtime.mjs';
import { apiKeyPolicy } from './codex-api-profile.mjs';
import { apiCatalogError } from './codex-api-catalog.mjs';

export async function refreshApiCatalog(client, account, models, fence) {
  const launch = client.launch;
  const check = () => {
    fence();
    if (!client.isWsl || client.launch !== launch || !launch?.apiKeyProof
      || !isVerifiedWslNetworkRuntime(launch.verifiedNetworkRuntime)
      || JSON.stringify(client.appServerArgs) !== JSON.stringify(RELAY_CODEX_APP_SERVER_ARGS)) throw apiCatalogError();
  };
  check();
  if (account?.account?.type !== 'apiKey' || account.requiresOpenaiAuth !== true) throw apiCatalogError();
  const [config, requirements] = await Promise.all([
    client.request('config/read', { includeLayers: false }), client.request('configRequirements/read', {}),
  ]).catch(() => { throw apiCatalogError(); });
  check();
  if (!apiKeyPolicy(requirements, config?.config)) throw apiCatalogError();
  return readWslApiCatalog(launch, models, check);
}
import { toWslHostPath } from './wsl-path.mjs';

// rust-v0.177.1 app-server/src/request_processors/catalog_processor.rs uses
// OnlineIfUncached; neither the stable nor experimental model/list schema
// exposes refreshStrategy. models_refresh_worker.rs performs Online on startup.
// Let Codex do that work. Never read auth files or parse/delete its disk cache.
export function sameCatalogAccount(a, b) {
  return !!a?.account && !!b?.account && ['account', 'userId', 'workspaceRouting'].every(key =>
    JSON.stringify(a[key] ?? null) === JSON.stringify(b[key] ?? null));
}

// The DSH 0.2.2 model directory rejects a whole provider on empty, duplicate
// or invalid effort declarations. Accept only IDs actually offered by Codex.
export function catalogEffortIds(model) {
  if (!Array.isArray(model?.supportedReasoningEfforts)) return [];
  return [...new Set(model.supportedReasoningEfforts
    .map(item => typeof item === 'string' ? item : item?.reasoningEffort ?? item?.id)
    .filter(id => typeof id === 'string' && id.trim()))];
}

async function cacheStamp(path) {
  try {
    const stat = await lstat(path, { bigint: true });
    return stat.isFile() && stat.size > 0n ? stat.mtimeNs : undefined;
  } catch (error) { return error?.code === 'ENOENT' ? 0n : undefined; }
}

// Start with a fresh launcher/cleanup token; never clone the active process's
// cleanup callback. Pin all selection fields and refuse a changed binary.
function readerFor(launch, fence) {
  return new CodexAppServerClient({
    command: 'wsl', requestTimeoutMs: 8_000,
    wsl: { wslDistribution: launch.distribution, wslCodexExecutable: launch.executable,
      wslCodexHome: launch.codexHome, wslDefaultCwd: launch.defaultCwd,
      wslProxyMode: launch.wslProxyMode, wslProxyUrl: launch.wslProxyUrl },
    resolveWsl: async config => {
      const selected = await resolveWslLaunch(config, { env: launch.env });
      fence();
      if (['distribution', 'executable', 'version', 'homeDirectory', 'codexHome', 'defaultCwd', 'wslProxyMode', 'wslProxyUrl']
        .some(key => selected[key] !== launch[key])) throw stale();
      return selected;
    },
  });
}

function stale() {
  return Object.assign(new Error('Codex catalog identity changed.'), { code: 'CODEX_CLI_MODELS_STALE', statusCode: 409 });
}

/** Explicit, authenticated chat catalog only. A helper may warm the native
 * cache, but only the selected CLI's typed visible picker rows are consumed.
 * The cache timestamp signals a possible change, never network entitlement. */
export async function refreshNativeCatalog(client, account, readPages, fence,
  { stamp = cacheStamp, createReader = readerFor, wait = delay } = {}) {
  const launch = client.launch;
  if (!client.isWsl || !isVerifiedWslNetworkRuntime(launch?.verifiedNetworkRuntime)
    || account.account?.type !== 'chatgpt' || !(account.userId || account.account.email)
    || JSON.stringify(client.appServerArgs) !== JSON.stringify(RELAY_CODEX_APP_SERVER_ARGS)) return null;
  let reader, changed = false;
  try {
    const path = toWslHostPath(`${launch.codexHome}/models_cache.json`, launch.distribution);
    const baseline = await stamp(path);
    fence();
    if (baseline === undefined) return null;
    reader = createReader(launch, fence);
    if (reader === client) throw stale();
    await reader.start();
    fence();
    const verify = async () => {
      const observed = await reader.request('account/read', { refreshToken: false });
      fence();
      if (!sameCatalogAccount(account, observed)) throw stale();
    };
    await verify();
    // Disk writes can finish after the first cache-backed picker response.
    // Bound the wait and require a stable second observation before paging.
    for (let attempt = 0; attempt < 32; attempt++) {
      const current = await stamp(path);
      fence();
      if (current === undefined) return null;
      if (current > baseline) {
        await wait(75);
        changed = current === await stamp(path);
        fence();
        if (changed) break;
      }
      await wait(200);
      fence();
    }
    if (!changed) return null;
    const models = await readPages(reader);
    await verify();
    return models;
  } catch (error) {
    fence();
    if (error?.code === 'CODEX_CLI_MODELS_STALE' || changed) throw error;
    // Unsupported CLI, cache transport, or temporary startup failure: the
    // resident picker is still usable but must not imply a forced update.
    return null;
  } finally {
    if (reader && reader !== client) await reader.close();
  }
}
