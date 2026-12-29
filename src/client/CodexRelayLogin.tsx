import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import css from './CodexRelayLogin.module.css.classes.json'
import { AccountQuota, type AccountQuotaValue } from './AccountQuota'
import { readAccountQuota } from '../../account-quota-client.mjs'
import { AccountFailure, accountFailure, callAccountRpc, type AccountFailureKey, type CodexAccountRpc } from './account-rpc.ts'
export type { CodexAccountRpc } from './account-rpc.ts'

const ACCOUNT = '/api/relay/codex/account'
const POLL_MS = 2_500

type Method = 'browser' | 'deviceCode'
type Pending = { flowId: string; method: 'browser'; authUrl: string }
  | { flowId: string; method: 'deviceCode'; verificationUrl: string; userCode: string }
type Account = { type: 'apiKey' } | { type: 'chatgpt'; email?: string; planType?: string }
type NativeSessions = { supported: boolean }
type Snapshot = {
  available: boolean; signedIn: boolean; account: Account | null; allowedMethods: Method[]
  pending: Pending | null; state: 'idle' | 'pending' | 'signedIn' | 'failed' | 'canceled'
  canRefresh: boolean; canLogout: boolean; nativeSessions: NativeSessions | null; quotaRevision?: number; accountFence?: string; rateLimitsRevision?: number
  canLoginApiKey: boolean; canDisconnectApiKey: boolean; canRevealApiKey: boolean; accountBusy: boolean
}
type ErrorKey = 'authReadError' | 'authStartError' | 'authCancelError' | 'authRefreshError' | 'authLogoutError'
  | AccountFailureKey | 'authApiError'
type NoticeKey = 'authQuotaRefreshed'
type Operation = 'login' | 'cancel' | 'refresh' | 'logout'
type View = {
  snapshot: Snapshot | null; loading: boolean; working: boolean; operation: Operation | null; error: ErrorKey | null; notice: NoticeKey | null
  localRead?: 'pending' | { ok: boolean; at: Date }
}
type Scope = {
  disposed: boolean; controller: AbortController | null; timer: ReturnType<typeof setTimeout> | null
  working: boolean; snapshot: Snapshot | null; refresh: (manual?: boolean) => void
  action?: (path: string, body: object | undefined, fallback: ErrorKey, operation: Operation, notice?: NoticeKey) => void
}

export type CodexRelayLoginProps = {
  enabled: boolean
  keyPanel?: boolean
  writable?: boolean
  /** Lets connection-profile controls defer a state-domain reload during login. */
  onLoginPendingChange?: (pending: boolean) => void
  /** The owning settings page may already show this switch preflight error. */
  visibleFailure?: string | null
  onStatusRetry?: () => void
  t: PropsLocale<'relay.codex'>['t']
  fetchImpl?: typeof fetch
  accountRpc?: CodexAccountRpc
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function hasControlCharacters(value: string): boolean {
  return /[\u0000-\u001f\u007f]/.test(value)
}

function safeAccountText(value: unknown, maximum: number): string | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'string' || value.length > maximum || hasControlCharacters(value)) {
    throw new Error('Invalid Codex account response')
  }
  return value
}

/** Check again in the Web client: never let Host-provided strings become unsafe hrefs. */
function safeUrl(value: string): string | null {
  if (value.length > 2048 || hasControlCharacters(value)) return null
  try {
    const url = new URL(value)
    if (url.username || url.password || url.hash || url.href !== value) return null
    if (url.protocol === 'https:' || url.protocol === 'http:'
      && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return url.href
  } catch { /* Invalid URL: offer no link. */ }
  return null
}

function parseSnapshot(value: unknown): Snapshot {
  if (!record(value) || typeof value.available !== 'boolean' || typeof value.signedIn !== 'boolean'
    || !['idle', 'pending', 'signedIn', 'failed', 'canceled'].includes(String(value.state))
    || !Array.isArray(value.allowedMethods)
    || !value.allowedMethods.every(method => method === 'browser' || method === 'deviceCode')) {
    throw new Error('Invalid Codex account response')
  }
  const account = value.account
  if (account !== null && (!record(account) || (account.type !== 'apiKey' && account.type !== 'chatgpt'))) {
    throw new Error('Invalid Codex account response')
  }
  const pending = value.pending
  if (pending !== null && (!record(pending) || typeof pending.flowId !== 'string'
    || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(pending.flowId)
    || (pending.method !== 'browser' && pending.method !== 'deviceCode')
    || (pending.method === 'browser' ? typeof pending.authUrl !== 'string' || pending.authUrl.length > 2048
      : typeof pending.verificationUrl !== 'string' || pending.verificationUrl.length > 2048
        || typeof pending.userCode !== 'string' || !/^[A-Za-z0-9-]{1,64}$/.test(pending.userCode)))) {
    throw new Error('Invalid Codex account response')
  }
  if (value.canRefresh !== undefined && typeof value.canRefresh !== 'boolean'
    || value.canLogout !== undefined && typeof value.canLogout !== 'boolean') {
    throw new Error('Invalid Codex account response')
  }
  const nativeSessionsValue = value.nativeSessions
  if (nativeSessionsValue !== undefined && (!record(nativeSessionsValue)
    || typeof nativeSessionsValue.supported !== 'boolean'
    // The current browser manager deliberately has no session list/switch/remove surface.
    || !Array.isArray(nativeSessionsValue.sessions) || nativeSessionsValue.sessions.length !== 0)) {
    throw new Error('Invalid Codex account response')
  }
  if (value.accountFence !== undefined && (typeof value.accountFence !== 'string' || !value.accountFence || value.accountFence.length > 128)
    || value.rateLimitsRevision !== undefined && (!Number.isSafeInteger(value.rateLimitsRevision) || Number(value.rateLimitsRevision) < 0)) {
    throw new Error('Invalid Codex account response')
  }
  const quotaRevision = typeof value.quotaRevision === 'number' ? value.quotaRevision : undefined
  if (value.quotaRevision !== undefined && (!Number.isSafeInteger(quotaRevision) || quotaRevision === undefined || quotaRevision < 0)) {
    throw new Error('Invalid Codex account response')
  }
  const email = account?.type === 'chatgpt' ? safeAccountText(account.email, 254) : undefined
  const planType = account?.type === 'chatgpt' ? safeAccountText(account.planType, 64) : undefined
  const flowId = pending?.flowId
  const browserAuthUrl = pending?.method === 'browser' ? pending.authUrl : undefined
  const deviceVerificationUrl = pending?.method === 'deviceCode' ? pending.verificationUrl : undefined
  const deviceUserCode = pending?.method === 'deviceCode' ? pending.userCode : undefined
  const sessionsSupported = nativeSessionsValue?.supported
  return {
    available: value.available, signedIn: value.signedIn,
    account: account?.type === 'apiKey' ? { type: 'apiKey' } : account?.type === 'chatgpt'
      ? { type: 'chatgpt', ...(email === undefined ? {} : { email }), ...(planType === undefined ? {} : { planType }) } : null,
    allowedMethods: value.allowedMethods,
    pending: pending === null ? null : pending.method === 'browser'
      ? { method: 'browser', flowId: flowId as string, authUrl: browserAuthUrl as string }
      : { method: 'deviceCode', flowId: flowId as string,
        verificationUrl: deviceVerificationUrl as string, userCode: deviceUserCode as string },
    state: value.state as Snapshot['state'],
    canRefresh: value.canRefresh === true,
    canLogout: value.canLogout === true,
    canLoginApiKey: value.canLoginApiKey === true,
    canDisconnectApiKey: value.canDisconnectApiKey === true,
    canRevealApiKey: value.canRevealApiKey === true,
    accountBusy: value.accountBusy === true,
    nativeSessions: nativeSessionsValue === undefined ? null : { supported: sessionsSupported as boolean },
    ...(quotaRevision === undefined ? {} : { quotaRevision }),
    ...(value.accountFence === undefined ? {} : { accountFence: value.accountFence as string }),
    ...(value.rateLimitsRevision === undefined ? {} : { rateLimitsRevision: value.rateLimitsRevision as number }),
  }
}

async function failure(response: Response): Promise<never> {
  // Never display message, response text, or thrown exception: native errors may contain credentials.
  let code: unknown
  try {
    const body: unknown = await response.json()
    code = record(body) ? body.code : undefined
  } catch { /* Ignore untrusted body. */ }
  throw accountFailure(code, response.status)
}

async function readSnapshot(fetcher: typeof fetch, signal: AbortSignal, rpc?: CodexAccountRpc): Promise<Snapshot> {
  let value: unknown
  if (rpc) value = await callAccountRpc(rpc, 'status', {}, signal)
  else {
    const response = await fetcher(ACCOUNT, {
      method: 'GET', credentials: 'same-origin', cache: 'no-store', signal,
      headers: { accept: 'application/json' },
    })
    if (!response.ok) return failure(response)
    value = await response.json()
  }
  try { return parseSnapshot(value) }
  catch { throw new AccountFailure('authStatusInvalid') }
}

async function postAction(fetcher: typeof fetch, signal: AbortSignal, path: string, body: object | undefined, rpc?: CodexAccountRpc): Promise<void> {
  if (path === 'apiKey' || path === 'disconnectApiKey') {
    if (!rpc || !body) throw new AccountFailure('authServiceError')
    await callAccountRpc(rpc, path, body, signal)
    return
  }
  if (rpc) {
    const method = path === `${ACCOUNT}/login` ? 'start' : path === `${ACCOUNT}/login/cancel` ? 'cancel'
      : path === `${ACCOUNT}/refresh` ? 'refresh' : path === `${ACCOUNT}/logout` ? 'logout' : null
    if (!method) throw new Error('Invalid Codex account request')
    await callAccountRpc(rpc, method, body ?? {}, signal)
    return
  }
  // Without an injected official caller, only ordinary Web same-origin HTTP is
  // available. Never retry denied Desktop HTTP through an originless shortcut.
  const response = await fetcher(path, {
    method: 'POST', credentials: 'same-origin', cache: 'no-store', signal,
    headers: body === undefined ? { accept: 'application/json' }
      : { accept: 'application/json', 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  if (!response.ok) return failure(response)
  // Mutations intentionally do not consume response data. Re-read the authoritative account snapshot instead.
}

function errorKey(error: unknown, fallback: ErrorKey): ErrorKey {
  return error instanceof AccountFailure ? error.key : fallback
}

// The sole full value lives in the uncontrolled field, never in snapshot,
// state, React props, URL, storage, clipboard or a diagnostic message.
function RevealKey({ t, rpc, accountFence }: { t: CodexRelayLoginProps['t']; rpc: CodexAccountRpc; accountFence: string }) {
  const field = useRef<HTMLTextAreaElement>(null)
  const request = useRef<AbortController | null>(null)
  const [phase, setPhase] = useState<'hidden' | 'reading' | 'shown' | 'failed'>('hidden')
  const hide = () => {
    request.current?.abort()
    request.current = null
    if (field.current) field.current.value = ''
    setPhase('hidden')
  }
  useLayoutEffect(() => {
    const node = field.current
    const visibility = () => { if (document.hidden) hide() }
    window.addEventListener('blur', hide)
    window.addEventListener('pagehide', hide)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      request.current?.abort()
      request.current = null
      if (node) node.value = ''
      window.removeEventListener('blur', hide)
      window.removeEventListener('pagehide', hide)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [accountFence, rpc])
  const reveal = async () => {
    if (request.current || document.hidden) return
    const controller = new AbortController()
    request.current = controller
    setPhase('reading')
    const timer = setTimeout(hide, 30_000)
    controller.signal.addEventListener('abort', () => clearTimeout(timer), { once: true })
    try {
      const value = await callAccountRpc(rpc, 'revealApiKey', { accountFence, confirm: true }, controller.signal)
      if (controller !== request.current) return
      if (!record(value) || Object.keys(value).length !== 1 || typeof value.apiKey !== 'string'
        || !/^sk-[A-Za-z0-9_-]{20,500}$/.test(value.apiKey) || !field.current || document.hidden) throw new Error()
      field.current.value = value.apiKey
      setPhase('shown')
    } catch {
      if (controller !== request.current) return
      hide()
      setPhase('failed')
    }
  }
  const open = phase === 'shown' || phase === 'reading'
  return <div className="roy-reveal" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) hide()
  }} onKeyDown={event => { if (event.key === 'Escape') hide() }}>
    <button type="button" className={css.secondary} aria-expanded={open} onClick={() => open ? hide() : void reveal()}>
      {t(open ? 'authApiHide' : 'authApiReveal')}
    </button>
    {open && <p className={css.hint} role="status">{t(phase === 'reading' ? 'authLoading' : 'authApiRevealHint')}</p>}
    <textarea hidden={phase !== 'shown'} ref={field} readOnly rows={4} autoComplete="off" spellCheck={false}
      className="roy-api-input" aria-label={t('authApiLabel')} />
    {phase === 'failed' && <p className={css.error} role="alert">{t('authApiRevealError')}</p>}
  </div>
}

function KeyControl({ t, connected, submit }: { t: CodexRelayLoginProps['t']; connected: boolean; submit: (apiKey?: string) => void }) {
  const [open, setOpen] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const input = field.current
    const clear = () => { if (input) input.value = '' }
    const hide = () => { if (document.hidden) { clear(); setOpen(false) } }
    document.addEventListener('visibilitychange', hide)
    return () => { clear(); document.removeEventListener('visibilitychange', hide) }
  }, [open])
  if (!open) return <button type="button" className={connected ? css.danger : css.primary}
    onClick={() => { setInvalid(false); setOpen(true) }}>{t(connected ? 'authApiDisconnect' : 'authApiOpen')}</button>
  return <div className={css.confirmation} role="group" aria-label={t('authApiLabel')}>
    <p className={css.hint}>{t(connected ? 'authApiDisconnectHint' : 'authApiBilling')}</p>
    {!connected && <label>{t('authApiLabel')}
      <input ref={field} className="roy-api-input" type="password" autoComplete="off" autoCapitalize="none"
        spellCheck={false} aria-invalid={invalid} onInput={() => setInvalid(false)} />
    </label>}
    {invalid && <p className={css.error} role="alert">{t('authApiInvalid')}</p>}
    <div className={css.accountActions}>
      <button type="button" className={css.secondary} onClick={() => setOpen(false)}>{t('cancel')}</button>
      <button type="button" className={connected ? css.danger : css.primary} onClick={() => {
        if (connected) { submit(); return }
        const input = field.current
        if (!input) return
        const value = input.value
        input.value = ''
        if (!/^sk-[A-Za-z0-9_-]{20,500}$/.test(value)) { setInvalid(true); input.focus(); return }
        submit(value)
      }}>{t(connected ? 'authApiConfirm' : 'authApiConnect')}</button>
    </div>
  </div>
}

/** Only Host owns the login lifecycle. Unmount aborts Web requests, never cancels native sign-in. */
export function CodexRelayLogin({ enabled, keyPanel = false, writable = true, onLoginPendingChange, visibleFailure, onStatusRetry, t, fetchImpl, accountRpc }: CodexRelayLoginProps) {
  const [view, setView] = useState<View>({ snapshot: null, loading: false, working: false, operation: null, error: null, notice: null })
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [quotaView, setQuotaView] = useState<{ fence: string; revision?: number; quota: AccountQuotaValue } | null>(null)
  const scopeRef = useRef<Scope | null>(null)
  const loginPending = enabled && (view.working || view.snapshot?.pending !== null && view.snapshot?.pending !== undefined)

  useEffect(() => { onLoginPendingChange?.(loginPending) }, [onLoginPendingChange, loginPending])
  useEffect(() => () => { onLoginPendingChange?.(false) }, [onLoginPendingChange])

  useEffect(() => {
    setQuotaView(null)
    if (!enabled) {
      setView({ snapshot: null, loading: false, working: false, operation: null, error: null, notice: null })
      setLogoutOpen(false)
      return
    }
    const scope: Scope = { disposed: false, controller: null, timer: null, working: false, snapshot: null, refresh: () => {} }
    scopeRef.current = scope
    const fetcher = fetchImpl ?? fetch
    const current = (controller: AbortController): boolean => !scope.disposed && scopeRef.current === scope
      && scope.controller === controller && !controller.signal.aborted
    const clearTimer = (): void => {
      if (scope.timer !== null) clearTimeout(scope.timer)
      scope.timer = null
    }
    const schedule = (): void => {
      clearTimer()
      if (scope.snapshot?.pending && !scope.working && !document.hidden && !scope.disposed) {
        scope.timer = setTimeout(() => { scope.timer = null; scope.refresh() }, POLL_MS)
      }
    }
    const read = (manual = false): void => {
      if (scope.disposed || scope.working || scope.controller && !manual) return
      scope.controller?.abort()
      clearTimer()
      const controller = new AbortController()
      scope.controller = controller
      setView(previous => ({ ...previous, loading: !scope.snapshot || manual, error: null,
        ...(manual ? { localRead: 'pending' as const, notice: null } : {}) }))
      const failed = (error: unknown) => {
        if (!current(controller)) return
        if (manual) scope.snapshot = null
        setView(previous => ({ ...previous, loading: false, working: false, error: errorKey(error, 'authReadError'),
          ...(manual ? { snapshot: null, localRead: { ok: false, at: new Date() } } : {}) }))
      }
      const deadline = manual || !scope.snapshot ? setTimeout(() => {
        if (!current(controller)) return
        failed(new AccountFailure('authReadTimeout'))
        controller.abort()
        scope.controller = null
      }, 20_000) : undefined
      controller.signal.addEventListener('abort', () => clearTimeout(deadline), { once: true })
      void readSnapshot(fetcher, controller.signal, accountRpc).then(snapshot => {
        if (!current(controller)) return
        scope.snapshot = snapshot
        setView(previous => ({ ...previous, snapshot, loading: false, working: false, error: null,
          ...(manual ? { localRead: { ok: snapshot.available, at: new Date() } } : {}) }))
      }).catch(failed).finally(() => {
        clearTimeout(deadline)
        if (!current(controller)) return
        scope.controller = null
        schedule()
      })
    }
    const action = (path: string, body: object | undefined, fallback: ErrorKey, operation: Operation, notice?: NoticeKey): void => {
      if (scope.disposed || scope.working) return
      // A user action takes priority over a background GET; late responses cannot revive old state.
      scope.controller?.abort()
      clearTimer()
      const controller = new AbortController()
      scope.controller = controller
      scope.working = true
      onLoginPendingChange?.(true)
      setQuotaView(null)
      setView(previous => ({ ...previous, loading: false, working: true, operation, error: null, notice: null, localRead: undefined }))
      void postAction(fetcher, controller.signal, path, body, accountRpc).then(async () => {
        if (!current(controller)) return null
        let snapshot = await readSnapshot(fetcher, controller.signal, accountRpc)
        let quota: AccountQuotaValue | null = null
        if (operation === 'refresh' && snapshot.signedIn && snapshot.accountFence && current(controller)) {
          const result = await readAccountQuota({ accountFence: snapshot.accountFence, signal: controller.signal, fetcher, rpc: accountRpc })
          snapshot = parseSnapshot(result.snapshot)
          quota = result.quota as AccountQuotaValue
        }
        return { snapshot, quota }
      }).then(result => {
        if (!result || !current(controller)) return
        const { snapshot, quota } = result
        scope.snapshot = snapshot
        if (quota && snapshot.accountFence) setQuotaView({ fence: snapshot.accountFence, revision: snapshot.rateLimitsRevision, quota })
        setView({ snapshot, loading: false, working: false, operation: null, error: null,
          notice: quota && 'available' in quota ? null : notice ?? null })
      }).catch(error => {
        if (!current(controller)) return
        setView(previous => ({ ...previous, loading: false, working: false, operation: null, error: errorKey(error, fallback) }))
      }).finally(() => {
        if (!current(controller)) return
        scope.controller = null
        scope.working = false
        schedule()
      })
    }
    scope.action = action
    scope.refresh = manual => {
      if (!document.hidden || manual) read(manual)
    }
    scope.refresh()
    const onVisibility = (): void => {
      if (document.hidden) clearTimer()
      // A hidden mount has no snapshot yet; read() keeps visibility bursts single-flight.
      else if (!scope.snapshot || scope.snapshot.pending) scope.refresh()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      scope.disposed = true
      clearTimer()
      scope.controller?.abort()
      scope.controller = null
      if (scopeRef.current === scope) scopeRef.current = null
      document.removeEventListener('visibilitychange', onVisibility)
      // The Host's pending flow survives closing Settings or switching runtime.
    }
  }, [enabled, fetchImpl, accountRpc])

  const act = (path: string, body: object | undefined, fallback: ErrorKey, operation: Operation, notice?: NoticeKey): void => {
    const scope = scopeRef.current
    if (!enabled || !scope || scope.disposed || scope.working) return
    scope.action?.(path, body, fallback, operation, notice)
  }

  const snapshot = enabled ? view.snapshot : null
  const pending = snapshot?.pending
  const allowed = snapshot?.allowedMethods ?? []
  const busy = view.working || view.loading
  const retryStatus = () => { onStatusRetry?.(); scopeRef.current?.refresh(true) }
  const chatgptAccount = snapshot?.account?.type === 'chatgpt' ? snapshot.account : null
  const signedIn = chatgptAccount !== null && snapshot?.signedIn === true
  const nativeSessionsUnavailable = signedIn && snapshot?.nativeSessions?.supported === false
  return <section className={css.section} aria-label={t('authTitle')}>
    <h3 className={css.title}>{t('authTitle')}</h3>
    <p className={css.hint}>{t('authDescription')}</p>
    {!enabled ? <p className={css.hint} role="status">{t('authUnavailable')}</p>
      : view.loading || (!snapshot && !view.error) ? <p className={css.hint} role="status">{t('authLoading')}</p>
        : !snapshot || snapshot.available === false ? view.localRead || view.error ? null : <p className={css.hint} role="status">{t('authUnavailable')}</p>
          : pending ? <div className={css.content} role="status">
            <p>{t(pending.method === 'deviceCode' ? 'authPendingDevice' : 'authPendingBrowser')}</p>
            {pending.method === 'deviceCode' ? <>
              <p>{t('authCode')}: <code className={css.code}>{pending.userCode}</code></p>
              {safeUrl(pending.verificationUrl) ? <a className={css.link} href={safeUrl(pending.verificationUrl)!}
                target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{t('authOpenVerification')}</a>
                : <p role="alert" className={css.error}>{t('authUnsafeUrl')}</p>}
            </> : safeUrl(pending.authUrl) ? <a className={css.link} href={safeUrl(pending.authUrl)!}
              target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{t('authOpenBrowser')}</a>
              : <p role="alert" className={css.error}>{t('authUnsafeUrl')}</p>}
            <button className={css.secondary} type="button" disabled={busy}
              onClick={() => act(`${ACCOUNT}/login/cancel`, { flowId: pending.flowId }, 'authCancelError', 'cancel')}>
              {view.working ? t('authCanceling') : t('authCancel')}
            </button>
          </div> : signedIn
            ? <div className={css.account} role="status">
              <div className={css.accountHeader}>
                <span className={css.statusDot} aria-hidden="true" />
                <div>
                  <p className={css.accountSummary}>{t('authAccountSummary')}</p>
                  <p className={css.accountActive}>{t('authAccountActive')}</p>
                </div>
              </div>
              {chatgptAccount?.email ? <p>{t('authEmail')}: {chatgptAccount.email}</p> : null}
              {chatgptAccount?.planType ? <p>{t('authPlan')}: {chatgptAccount.planType}</p> : null}
              <AccountQuota t={t} quota={quotaView && quotaView.fence === snapshot.accountFence
                && quotaView.revision === snapshot.rateLimitsRevision ? quotaView.quota : null} />
              <div className={css.accountActions}>
                {snapshot.canRefresh ? <button className={css.secondary} type="button" disabled={busy}
                  onClick={() => act(`${ACCOUNT}/refresh`, { refreshToken: true }, 'authRefreshError', 'refresh', 'authQuotaRefreshed')}>
                  {view.operation === 'refresh' ? t('authRefreshing') : t('authRefresh')}
                </button> : null}
                {snapshot.canLogout ? <button className={css.danger} type="button" disabled={busy}
                  aria-expanded={logoutOpen} aria-controls="codex-relay-logout-confirmation"
                  onClick={() => setLogoutOpen(open => !open)}>{view.operation === 'logout' ? t('authSigningOut') : t('authSignOut')}</button> : null}
              </div>
              {snapshot.canLogout && logoutOpen ? <div id="codex-relay-logout-confirmation" className={css.confirmation}
                role="group" aria-label={t('authSignOutConfirm')}>
                <p className={css.confirmationTitle}>{t('authSignOutConfirm')}</p>
                <p className={css.hint}>{t('authSignOutDetail')}</p>
                <button className={css.secondary} type="button" disabled={busy} onClick={() => setLogoutOpen(false)}>{t('cancel')}</button>
                <button className={css.danger} type="button" disabled={busy} onClick={() => {
                  setLogoutOpen(false)
                  act(`${ACCOUNT}/logout`, { confirm: true }, 'authLogoutError', 'logout')
                }}>{view.working ? t('authSigningOut') : t('authConfirmSignOut')}</button>
              </div> : null}
              {nativeSessionsUnavailable ? <p className={css.hint}>{t('authNativeSessionsUnavailable')}</p> : null}
            </div>
            : snapshot?.account?.type === 'apiKey' ? <p className={css.hint} role="status">{t('authApiKeyActive')}</p>
              : snapshot ? <div className={css.content}>
                <p role="status">{t(snapshot.state === 'failed' ? 'authFailed'
                  : snapshot.state === 'canceled' ? 'authCanceled' : snapshot.accountBusy ? 'authApiBusy'
                    : snapshot.canLoginApiKey ? 'authApiReady' : allowed.length ? 'authSignedOut' : 'authDenied')}</p>
                {allowed.includes('deviceCode') ? <button className={css.primary} type="button" disabled={busy}
                  onClick={() => act(`${ACCOUNT}/login`, { method: 'deviceCode' }, 'authStartError', 'login')}>
                  {view.working ? t('authStarting') : t('authDeviceCode')}
                </button> : null}
                {allowed.includes('browser') ? <button className={css.secondary} type="button" disabled={busy}
                  onClick={() => act(`${ACCOUNT}/login`, { method: 'browser' }, 'authStartError', 'login')}>
                  {view.working ? t('authStarting') : t('authBrowser')}
                </button> : null}
              </div> : null}
    {enabled && !pending && accountRpc && <div className={css.content}>
      {keyPanel && !busy && !view.error && snapshot?.available && snapshot.accountFence && snapshot.account?.type === 'apiKey'
        && snapshot.canRevealApiKey && <RevealKey key={`reveal:${snapshot.accountFence}`} rpc={accountRpc} t={t} accountFence={snapshot.accountFence} />}
      {keyPanel && !busy && snapshot?.account?.type === 'apiKey' && !snapshot.canRevealApiKey && <p className={css.hint}>{t('authApiPrivate')}</p>}
      {keyPanel && snapshot?.accountBusy && snapshot.account?.type === 'apiKey' && <p className={css.hint}>{t('authApiBusy')}</p>}
      {keyPanel && writable && !busy && !view.error && !snapshot?.accountBusy && snapshot?.available && snapshot.accountFence &&
        (snapshot.account === null && snapshot.canLoginApiKey || snapshot.account?.type === 'apiKey' && snapshot.canDisconnectApiKey)
        ? <KeyControl key={snapshot.accountFence} t={t} connected={snapshot.account?.type === 'apiKey'} submit={apiKey => {
          const accountFence = snapshot.accountFence
          if (apiKey) act('apiKey', { accountFence, apiKey }, 'authApiError', 'login')
          else act('disconnectApiKey', { accountFence, confirm: true }, 'authApiError', 'logout')
        }} /> : null}
      {keyPanel && !view.error && !signedIn && <button type="button" className={css.secondary} disabled={busy}
        onClick={retryStatus}>{t('authRetry')}</button>}
    </div>}
    {enabled && view.localRead && view.localRead !== 'pending' && <p aria-live="polite" role={view.localRead.ok ? undefined : 'alert'}
      className={view.localRead.ok ? css.notice : css.error} data-local-read={view.localRead.ok ? 'success' : 'failed'}>
      {t(view.localRead.ok ? 'authReadSuccess' : view.error ?? 'authReadFailed')} <time dateTime={view.localRead.at.toISOString()}>{view.localRead.at.toLocaleString()}</time>
    </p>}
    {view.notice && enabled ? <p className={css.notice} role="status">{t(view.notice)}</p> : null}
    {view.error && enabled ? <div className={css.errorRow} role={view.localRead || view.error === visibleFailure ? undefined : 'alert'}>
      {!view.localRead && view.error !== visibleFailure && <span className={css.error}>{t(view.error)}</span>}
      <button className={css.secondary} type="button" disabled={busy} onClick={retryStatus}>{t('authRetry')}</button>
    </div> : null}
  </section>
}
