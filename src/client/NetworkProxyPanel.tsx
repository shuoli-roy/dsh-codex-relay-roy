import type { CodexCardFace, CodexCardState } from './codex-card-controller.ts'
import { PROXY_MODES, normalizeProxyUrl, sameNetwork, transportReachable, type NetworkSelection } from './network-proxy.ts'
import type { CodexLocaleKey } from './locales.ts'
import card from './CodexCard.module.css.classes.json'
import css from './NetworkProxyPanel.module.css.classes.json'

type Props = {
  state: CodexCardState['network']
  actions: Pick<CodexCardFace, 'editNetworkMode' | 'editNetworkUrl' | 'probeNetwork' | 'detectNetwork' | 'useNetworkProxy' |
    'saveNetwork' | 'discardNetwork' | 'restoreNetworkInheritance' | 'cancelNetwork'>
  t: (key: CodexLocaleKey, params?: Record<string, unknown>) => string
}
const modeKeys = { inherit: 'networkModeInherit', direct: 'networkModeDirect', proxy: 'networkModeProxy' } as const
const resultKeys = {
  reachable: 'networkReachable', 'upstream-authentication-required': 'networkUpstreamAuth',
  'proxy-authentication-required': 'networkProxyAuth', 'dns-failure': 'networkDnsFailure',
  'connection-refused': 'networkConnectionRefused', timeout: 'networkTimeout', 'tls-failure': 'networkTlsFailure',
  'connect-failure': 'networkConnectFailure', invalid: 'networkInvalid',
} as const

/** Feature-owned controls only; no authentication, composer, or native message state. */
export function NetworkProxyPanel({ state, actions, t }: Props) {
  const disabled = !state.enabled
  const selection = (value: NetworkSelection | null) => value
    ? <>{t(modeKeys[value.mode])}{value.url ? <> · <code>{value.url}</code></> : null}</>
    : t('networkUnknown')
  const origin = normalizeProxyUrl(state.url)
  return <section className={`${card.legacySection} ${css.section}`} aria-label={t('networkTitle')}>
    <h3 className={card.sectionTitle}>{t('networkTitle')}</h3>
    <p className={card.hint}>{t('networkDescription')}</p>
    <dl className={css.summary}>
      <div><dt>{t('networkApplied')}</dt><dd>{selection(state.applied)}</dd></div>
      <div><dt>{t('networkSaved')}</dt><dd>{selection(state.saved)}</dd></div>
    </dl>
    {!state.pending && !sameNetwork(state.saved, state.applied) ? <p className={card.hint} role="status">{t('networkAwaitingApply')}</p> : null}
    {state.pending ? <p className={card.hint} role="status">{t('networkRuntimePending')}</p> : null}
    {!state.enabled && !state.saving && !state.pending ? <p className={card.hint} role="status">{t('networkDisabled')}</p> : null}
    <div className={card.field}>
      <label className={card.label} htmlFor="relay-codex-network-mode">{t('networkMode')}</label>
      <select className={card.select} id="relay-codex-network-mode" value={state.mode} disabled={disabled}
        onChange={event => actions.editNetworkMode(event.target.value as typeof state.mode)}>
        {PROXY_MODES.map(mode => <option key={mode} value={mode}>{t(modeKeys[mode])}</option>)}
      </select>
    </div>
    <div className={card.field}>
      <label className={card.label} htmlFor="relay-codex-network-url">{t('networkAddress')}</label>
      <input className={card.input} id="relay-codex-network-url" type="text" spellCheck={false} autoComplete="off"
        value={state.url} disabled={disabled} aria-invalid={state.invalid}
        onChange={event => actions.editNetworkUrl(event.target.value)} />
    </div>
    <p className={state.invalid ? card.error : card.hint} role={state.invalid ? 'alert' : undefined}>
      {t(state.invalid ? 'networkInvalid' : 'networkAddressHint')}
    </p>
    <div className={css.actions}>
      <button className={css.secondary} type="button" disabled={disabled || state.invalid || Boolean(state.busy)}
        onClick={actions.probeNetwork}>{t(state.busy === 'probe' ? 'networkTesting' : 'networkTest')}</button>
      <button className={css.secondary} type="button" disabled={disabled || Boolean(state.busy)}
        onClick={actions.detectNetwork}>{t(state.busy === 'detect' ? 'networkDetecting' : 'networkDetect')}</button>
      {state.busy ? <button className={card.reset} type="button" onClick={actions.cancelNetwork}>{t('cancel')}</button> : null}
    </div>
    <p className={card.hint}>{t('networkDetectionHint')}</p>
    {state.error ? <p className={card.error} role="alert">{t(state.error === 'save' ? 'networkSaveFailed' :
      state.error === 'invalid-response' ? 'networkInvalidResponse' : state.error === 'request' ? 'networkRequestFailed' : state.error)}</p> : null}
    {state.results.length ? <ul className={css.results} aria-label={t('networkResults')}>
      {state.results.map(result => {
        const reachable = transportReachable(result)
        const selected = state.mode === 'proxy' && result.proxyUrl === origin
        return <li key={`${result.mode}:${result.proxyUrl}`} className={css.result}>
          <div className={css.resultText}>
            <code>{result.proxyUrl ?? t(modeKeys[result.mode])}</code>
            <p className={reachable ? card.hint : card.error} role="status">
              {t(resultKeys[result.classification])}{result.status ? <> · {t('networkHttpStatus', { status: result.status })}</> : null}
            </p>
          </div>
          {result.mode === 'proxy' && result.proxyUrl ? <button className={card.save} type="button"
            disabled={disabled || Boolean(state.busy) || !reachable}
            onClick={() => actions.useNetworkProxy(result.proxyUrl!)}>{t(selected ? 'networkSelectedProxy' : 'networkUseProxy')}</button> : null}
        </li>
      })}
    </ul> : null}
    {state.mode === 'proxy' ? <p className={card.hint}>{t('networkTestRequired')}</p> : null}
    {state.dirty ? <p className={card.hint} role="status">{t('networkUnsaved')}</p> : null}
    <div className={card.footer}>
      <button className={card.reset} type="button" disabled={disabled || state.mode === 'inherit'}
        onClick={actions.restoreNetworkInheritance}>{t('networkRestoreInheritance')}</button>
      <button className={card.discard} type="button" disabled={!state.dirty || state.saving}
        onClick={actions.discardNetwork}>{t('runtimeDiscard')}</button>
      <button className={card.save} type="button" disabled={!state.canSave}
        onClick={actions.saveNetwork}>{t(state.saving ? 'runtimeSaving' : 'runtimeSave')}</button>
    </div>
  </section>
}
