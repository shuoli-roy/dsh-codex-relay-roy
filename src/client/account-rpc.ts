/** UI state stores only one of these locale keys, never a native Error or reply. */
export type AccountFailureKey = 'authSessionExpired' | 'authOwnerRequired' | 'authServiceError'
  | 'authStatusInvalid' | 'authReadTimeout' | 'authNativeError' | 'authSwitchBusy'
  | 'authDenied' | 'authApiKeyActive' | 'authUnavailable'

export class AccountFailure extends Error {
  constructor(readonly key: AccountFailureKey) { super(key) }
}

export type CodexAccountRpc = {
  call: (channel: string, method: string, payload: unknown, signal?: AbortSignal) => Promise<unknown>
}

const CHANNEL = '/relay-codex-account'

export function accountFailure(code: unknown, status?: number): Error {
  if (status === 401) return new AccountFailure('authSessionExpired')
  if (code === 'CODEX_AUTH_METHOD_DENIED') return new AccountFailure('authDenied')
  if (code === 'CODEX_AUTH_API_KEY_ACTIVE') return new AccountFailure('authApiKeyActive')
  if (code === 'CODEX_AUTH_WSL_REQUIRED') return new AccountFailure('authUnavailable')
  if (code === 'CODEX_AUTH_UNAVAILABLE') return new AccountFailure('authNativeError')
  if (code === 'CODEX_AUTH_BUSY') return new AccountFailure('authSwitchBusy')
  if (status === 403 || code === 'CODEX_AUTH_FORBIDDEN') return new AccountFailure('authOwnerRequired')
  if (status === 404 || status === 503) return new AccountFailure('authServiceError')
  return new Error('Account request failed')
}

/** Connection throws on HTTP failures and returns a result envelope otherwise.
 * Never retry a failed RPC through HTTP, especially for key operations. */
export async function callAccountRpc(rpc: CodexAccountRpc, method: string, payload: object, signal?: AbortSignal): Promise<unknown> {
  let result: unknown
  try {
    result = await rpc.call(CHANNEL, method, payload, signal)
  } catch (error) {
    signal?.throwIfAborted()
    // rc.1 exposes no structured status. Match only its exact transport marker;
    // arbitrary errors, bodies, paths and credential fragments are discarded.
    if (error instanceof Error) {
      for (const status of [401, 403]) {
        if (error.message === `transport failure for ${CHANNEL}/${method}: HTTP ${status}`) throw accountFailure(null, status)
      }
    }
    throw new AccountFailure('authServiceError')
  }
  signal?.throwIfAborted()
  if (!result || typeof result !== 'object' || !('ok' in result) || typeof result.ok !== 'boolean') {
    throw new AccountFailure('authStatusInvalid')
  }
  if (!result.ok) {
    const error = 'error' in result ? result.error : null
    throw accountFailure(error && typeof error === 'object' && 'code' in error ? error.code : undefined)
  }
  if (!('value' in result)) throw new AccountFailure('authStatusInvalid')
  return result.value
}
