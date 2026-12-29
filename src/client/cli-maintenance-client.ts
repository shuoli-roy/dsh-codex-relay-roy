import type { CodexAccountRpc } from './CodexRelayLogin.tsx'
export const CLI_MAINTENANCE_CHANNEL = '/relay-codex-maintenance'
// Shared allowlist for transport decoding and localized, non-sensitive feedback.
export const maintenanceMessages: Readonly<Record<string, string>> = Object.freeze({
  CODEX_MAINTENANCE_BUSY: 'cliVersionBusyError', CODEX_MAINTENANCE_STALE: 'cliVersionStaleError',
  CODEX_MAINTENANCE_CLEANUP: 'cliVersionCleanupError', CODEX_MAINTENANCE_INSTALL: 'cliVersionInstallError',
  CODEX_MAINTENANCE_VERIFY: 'cliVersionVerifyError', CODEX_MAINTENANCE_REGISTRY: 'cliVersionRegistryFailed',
  CODEX_MAINTENANCE_MANIFEST: 'cliVersionManifestError', CODEX_MAINTENANCE_DOWNLOAD: 'cliVersionDownloadError',
  CODEX_MAINTENANCE_INTEGRITY: 'cliVersionIntegrityError', CODEX_MAINTENANCE_PACKAGE: 'cliVersionPackageError',
  CODEX_MAINTENANCE_CONFLICT: 'cliVersionConflictError', CODEX_MAINTENANCE_STORAGE: 'cliVersionStorageError',
  CODEX_MAINTENANCE_TIMEOUT: 'cliVersionTimeoutError', CODEX_MAINTENANCE_INTERNAL: 'cliVersionInternalError',
  CODEX_MAINTENANCE_RESPONSE: 'cliVersionResponseError', CODEX_MAINTENANCE_TRANSPORT: 'cliVersionTransportError',
  CODEX_MAINTENANCE_ROUTE: 'cliVersionRouteError', CODEX_MAINTENANCE_FORBIDDEN: 'cliVersionForbiddenError',
  CODEX_MAINTENANCE_PROBE: 'cliVersionProbeFailed', CODEX_MAINTENANCE_INPUT: 'cliVersionInputError',
  CODEX_MAINTENANCE_CANCELLED: 'cliVersionCancelledError', CODEX_MAINTENANCE_UNAVAILABLE: 'cliVersionUnavailableError',
})
const version = (value: unknown): value is string => typeof value === 'string' && /^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/.test(value)
const text = (value: unknown, max = 4096): value is string => typeof value === 'string' && value.length > 0 && value.length <= max && !/[\x00-\x1f\x7f]/.test(value)
const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value))
export interface CliMaintenanceView {
  runtime: { distribution: string; executable: string; fingerprint: string }
  current: string | null
  probe: 'ready' | 'unavailable' | 'unparseable'
  upgrade: { supported: boolean; method: 'npm' | 'standalone' | null; reason: 'supported' | 'root' | 'manager' | 'permissions' | 'manual'; prefix: string | null }
  registry: 'https://registry.npmjs.org'
  latest: string | null
  comparison: 'unchecked' | 'unknown' | 'update' | 'current' | 'newer' | 'registry-unavailable'
  intent: { token: string; target: string; expiresAt: number } | null
  upgraded?: boolean
  backgroundSupported?: boolean
}
export function decodeCliMaintenance(value: unknown): CliMaintenanceView {
  if (!record(value) || !record(value.runtime) || !text(value.runtime.distribution, 256)
    || !text(value.runtime.executable) || !value.runtime.executable.startsWith('/') || !text(value.runtime.fingerprint, 128)
    || !['ready', 'unavailable', 'unparseable'].includes(value.probe as string)
    || (value.current !== null && !version(value.current)) || (value.latest !== null && !version(value.latest))
    || (value.probe === 'ready') !== (value.current !== null) || value.registry !== 'https://registry.npmjs.org'
    || !['unchecked', 'unknown', 'update', 'current', 'newer', 'registry-unavailable'].includes(value.comparison as string)
    || !record(value.upgrade) || typeof value.upgrade.supported !== 'boolean'
    || !['supported', 'root', 'manager', 'permissions', 'manual'].includes(value.upgrade.reason as string)
    || (value.upgrade.reason === 'supported') !== value.upgrade.supported
    || (value.upgrade.supported ? !text(value.upgrade.prefix) || !value.upgrade.prefix.startsWith('/') : value.upgrade.prefix !== null)) throw Error('CODEX_MAINTENANCE_RESPONSE')
  // Previous Hosts offered only verified npm installs and omitted method. An explicit
  // null/unknown method on a new Host is never inferred from a path or an intent.
  const method = 'method' in value.upgrade ? value.upgrade.method : value.upgrade.supported ? 'npm' : null
  if (method !== 'npm' && method !== 'standalone' && (method !== null || value.upgrade.supported)) throw Error('CODEX_MAINTENANCE_RESPONSE')
  if (['current', 'update', 'newer'].includes(value.comparison as string)) {
    if (!version(value.current) || !version(value.latest)) throw Error('CODEX_MAINTENANCE_RESPONSE')
    const left = value.current.split('.').map(Number), right = value.latest.split('.').map(Number)
    let compared = 0
    for (let i = 0; i < 3; i++) if (left[i] !== right[i]) { compared = left[i] < right[i] ? -1 : 1; break }
    if (compared !== (value.comparison === 'update' ? -1 : value.comparison === 'newer' ? 1 : 0)) throw Error('CODEX_MAINTENANCE_RESPONSE')
  }
  if (value.backgroundSupported !== undefined && typeof value.backgroundSupported !== 'boolean') throw Error('CODEX_MAINTENANCE_RESPONSE')
  if (value.upgraded !== undefined && (value.upgraded !== true || value.comparison !== 'current')) throw Error('CODEX_MAINTENANCE_RESPONSE')
  if (value.intent !== null && (!record(value.intent) || !text(value.intent.token, 128) || !/^[A-Za-z0-9_-]+$/.test(value.intent.token)
    || !version(value.intent.target) || value.intent.target !== value.latest || value.comparison !== 'update' || !value.upgrade.supported
    || typeof value.intent.expiresAt !== 'number' || !Number.isSafeInteger(value.intent.expiresAt))) throw Error('CODEX_MAINTENANCE_RESPONSE')
  return { ...value, upgrade: { ...value.upgrade, method } } as unknown as CliMaintenanceView
}
async function callMaintenance(rpc: CodexAccountRpc, method: 'read' | 'check' | 'upgrade' | 'status', payload: object, signal: AbortSignal): Promise<unknown> {
  if (signal.aborted) throw Error('CODEX_MAINTENANCE_CANCELLED')
  // A broken response can follow a successful disk transaction. Never replay a
  // confirmation on a different route, or show arbitrary fetch/WSL error text.
  let reply: unknown
  try {
    reply = await rpc.call(CLI_MAINTENANCE_CHANNEL, method, payload, signal)
  } catch (cause) {
    if (signal.aborted) throw Error('CODEX_MAINTENANCE_CANCELLED')
    const message = cause instanceof Error ? cause.message : ''
    const status = /^transport failure for \/relay-codex-maintenance\/(?:read|check|upgrade|status): HTTP (\d{3})$/.exec(message)?.[1]
    if (status === '401' || status === '403') throw Error('CODEX_MAINTENANCE_FORBIDDEN')
    if (status === '404' || status === '405') throw Error('CODEX_MAINTENANCE_ROUTE')
    if (status === '408' || status === '504' || (cause instanceof Error && cause.name === 'TimeoutError')) throw Error('CODEX_MAINTENANCE_TIMEOUT')
    if (cause instanceof SyntaxError || /^(connection: invalid |rpcId mismatch )/.test(message)) throw Error('CODEX_MAINTENANCE_RESPONSE')
    throw Error('CODEX_MAINTENANCE_TRANSPORT')
  }
  if (signal.aborted) throw Error('CODEX_MAINTENANCE_CANCELLED')
  if (!record(reply)) throw Error('CODEX_MAINTENANCE_RESPONSE')
  if (reply.ok === false && record(reply.error)) {
    const code = reply.error.code
    throw Error(typeof code === 'string' && Object.hasOwn(maintenanceMessages, code) ? code : 'CODEX_MAINTENANCE_INTERNAL')
  }
  if (reply.ok !== true || !('value' in reply)) throw Error('CODEX_MAINTENANCE_RESPONSE')
  return reply.value
}

function waitForPoll(signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const cancel = () => { clearTimeout(timer); reject(Error('CODEX_MAINTENANCE_CANCELLED')) }
    const timer = setTimeout(() => { signal.removeEventListener('abort', cancel); resolve() }, 2000)
    if (signal.aborted) cancel()
    else signal.addEventListener('abort', cancel, { once: true })
  })
}

export async function requestCliMaintenance(rpc: CodexAccountRpc, method: 'read' | 'check' | 'upgrade', payload: object, signal: AbortSignal): Promise<CliMaintenanceView> {
  const result = await callMaintenance(rpc, method, payload, signal)
  if (!record(result) || result.pending !== true) return decodeCliMaintenance(result)
  const jobId = result.jobId
  if (method !== 'upgrade' || !('background' in payload) || payload.background !== true ||
      !text(jobId, 128) || !/^[A-Za-z0-9_-]+$/.test(jobId)) throw Error('CODEX_MAINTENANCE_RESPONSE')
  // A single confirmed install may take minutes. Poll only its receipt, never
  // repeat the mutation. The original Host verifies the executable on disk.
  const quit = new AbortController()
  const cancel = () => quit.abort()
  const timer = setTimeout(cancel, 50 * 60 * 1000)
  signal.addEventListener('abort', cancel, { once: true })
  if (signal.aborted) cancel()
  let losses = 0
  try {
    for (;;) {
      await waitForPoll(quit.signal)
      let status: unknown
      try {
        status = await callMaintenance(rpc, 'status', { jobId }, quit.signal)
        losses = 0
      } catch (error) {
        if (error instanceof Error && error.message === 'CODEX_MAINTENANCE_TRANSPORT' && ++losses <= 2) continue
        throw error
      }
      if (!record(status) || status.pending !== true) return decodeCliMaintenance(status)
      if (status.jobId !== jobId) throw Error('CODEX_MAINTENANCE_RESPONSE')
    }
  } catch (error) {
    if (quit.signal.aborted && !signal.aborted) throw Error('CODEX_MAINTENANCE_TIMEOUT')
    throw error
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', cancel)
  }
}
