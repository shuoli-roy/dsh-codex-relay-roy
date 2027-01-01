import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { WorkspaceImportPanel } from './WorkspaceImportAction.tsx'
import type { WorkspaceImportController } from './workspace-import-controller.ts'
import { RelaySettingsStyles } from './RelaySettingsStyles.tsx'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type { CodexCardFace, WslField } from './codex-card-controller.ts'
import { CodexRelayLogin } from './CodexRelayLogin.tsx'
import { CodexAccountProfiles } from './CodexAccountProfiles.tsx'
import { NetworkProxyPanel } from './NetworkProxyPanel.tsx'
import { CliVersionPanel } from './CliVersionPanel.tsx'
import css from './CodexCard.module.css.classes.json'

// Same page component serves `plugins.bundle.config` (key dsh-codex-relay) and
// `plugins.row.config` (key dsh-codex-relay#relay-codex-host); both slots pass
// PluginConfigViewProps, so the bundle slot's owner type covers both.
export type CodexCardProps = PropsRuntime<'plugins.bundle.config'>
  & PropsLocale<'relay.codex'>
  & InjectFace<CodexCardFace & { workspaceImport: WorkspaceImportController }>

const noImport = () => false
const noSubscribe = () => () => {}

export function CodexCard(props: CodexCardProps) {
  const { t } = props
  const state = props.useCodexCard(snapshot => snapshot)
  const [tab, setTab] = useState<'account' | 'models' | 'network' | 'connection' | 'import'>('account')
  const flow = props.workspaceImport
  const importBusy = useSyncExternalStore(flow?.subscribe ?? noSubscribe, flow?.isImportBusy ?? noImport, noImport)
  const tabsRef = useRef<HTMLDivElement>(null)
  const [profileDirty, setProfileDirty] = useState(false)
  const [setup, setSetup] = useState(false)
  const [cliUpgrading, setCliUpgrading] = useState(false)
  // Keep the result accessible when installation settles on another tab, but
  // don't start a CLI check before the user first opens Connection.
  const [maintenanceStarted, setMaintenanceStarted] = useState(false)
  const cliUpgradeOwners = useRef(new Set<object>())
  const trackCliUpgrade = (busy: boolean, owner: object): void => {
    flow?.setUpgradeBusy(busy, owner)
    if (busy) { setMaintenanceStarted(true); cliUpgradeOwners.current.add(owner) }
    else cliUpgradeOwners.current.delete(owner)
    setCliUpgrading(cliUpgradeOwners.current.size > 0)
  }
  useEffect(() => {
    if (state.available) props.loadCli()
    return () => props.pauseRuntimeChecks()
    // The slot owns one persistent controller; only visibility starts/stops observation.
  }, [state.available])
  if (!state.available) return <div data-roy-relay-settings=""><RelaySettingsStyles /><p className={css.hint} role="status">
    {t(state.settingsStatus === 'loading' ? 'runtimeSettingsLoading' : 'runtimeSettingsUnavailable')}
  </p></div>
  // Saving inactive profiles preserves the legacy runtime. Named state-domain
  // mode starts only after the user explicitly selects one profile.
  const profileMode = state.activeProfile !== null
  const activeProfileSettled = state.runtimeApplied && !state.profileActiveChanging
  const disabled = !state.writable || state.saving || state.profilesSaving || state.cliSaving || state.network?.saving || state.loginPending || cliUpgrading || importBusy
  const cliDisabled = disabled || state.modelsRefreshing || state.cliLoading || (!profileMode && !state.wslSelected) || !activeProfileSettled || state.dirty
  const selectedModel = state.cli?.models.find(model => model.id === state.cliValues.model)
  const api = state.cli?.apiCatalog
  const apiFailure = state.modelsRefreshErrorCode === 'CODEX_CLI_API_DENIED' ? 'cliApiDenied'
    : state.modelsRefreshErrorCode === 'CODEX_CLI_API_LIMIT' ? 'cliApiLimit'
    : ['CODEX_CLI_API_PROFILE', 'CODEX_CLI_MODELS_ACCOUNT_REQUIRED'].includes(state.modelsRefreshErrorCode ?? '') ? 'cliApiProfile'
    : ['CODEX_CLI_API_NETWORK', 'CODEX_CLI_API_PROXY'].includes(state.modelsRefreshErrorCode ?? '') ? 'cliApiNetwork' : 'cliApiFailed'
  const profileT = (key: string, params?: Record<string, unknown>) => t(key as never, params)
  const fetchModelsButton = () => <button type="button" className={css.save} disabled={cliDisabled}
    title={t('cliFetchModelsHint')} aria-label={t('cliFetchModelsHint')}
    onClick={props.refreshModels}>{t(state.modelsRefreshing ? 'cliFetchingModels' : 'cliFetchModels')}</button>
  const field = (key: WslField) => <div className={css.field} key={key}>
    <label className={css.label} htmlFor={`relay-codex-${key}`}>{t(key)}</label>
    <input id={`relay-codex-${key}`} className={css.input} value={state[key]} disabled={disabled || state.cliDirty}
      onChange={event => props.editWsl(key, event.target.value)} />
  </div>
  const tabs = [
    { id: 'account', label: t('studioAccount'), summary: state.loginPending ? t('studioSigningIn') : t('studioAccountSummary'), dirty: profileDirty },
    { id: 'models', label: t('studioModels'), summary: state.cliLoading ? t('studioLoading') : state.cliValues.model || t('cliSettingsDefault'), dirty: state.cliDirty },
    { id: 'network', label: t('studioNetwork'), summary: state.network?.applied ? t(state.network.applied.mode === 'direct' ? 'networkModeDirect' : state.network.applied.mode === 'proxy' ? 'networkModeProxy' : 'networkModeInherit') : t('networkUnknown'), dirty: state.network?.dirty },
    { id: 'connection', label: t('studioConnection'), summary: cliUpgrading ? t('cliVersionInProgress') : state.activeProfile?.name || state.wslDistribution || t('runtimeAuto'), dirty: state.dirty },
    { id: 'import', label: t('studioImport'), summary: t(importBusy ? 'importImporting' : 'studioImportSummary'), dirty: false },
  ] as const
  const switchBlocked = disabled || profileDirty || state.profileMutationsDisabled
  const choose = (id: string) => { setSetup(false); props.activateProfile(id) }
  return <div className={css.card} data-roy-relay-settings="" data-ui-revision="0.4.0">
    <RelaySettingsStyles />
    <div className="roy-relay-tabs" role="tablist" aria-label={t('runtimeTitle')} ref={tabsRef} onKeyDown={event => {
      const buttons = Array.from(tabsRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? [])
      const current = buttons.indexOf(event.target as HTMLButtonElement)
      if (current < 0) return
      const next = event.key === 'ArrowRight' ? (current + 1) % buttons.length
        : event.key === 'ArrowLeft' ? (current + buttons.length - 1) % buttons.length
          : event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : -1
      if (next < 0) return
      event.preventDefault()
      buttons[next].focus()
      setTab(tabs[next].id)
    }}>
      {tabs.map(item => <button type="button" role="tab" key={item.id} id={`roy-relay-tab-${item.id}`}
        aria-controls={`roy-relay-panel-${item.id}`} aria-selected={tab === item.id} tabIndex={tab === item.id ? 0 : -1}
        className="roy-relay-tab" onClick={() => setTab(item.id)}>
        <span className="roy-relay-tab-title">{item.label}{item.dirty ? <span className={css.badge}>{t('runtimeUnsaved')}</span> : null}</span>
        <span className="roy-relay-tab-summary" title={item.summary}>{item.summary}</span>
      </button>)}
    </div>
    <div className={css.body}>
      {!state.writable ? <p className={css.readOnly}>{t('runtimeReadOnly')}</p> : null}
      {state.loginPending ? <p className={css.hint} role="status">{t('accountProfilesLoginPending')}</p> : null}
      {state.profileActiveChanging ? <p className={css.hint} role="status">{t('authSwitching')}</p>
        : !activeProfileSettled && (profileMode || state.wslSelected) ? <div className={css.badges}>
        <p className={css.hint} role="status">{t(state.runtimeFailed ? 'runtimeApplyFailed' : 'runtimeAwaitingApply')}</p>
        <button type="button" className={css.reset} disabled={state.runtimeChecking || state.saving || state.profilesSaving}
          onClick={props.checkRuntime}>{t('retry')}</button>
      </div> : null}
      {state.profileFailure ? <p className={css.error} role="alert">
        {state.profileFailure !== 'runtimeSaveFailed' ? `${t('authSwitchNotSubmitted')} ` : null}{t(state.profileFailure)}
      </p> : null}
      <div className="roy-relay-panel" role="tabpanel" tabIndex={0} id="roy-relay-panel-account" aria-labelledby="roy-relay-tab-account" hidden={tab !== 'account'}>
      <div role="group" aria-label={t('authMode')} className="roy-modes">
        <button type="button" aria-pressed={!state.apiSelected} disabled={switchBlocked || !state.apiSelected}
          onClick={() => choose(state.subscriptionProfileId)}>{t('authModeSubscription')}</button>
        <button type="button" aria-pressed={!!state.apiSelected} disabled={switchBlocked || !!state.apiSelected}
          onClick={() => state.apiProfileId ? choose(state.apiProfileId) : setSetup(!setup)}>{t('authModeApi')}</button>
      </div>
      <p className={css.hint}>{t('authModeHint')} {state.apiSelected && <strong>{t('authTarget')}{state.profiles.find(profile => profile.id === state.subscriptionProfileId)?.name ?? t('authDefault')}</strong>}</p>
      {setup && !state.apiProfileId && <div className={css.advanced} role="status">
        <h3 className={css.sectionTitle}>{t('authApiSetup')}</h3>
        {state.profiles.some(item => item.wslCodexHome.endsWith('/.codex-relay-api')) ? <p>{t('authChooseApi')}</p> : <>
          <p className={css.hint}>{t('authApiCreate')}</p>
          <code>mkdir -m 700 -- "$HOME/.codex-relay-api" &amp;&amp; realpath "$HOME/.codex-relay-api"</code>
          <p className={css.hint}>{t('authApiSelect')}</p>
        </>}
      </div>}
      {activeProfileSettled ? <CodexRelayLogin
        key={state.runtimeIdentity ?? state.activeProfileId}
        accountRpc={props.accountRpc}
        visibleFailure={state.profileFailure}
        onStatusRetry={props.clearSwitchCheck}
        keyPanel={tab === 'account' && state.apiSelected && state.appliedProfileId === state.activeProfileId && !profileDirty && !state.cliSaving && !state.modelsRefreshing && !state.profilesSaving}
        writable={state.writable}
        enabled={activeProfileSettled && (!profileMode ? state.wslSelected : Boolean(state.activeProfile)) && !state.dirty && !state.saving && !state.network?.saving && !state.profileActiveChanging && !cliUpgrading && !importBusy}
        onLoginPendingChange={props.setLoginPending}
        t={t}
      /> : null}
        {!activeProfileSettled && !state.profileActiveChanging ? <p className={css.hint} role="status">{t('studioConnectionRequired')}</p> : null}
      <CodexAccountProfiles
        profiles={state.profiles}
        activeId={state.activeProfileId}
        appliedId={state.runtimeApplied ? state.appliedProfileId : ''}
        current={{
          wslDistribution: state.wslDistribution,
          wslCodexExecutable: state.wslCodexExecutable,
          wslCodexHome: state.wslCodexHome,
          wslDefaultCwd: state.wslDefaultCwd,
        }}
        disabled={state.profileMutationsDisabled || cliUpgrading || importBusy}
        writable={state.writable}
        t={profileT}
        onSave={props.saveProfile}
        onActivate={props.activateProfile}
        onRemove={props.removeProfile}
        onDirtyChange={setProfileDirty}
      />
      </div>
      <div className="roy-relay-panel" role="tabpanel" tabIndex={0} id="roy-relay-panel-models" aria-labelledby="roy-relay-tab-models" hidden={tab !== 'models'}>
      {activeProfileSettled ? <section className={css.cliSection} aria-label={t('cliSettingsTitle')}>
        <h3 className={css.sectionTitle}>{t('cliSettingsTitle')}</h3>
        {state.dirty ? <p className={css.hint} role="status">{t('studioResolveConnectionDraft')}</p> : null}
        {!state.cli ? fetchModelsButton() : null}
        {state.cli?.apiProfile && state.modelsRefreshStatus !== 'failed' && !state.modelsRefreshing ? <p className={css.hint} role="status">
          {api ? <>{t('cliApiOnline', { total: api.total, native: api.native, count: state.cli.models.length })}
            {' '}<time dateTime={new Date(api.checkedAt).toISOString()}>{new Date(api.checkedAt).toLocaleString()}</time>
            {!state.cli.models.length && <> {t('cliApiNoMatch')}</>}</> : t('cliApiLocal')}
        </p> : null}
        {(state.modelsRefreshStatus === 'failed' || !state.cli?.apiProfile && state.modelsRefreshStatus !== 'idle') ? <p className={state.modelsRefreshStatus === 'failed' ? css.error : css.hint}
          role={state.modelsRefreshStatus === 'failed' ? 'alert' : 'status'}>
          {t(state.modelsRefreshStatus === 'failed' ? (state.cli?.apiProfile || state.modelsRefreshErrorCode?.startsWith('CODEX_CLI_API_') ? apiFailure : 'cliModelFetchFailed') :
            state.modelsRefreshSource === 'native-cache' ? 'cliModelCatalogCached' :
            state.modelsRefreshStatus === 'empty' ? 'cliModelCatalogEmpty' :
            state.modelsRefreshSource === 'native-updated' ? 'cliModelCatalogFresh' : 'cliModelCatalogUpdated',
            { count: state.cli?.models.length ?? 0 })}
          {state.modelsRefreshStatus === 'failed' && state.modelsRefreshErrorCode
            ? <> <code>{state.modelsRefreshErrorCode}</code></> : null}
        </p> : null}
        {state.cli ? <p className={css.hint} title={state.cli.runtime.executable ?? ''}>
          {t('cliSettingsDetected', {
            distribution: state.cli.runtime.distribution ?? 'WSL',
            version: state.cli.runtime.version ?? 'Codex CLI',
          })}
          {state.cli.runtime.executable ? <code className={css.resolvedPath}>{state.cli.runtime.executable}</code> : null}
        </p> : null}
        {state.cliLoading ? <p className={css.hint} role="status">{t('cliSettingsLoading')}</p> : null}
        {state.cliFailed ? <p className={css.error} role="alert">{t('cliSettingsFailed')}
          {state.cliRequestError?.code ? <> <code>{state.cliRequestError.code}</code></> : null}
        </p> : null}
        {!state.cli && !state.cliLoading ? <div className={css.badges}>
          <p className={css.hint}>{t('cliSettingsUnavailable')}</p>
          <button type="button" className={css.reset} disabled={state.saving} onClick={props.loadCli}>{t('retry')}</button>
        </div> : null}
        {state.cli ? <>
          <div className={css.cliGrid}>
            <div className={css.field}>
              <label className={css.label} htmlFor="relay-codex-cli-model">{t('cliSettingsModel')}</label>
              <select id="relay-codex-cli-model" className={css.select} value={state.cliValues.model} disabled={cliDisabled}
                onChange={event => props.editCli('model', event.target.value)}>
                <option value="" disabled>{t('cliSettingsDefault')}</option>
                {!state.cli.models.some(model => model.id === state.cliValues.model) && state.cliValues.model
                  ? <option value={state.cliValues.model} disabled>{state.cliValues.model}</option> : null}
                {state.cli.models.map(model => <option key={model.id} value={model.id}>{model.name}</option>)}
              </select>
            </div>
            <div className={css.field}>
              <label className={css.label} htmlFor="relay-codex-cli-effort">{t('cliSettingsEffort')}</label>
              <select id="relay-codex-cli-effort" className={css.select} value={state.cliValues.effort} disabled={cliDisabled || !selectedModel}
                onChange={event => props.editCli('effort', event.target.value)}>
                <option value="">{t('cliSettingsDefault')}</option>
                {state.cliValues.effort && !selectedModel?.reasoningEfforts.includes(state.cliValues.effort)
                  ? <option value={state.cliValues.effort} disabled>{state.cliValues.effort}</option> : null}
                {selectedModel?.reasoningEfforts.map(effort => <option key={effort} value={effort}>{effort}</option>)}
              </select>
              {state.cli.apiProfile && selectedModel && state.cliValues.effort && !selectedModel.reasoningEfforts.includes(state.cliValues.effort)
                ? <p className={css.error} role="alert">{t('cliApiEffortInvalid')}</p> : null}
            </div>
            <div className={css.field}>
              <label className={css.label} htmlFor="relay-codex-cli-tier">{t('cliSettingsTier')}</label>
              <select id="relay-codex-cli-tier" className={css.select} value={state.cliValues.serviceTier} disabled={cliDisabled || !selectedModel}
                onChange={event => props.editCli('serviceTier', event.target.value)}>
                <option value="" disabled>{t('cliSettingsDefault')}</option>
                {state.cliValues.serviceTier && state.cliValues.serviceTier !== 'default'
                  && !selectedModel?.serviceTiers.some(tier => tier.id === state.cliValues.serviceTier)
                  ? <option value={state.cliValues.serviceTier} disabled>{state.cliValues.serviceTier}</option> : null}
                <option value="default">{t('cliSettingsStandard')}</option>
                {selectedModel?.serviceTiers.filter(tier => tier.id === 'priority').map(tier =>
                  <option key={tier.id} value={tier.id}>{tier.name}</option>)}
              </select>
            </div>
          </div>
          {selectedModel && state.cliValues.effort && !selectedModel.reasoningEfforts.includes(state.cliValues.effort)
            ? <p role="status" className={css.hint}>{t('cliEffortUnsupported')}</p> : null}
          <div data-roy-model-picker-actions="" className={css.badges} style={{padding:'0 0 12px'}}>
            {fetchModelsButton()}
          </div>
          <div className={css.contextBlock}>
            <h4 className={css.contextTitle}>{t('cliContextTitle')}</h4>
            <div className={css.contextGrid}>
              <div className={css.field}>
                <label className={css.label} htmlFor="relay-codex-context-window">{t('cliContextWindow')}</label>
                <input id="relay-codex-context-window" className={css.input} type="text" inputMode="numeric"
                  placeholder={t('cliContextInherited')} value={state.contextValues.contextWindow}
                  aria-invalid={state.contextInvalid} disabled={cliDisabled}
                  onChange={event => props.editContext('contextWindow', event.target.value)} />
              </div>
              <div className={css.field}>
                <label className={css.label} htmlFor="relay-codex-auto-compact-limit">{t('cliAutoCompactLimit')}</label>
                <input id="relay-codex-auto-compact-limit" className={css.input} type="text" inputMode="numeric"
                  placeholder={t('cliContextInherited')} value={state.contextValues.autoCompactTokenLimit}
                  aria-invalid={state.contextInvalid} disabled={cliDisabled}
                  onChange={event => props.editContext('autoCompactTokenLimit', event.target.value)} />
              </div>
              <div className={css.field}>
                <label className={css.label} htmlFor="relay-codex-auto-compact-scope">{t('cliAutoCompactScope')}</label>
                <select id="relay-codex-auto-compact-scope" className={css.select} value={state.contextValues.autoCompactScope}
                  disabled={cliDisabled} onChange={event => props.editContext('autoCompactScope', event.target.value)}>
                  <option value="">{t('cliContextInherited')}</option>
                  <option value="total">{t('cliAutoCompactTotal')}</option>
                  <option value="body_after_prefix">{t('cliAutoCompactBodyAfterPrefix')}</option>
                </select>
              </div>
            </div>
            {state.contextInvalid ? <p className={css.error} role="alert">{t('cliContextInvalid')}</p> : null}
            <p className={css.hint}>{t('cliContextHint')}</p>
          </div>
          <p className={css.hint}>{t('cliSettingsOverrideHint')}</p>
          <div className={css.footer}>
            <button type="button" className={css.discard} disabled={!state.cliDirty || state.cliSaving} onClick={props.discardCli}>{t('runtimeDiscard')}</button>
            <button type="button" className={css.save} disabled={cliDisabled || !state.cliDirty || state.cliInvalid} onClick={props.saveCli}>{state.cliSaving ? t('runtimeSaving') : t('cliSettingsSave')}</button>
          </div>
        </> : null}
      </section> : null}
        {!activeProfileSettled && !state.profileActiveChanging ? <p className={css.hint} role="status">{t('studioConnectionRequired')}</p> : null}
      </div>
      <div className="roy-relay-panel" role="tabpanel" tabIndex={0} id="roy-relay-panel-network" aria-labelledby="roy-relay-tab-network" hidden={tab !== 'network'}>
      {state.network ? <NetworkProxyPanel state={importBusy || cliUpgrading ? { ...state.network, enabled: false, canSave: false } : state.network} actions={props} t={profileT} /> : null}
        {!state.network ? <p className={css.hint} role="status">{t('networkUnknown')}</p> : null}
      </div>
      <div className="roy-relay-panel" role="tabpanel" tabIndex={0} id="roy-relay-panel-connection" aria-labelledby="roy-relay-tab-connection" hidden={tab !== 'connection'}>
      <section className={css.legacySection} aria-label={t('wslConnectionTitle')}>
        <h3 className={css.sectionTitle}>{t('wslConnectionTitle')}</h3>
        {state.cliDirty ? <p className={css.hint} role="status">{t('studioResolveModelDraft')}</p> : null}
        {!state.wslSelected ? <p className={css.hint} role="status">{t('wslNotSelected')}</p> : null}
        <div className={css.grid}>{field('wslDistribution')}{field('wslCodexExecutable')}</div>
        <p className={css.hint}>{t('wslDiscoveryNote')}</p>
        <details className={css.advanced}>
          <summary>{t('wslAdvanced')}</summary>
          <div className={css.grid}>{field('wslCodexHome')}{field('wslDefaultCwd')}</div>
        </details>
        {state.invalid ? <p className={css.error} role="alert">{t('runtimeWslInvalid')}</p> : null}
        <p className={css.hint}>{t('runtimeRestartHint')}</p>
        <div className={css.footer}>
          {state.overridden ? <button type="button" className={css.reset} disabled={disabled || state.cliDirty} onClick={props.reset}>{t('runtimeReset')}</button> : null}
          {state.saveFailure ? <p className={css.failed} role="alert">{t(state.saveFailure)}</p> : null}
          <button type="button" className={css.discard} disabled={!state.dirty || disabled} onClick={props.discard}>{t('runtimeDiscard')}</button>
          <button type="button" className={css.save} disabled={!state.dirty || state.invalid || disabled || state.cliDirty} onClick={props.save}>{state.saving ? t('runtimeSaving') : t('runtimeSave')}</button>
        </div>
      </section>
      {tab === 'connection' || maintenanceStarted ? <CliVersionPanel rpc={props.accountRpc}
        contextKey={JSON.stringify([state.activeProfileId, state.activeProfile, state.runtimeIdentity, state.wslDistribution, state.wslCodexExecutable, state.wslCodexHome, state.wslDefaultCwd])}
        enabled={activeProfileSettled && !state.modelsRefreshing && !importBusy && !state.dirty && !state.saving && !state.profilesSaving && !state.profileActiveChanging && !state.loginPending && !state.cliSaving && !state.network?.saving}
        writable={state.writable} onUpgradeBusy={trackCliUpgrade} t={profileT} /> : null}
      </div>
      <div className="roy-relay-panel" role="tabpanel" tabIndex={0} id="roy-relay-panel-import" aria-labelledby="roy-relay-tab-import" hidden={tab !== 'import'}>
        {tab === 'import' && (flow ? <WorkspaceImportPanel controller={flow} t={t} /> : <p className={css.hint} role="status">{t('importUnavailable')}</p>)}
      </div>
    </div>
  </div>
}
