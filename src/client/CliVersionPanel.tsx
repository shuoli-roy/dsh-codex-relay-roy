import { useEffect, useRef, useState } from 'react'
import type { CodexAccountRpc } from './CodexRelayLogin.tsx'
import { requestCliMaintenance, maintenanceMessages as errors, type CliMaintenanceView } from './cli-maintenance-client.ts'

type Scope = { disposed: boolean; busy: boolean; abort: AbortController | null }
type View = { data: CliMaintenanceView | null; busy: 'read' | 'check' | 'upgrade' | null; error: string | null; confirming: boolean }
export interface CliVersionPanelProps {
  rpc: CodexAccountRpc
  contextKey: string
  enabled: boolean
  writable: boolean
  onUpgradeBusy?: (busy: boolean, owner: object) => void
  t: (key: string, params?: Record<string, unknown>) => string
}
const styles = `
.roy-cli-version{border-top:1px solid var(--dsw-alias-border-l1);padding:16px 0 0;margin:16px 0 0;color:var(--dsw-alias-label-primary)}
.roy-cli-version h3{font-size:14px;margin:0 0 10px}.roy-cli-version p{font-size:12px;color:var(--dsw-alias-label-secondary);margin:8px 0;line-height:1.6}
.roy-cli-version dl{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:8px 12px;font-size:12px;margin:10px 0}.roy-cli-version dt{color:var(--dsw-alias-label-secondary)}.roy-cli-version dd{margin:0;overflow-wrap:anywhere}.roy-cli-version code{font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere}
.roy-cli-version button{font:inherit;font-size:12px;padding:7px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:7px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1);cursor:pointer}.roy-cli-version button:disabled{opacity:.5;cursor:default}.roy-cli-version button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}.roy-cli-version-actions{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}.roy-cli-confirm{border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:12px;background:var(--dsw-alias-bg-layer-2)}.roy-cli-version [role=alert]{color:var(--dsw-alias-state-error-primary)}
`
export function CliVersionPanel({ rpc, contextKey, enabled, writable, onUpgradeBusy, t }: CliVersionPanelProps) {
  const [view, setView] = useState<View>({ data: null, busy: null, error: null, confirming: false })
  const scopeRef = useRef<Scope | null>(null)
  const confirmRef = useRef<HTMLDivElement>(null)
  const checkRef = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (view.confirming) confirmRef.current?.focus() }, [view.confirming])
  const busyCallback = useRef(onUpgradeBusy)
  busyCallback.current = onUpgradeBusy
  const run = (method: 'read' | 'check' | 'upgrade', intent?: CliMaintenanceView['intent']): void => {
    const scope = scopeRef.current
    if (!scope || scope.disposed || scope.busy || !enabled || (method === 'upgrade' && (!writable || !intent))) return
    if (method === 'upgrade' && intent!.expiresAt <= Date.now()) {
      setView(previous => ({ ...previous, data: previous.data ? { ...previous.data, intent: null } : null, confirming: false, error: 'CODEX_MAINTENANCE_STALE' }))
      checkRef.current?.focus()
      return
    }
    scope.busy = true
    const abort = new AbortController()
    scope.abort = abort
    if (method === 'upgrade') busyCallback.current?.(true, scope)
    setView(previous => ({ ...previous, data: method === 'upgrade' && previous.data ? { ...previous.data, intent: null } : null, busy: method, error: null, confirming: false }))
    // Defer once so an unmount/context-switch in this React transaction fences
    // the request itself, not only a late result after mutation was dispatched.
    void Promise.resolve().then(() => {
      if (scope.disposed || abort.signal.aborted || scopeRef.current !== scope) return null
      const payload = method === 'upgrade' ? { intent: intent!.token, confirmed: true,
        ...(view.data?.backgroundSupported === true ? { background: true } : {}) } : {}
      return requestCliMaintenance(rpc, method, payload, abort.signal)
    }).then(data => {
      if (!data || scope.disposed || abort.signal.aborted || scopeRef.current !== scope) return
      if (method === 'upgrade' && (!data.upgraded || data.current !== intent!.target)) throw Error('CODEX_MAINTENANCE_VERIFY')
      setView({ data, busy: null, error: null, confirming: false })
    }).catch(error => {
      if (!scope.disposed && !abort.signal.aborted && scopeRef.current === scope) setView(previous => ({ ...previous, data: null, busy: null,
        error: typeof error?.message === 'string' && Object.hasOwn(errors, error.message) ? error.message : 'CODEX_MAINTENANCE_INTERNAL', confirming: false }))
    }).finally(() => {
      scope.busy = false; scope.abort = null
      if (method === 'upgrade') busyCallback.current?.(false, scope)
    })
  }
  useEffect(() => {
    const scope: Scope = { disposed: false, busy: false, abort: null }
    scopeRef.current = scope
    setView({ data: null, busy: null, error: null, confirming: false })
    if (enabled) run('read')
    return () => { scope.disposed = true; scope.abort?.abort(); if (scopeRef.current === scope) scopeRef.current = null }
  }, [contextKey, enabled, rpc])
  const data = view.data
  const cancel = (): void => {
    setView(previous => ({ ...previous, data: previous.data ? { ...previous.data, intent: null } : null, confirming: false }))
    checkRef.current?.focus()
  }
  const standalone = data?.upgrade.method === 'standalone'
  const status = data?.comparison === 'update' ? (data.upgrade.supported ? 'cliVersionUpdateAvailable' : 'cliVersionManualUpdate') : data?.comparison === 'current' ? 'cliVersionCurrent'
    : data?.comparison === 'newer' ? 'cliVersionNewer' : data?.comparison === 'registry-unavailable' ? 'cliVersionRegistryFailed'
      : data?.comparison === 'unknown' ? 'cliVersionCannotCompare' : 'cliVersionUnchecked'
  return <section className="roy-cli-version" aria-label={t('cliVersionTitle')}>
    <style>{styles}</style>
    <h3>{t('cliVersionTitle')}</h3>
    {!enabled ? <p role="status">{t('cliVersionConnectionRequired')}</p> : null}
    {data ? <>
      <dl><dt>{t('cliVersionInstalled')}</dt><dd><code>{data.current ?? t('cliVersionUnknown')}</code></dd>
        <dt>{t('cliVersionDistribution')}</dt><dd>{data.runtime.distribution}</dd>
        <dt>{t('cliVersionExecutable')}</dt><dd><code>{data.runtime.executable}</code></dd>
        {data.latest ? <><dt>{t('cliVersionLatest')}</dt><dd><code>{data.latest}</code></dd></> : null}
        <dt>{t('cliVersionMethod')}</dt><dd>{t(standalone ? 'cliVersionStandalone' : data.upgrade.method === 'npm' ? 'cliVersionNpm' : 'cliVersionUnknown')}</dd>
        {data.upgrade.prefix ? <><dt>{t(standalone ? 'cliVersionStandaloneRoot' : 'cliVersionPrefix')}</dt><dd><code>{data.upgrade.prefix}</code></dd></> : null}
      </dl>
      {view.busy !== 'upgrade' ? <p role="status">{t(status)}</p> : null}
      {data.probe !== 'ready' ? <p>{t(data.probe === 'unparseable' ? 'cliVersionUnparseable' : 'cliVersionProbeFailed')}</p> : null}
      {!data.upgrade.supported ? <p>{t(data.upgrade.reason === 'root' ? 'cliVersionManualRoot' : data.upgrade.reason === 'permissions' ? 'cliVersionManualPermissions' : 'cliVersionManual')}</p> : null}
      {data.upgraded ? <p role="status">{t('cliVersionUpgraded')}</p> : null}
    </> : null}
    <p>{t('cliVersionRegistryNotice')}</p>
    {view.error ? <p role="alert">{t(errors[view.error] ?? 'cliVersionError')} <code>{view.error}</code></p> : null}
    {view.busy ? <p role="status">{t(view.busy === 'upgrade' ? (standalone ? 'cliVersionUpgradingStandalone' : 'cliVersionUpgrading') : 'cliVersionChecking')}</p> : null}
    <div className="roy-cli-version-actions">
      <button ref={checkRef} type="button" disabled={!enabled || Boolean(view.busy)} onClick={() => run('check')}>{t('cliVersionCheck')}</button>
      {view.error ? <button type="button" disabled={!enabled || Boolean(view.busy)} onClick={() => run('read')}>{t('cliVersionReadAgain')}</button> : null}
      {data?.intent && !view.confirming ? <>
        <button type="button" disabled={!enabled || !writable || Boolean(view.busy)} onClick={() => setView(previous => ({ ...previous, confirming: true }))}>{t('cliVersionUpgrade')}</button>
        <button type="button" disabled={Boolean(view.busy)} onClick={cancel}>{t('cliVersionNotNow')}</button>
      </> : null}
    </div>
    {view.confirming && data?.intent ? <div ref={confirmRef} tabIndex={-1} className="roy-cli-confirm" role="group" aria-label={t('cliVersionConfirmTitle')}>
      <strong>{t('cliVersionConfirmTitle')}</strong>
      <p>{t(standalone ? 'cliVersionConfirmStandalone' : 'cliVersionConfirm', { current: data.current, target: data.intent.target, distribution: data.runtime.distribution, prefix: data.upgrade.prefix })}</p>
      <p>{t('cliVersionExecutable')}: <code>{data.runtime.executable}</code></p><p>{t('cliVersionNoRestart')}</p>
      <div className="roy-cli-version-actions"><button type="button" disabled={!enabled || !writable || Boolean(view.busy)} onClick={() => run('upgrade', data.intent)}>{t('cliVersionConfirmUpgrade', { target: data.intent.target })}</button>
        <button type="button" onClick={cancel}>{t('cliVersionNotNow')}</button></div>
    </div> : null}
  </section>
}
