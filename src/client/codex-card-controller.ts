import { createSnapshotStore, type SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client'
import { AccountFailure, callAccountRpc, type AccountFailureKey, type CodexAccountRpc } from './account-rpc.ts'
import { DEFAULT_PROXY_URL, NETWORK_RPC_CHANNEL, decodeNetworkDTO, isProxyMode, networkSelection, normalizeProxyUrl,
  sameNetwork, transportReachable, type NetworkResult, type NetworkSelection, type ProxyMode } from './network-proxy.ts'

/** Host settings are keyed by the composed entry id, not its package name. */
export const CODEX_SETTINGS_NAMESPACE = 'relay-codex-host'
export interface WslAccountProfile {
  id: string
  name: string
  wslDistribution: string
  wslCodexExecutable: string
  wslCodexHome: string
  wslDefaultCwd: string
}
export type WslAccountProfileInput = Omit<WslAccountProfile, 'id'> & { id?: string }
export type SaveProfileError = 'blocked' | 'invalid' | 'limit' | 'duplicate-name' | 'duplicate-location' | 'save-failed' | 'disposed'
export type SaveProfileResult = { ok: true; id: string } | { ok: false; error: SaveProfileError }
export interface CodexSettings {
  codexCommand?: string
  wslDistribution?: string
  wslCodexExecutable?: string
  wslCodexHome?: string
  wslDefaultCwd?: string
  wslAccountProfiles?: WslAccountProfile[]
  wslActiveAccountProfileId?: string
  wslSubscriptionProfileId?: string
  wslApiProfileId?: string
  /** Global to the current Linux runtime, never part of an account-profile item. */
  wslProxyMode?: ProxyMode
  wslProxyUrl?: string
}
// This only chooses a profile, never authorizes a key action. WSL must still
// prove the exact private root, native installation and connected account.
function isApi(profile?: WslAccountProfile | null) {
  return !!profile?.wslCodexHome.endsWith('/.codex-relay-api')
}

function modeTargets(settings: CodexSettings | undefined, profiles: WslAccountProfile[], active: WslAccountProfile | null) {
  const apiSelected = isApi(active)
  const available = profiles.filter(isApi)
  const remembered = available.find(profile => profile.id === settings?.wslApiProfileId)
  const subscription = profiles.find(profile => !isApi(profile) && profile.id === settings?.wslSubscriptionProfileId)
  return {
    apiSelected,
    apiProfileId: (apiSelected ? active : remembered ?? (available.length === 1 ? available[0] : null))?.id ?? '',
    subscriptionProfileId: (apiSelected ? subscription : active)?.id ?? '',
  }
}

function selectionOps(state: CodexCardState, target?: WslAccountProfile) {
  const op = (key: string, value: string) => ({ op: 'set' as const, path: [key], value })
  const ops = [op('wslActiveAccountProfileId', target?.id ?? '')]
  if (isApi(target) || state.apiSelected) {
    // Persist both sides atomically, including an explicit default id. Never
    // infer the subscription from list order or overwrite the default paths.
    const apiId = isApi(target) ? target!.id : state.activeProfileId
    const subId = isApi(target) ? state.subscriptionProfileId : target?.id ?? ''
    ops.push(op('wslSubscriptionProfileId', subId === apiId ? '' : subId), op('wslApiProfileId', apiId))
  }
  return ops
}

const commandOf = (value?: CodexSettings) => value?.codexCommand?.trim().toLowerCase() || 'wsl'
export const WSL_FIELDS = ['wslDistribution', 'wslCodexExecutable', 'wslCodexHome', 'wslDefaultCwd'] as const
export type WslField = typeof WSL_FIELDS[number]
export type CliField = 'model' | 'effort' | 'serviceTier'
export type ContextField = 'contextWindow' | 'autoCompactTokenLimit' | 'autoCompactScope'
export type AutoCompactScope = 'total' | 'body_after_prefix'
const CONTEXT_FIELDS = ['contextWindow', 'autoCompactTokenLimit', 'autoCompactScope'] as const
const CLI_FIELDS = ['model', 'effort', 'serviceTier'] as const
const MAX_ACCOUNT_PROFILES = 12
export interface CliModel {
  id: string
  name: string
  reasoningEfforts: string[]
  defaultReasoningEffort: string | null
  serviceTiers: Array<{ id: string; name: string }>
}
export interface CliSettings {
  available: true
  runtime: { distribution: string | null; version: string | null; executable: string | null; linuxHome: string | null; codexHome: string | null }
  config: Record<CliField, string | null> & {
    contextWindow: number | null
    autoCompactTokenLimit: number | null
    autoCompactScope: AutoCompactScope | null
  }
  models: CliModel[]
  apiProfile?: boolean
  apiCatalog?: { total: number; native: number; checkedAt: number }
  catalogRefresh?: 'native-updated' | 'native-cache' | 'api-online'
}
export interface CodexCardState extends Record<WslField, string> {
  available: boolean
  settingsStatus: 'loading' | 'unavailable' | 'ready'
  writable: boolean
  dirty: boolean
  invalid: boolean
  saving: boolean
  failed: boolean
  saveFailure: AccountFailureKey | 'runtimeSaveFailed' | null
  wslSelected: boolean
  overridden: boolean
  profiles: WslAccountProfile[]
  apiSelected: boolean
  subscriptionProfileId: string
  apiProfileId: string
  activeProfileId: string
  activeProfile: WslAccountProfile | null
  profilesSaving: boolean
  profileActiveChanging: boolean
  /** Selected settings are not an acknowledgment from the running app-server. */
  runtimeApplied: boolean
  runtimeIdentity: string | null
  runtimeChecking: boolean
  runtimeFailed: boolean
  appliedProfileId: string
  loginPending: boolean
  profilesFailed: boolean
  switchBusy: boolean
  profileFailure: AccountFailureKey | 'runtimeSaveFailed' | null
  profileMutationsDisabled: boolean
  cli: CliSettings | null
  cliValues: Record<CliField, string>
  contextValues: Record<ContextField, string>
  contextInvalid: boolean
  modelsRefreshing: boolean
  modelsRefreshStatus: 'idle' | 'ready' | 'empty' | 'failed'
  modelsRefreshSource?: CliSettings['catalogRefresh']
  modelsRefreshErrorCode: string | null
  cliLoading: boolean
  cliSaving: boolean
  cliFailed: boolean
  /** Safe, transient diagnostic hook; no native messages, payloads or paths. */
  cliRequestError: { operation: 'read' | 'refreshModels' | 'write'; code: string } | null
  cliDirty: boolean
  cliInvalid: boolean
  network: {
    mode: ProxyMode
    url: string
    saved: NetworkSelection | null
    applied: NetworkSelection | null
    pending: boolean
    dirty: boolean
    invalid: boolean
    enabled: boolean
    busy: 'probe' | 'detect' | null
    saving: boolean
    error: 'request' | 'invalid-response' | 'save' | AccountFailureKey | null
    results: NetworkResult[]
    canSave: boolean
  }
}
export interface CodexCardFace {
  accountRpc: CodexAccountRpc
  hooks: { codexCard: SnapshotStore<CodexCardState> }
  editWsl: (field: WslField, value: string) => void
  reset: () => void
  save: () => void
  discard: () => void
  saveProfile: (profile: WslAccountProfileInput, activate: boolean) => Promise<SaveProfileResult>
  activateProfile: (id: string) => void
  removeProfile: (id: string) => void
  refreshModels: () => void
  loadCli: () => void
  checkRuntime: () => void
  pauseRuntimeChecks: () => void
  clearSwitchCheck: () => void
  setLoginPending: (pending: boolean) => void
  editCli: (field: CliField, value: string) => void
  editContext: (field: ContextField, value: string) => void
  saveCli: () => void
  discardCli: () => void
  editNetworkMode: (mode: ProxyMode) => void
  editNetworkUrl: (url: string) => void
  probeNetwork: () => void
  detectNetwork: () => void
  useNetworkProxy: (url: string) => void
  saveNetwork: () => void
  discardNetwork: () => void
  restoreNetworkInheritance: () => void
  cancelNetwork: () => void
}
const CLI_URL = '/api/relay/codex/cli-settings'
const CLI_RPC_CHANNEL = '/relay-codex-cli'
// Only this explicit no-injection sentinel permits ordinary Web/isolated-test HTTP.
// A real Connection caller that refuses or throws must never fall back to HTTP.
const UNINJECTED_ACCOUNT_RPC: CodexAccountRpc = {
  call: async () => ({ ok: false, error: { code: 'unavailable', message: 'Account service unavailable' } }),
}
const CLI_SAFE_ERROR_CODES = new Set([
  'CODEX_CLI_FORBIDDEN', 'CODEX_CLI_INPUT_INVALID', 'CODEX_CLI_UNAVAILABLE', 'CODEX_CLI_WSL_REQUIRED',
  'CODEX_CLI_WRITE_BUSY', 'CODEX_CLI_WRITE_FAILED', 'CODEX_CLI_OVERRIDDEN', 'CODEX_CLI_RUNTIME_CHANGED',
  'CODEX_CLI_MODELS_ACCOUNT_REQUIRED', 'CODEX_CLI_MODELS_STALE', 'CODEX_CLI_MODELS_UNAVAILABLE',
  'CODEX_CLI_MODELS_MALFORMED', 'CODEX_CLI_MODELS_CURSOR_REPEATED', 'CODEX_CLI_MODELS_PAGE_LIMIT',
  'CODEX_CLI_RPC_FAILED', 'CODEX_CLI_HTTP_FAILED', 'CODEX_CLI_RESPONSE_INVALID',
  'CODEX_CLI_API_NETWORK', 'CODEX_CLI_API_HTTP', 'CODEX_CLI_API_DENIED', 'CODEX_CLI_API_LIMIT',
  'CODEX_CLI_API_PROFILE', 'CODEX_CLI_API_PROXY', 'CODEX_CLI_API_INVALID',
])
function cliRequestFailure(code: unknown, fallback: string): Error & { code: string } {
  return Object.assign(new Error('Codex CLI request failed'), {
    code: typeof code === 'string' && CLI_SAFE_ERROR_CODES.has(code) ? code : fallback,
  })
}

export class CodexCardController {
  private wslDraft: Partial<Record<WslField, string>> = {}
  private resetDraft = false
  private saving = false
  private saveFailure: CodexCardState['saveFailure'] = null
  private profilesSaving = false
  private profileActiveChanging = false
  private profileFailure: CodexCardState['profileFailure'] = null
  private cli: CliSettings | null = null
  private cliDraft: Partial<Record<CliField, string>> = {}
  private contextDraft: Partial<Record<ContextField, string>> = {}
  private modelsRefreshing = false
  private modelsRefreshStatus: CodexCardState['modelsRefreshStatus'] = 'idle'
  private cliLoading = false
  private cliSaving = false
  private cliFailed = false
  private cliRequestError: CodexCardState['cliRequestError'] = null
  private cliGeneration = 0
  private profileFingerprint: string
  private effectiveRuntimeFingerprint: string
  private acknowledgedFingerprint: string | null = null
  private acknowledgedRuntime: { distribution: string; codexHome: string; executable: string; originalSelection: boolean; changedAt: number | null } | null = null
  private networkDraft: { mode?: ProxyMode; url?: string } = {}
  private networkApplied: NetworkSelection | null = null
  private networkPending = false
  private networkBusy: 'probe' | 'detect' | null = null
  private networkSaving = false
  private networkError: CodexCardState['network']['error'] = null
  private networkResults: NetworkResult[] = []
  private networkEvidence: { fingerprint: string; distribution: string; changedAt: number } | null = null
  private networkGeneration = 0
  private networkAbort: AbortController | null = null
  private appliedProfileId = ''
  private runtimeChecking = false
  private runtimeFailed = false
  private runtimeGeneration = 0
  private transitionStartedAt = 0
  private runtimeTimer: ReturnType<typeof setTimeout> | undefined
  private loginPending = false
  private cliRequested = false
  private disposed = false
  private readonly unsubscribe: () => void
  private readonly store: SnapshotStore<CodexCardState>

  constructor(
    private readonly scope: ConfigForm<CodexSettings>,
    private readonly request: typeof fetch = (...args) => fetch(...args),
    private readonly accountRpc: CodexAccountRpc = UNINJECTED_ACCOUNT_RPC,
  ) {
    this.profileFingerprint = this.getProfileFingerprint()
    this.effectiveRuntimeFingerprint = this.getEffectiveRuntimeFingerprint()
    this.store = createSnapshotStore(this.snapshot())
    this.unsubscribe = scope.subscribe(() => {
      const fingerprint = this.getProfileFingerprint()
      if (fingerprint !== this.profileFingerprint) {
        const effective = this.getEffectiveRuntimeFingerprint()
        // A profile-id/metadata change to the same state domain need not restart the Host.
        if (effective === this.effectiveRuntimeFingerprint) this.transitionStartedAt = 0
        const prior = JSON.parse(this.profileFingerprint) as ReturnType<CodexCardController['runtimeTarget']>
        const next = this.runtimeTarget()
        const networkOnly = prior.id === next.id && prior.command === next.command && JSON.stringify(prior.fields) === JSON.stringify(next.fields)
        this.effectiveRuntimeFingerprint = effective
        this.profileFingerprint = fingerprint
        // Proxy changes must not discard unrelated CLI/context drafts.
        this.invalidateRuntime(networkOnly)
      }
      if (scope.getSnapshot().status !== 'ready') this.invalidateRuntime(true)
      this.publish()
      if (this.cliRequested && !this.saving && !this.profilesSaving) this.checkRuntime()
    })
  }

  /** Shared ConfigForm is provider-owned: dispose only our observers and reads. */
  dispose(): void {
    this.disposed = true
    this.unsubscribe()
    this.runtimeGeneration++
    this.cliGeneration++
    this.cancelNetwork()
    clearTimeout(this.runtimeTimer)
  }

  private invalidateRuntime(preserveDrafts = false): void {
    this.clearNetworkEvidence()
    this.networkPending = false
    this.modelsRefreshing = false
    this.modelsRefreshStatus = 'idle'
    this.cliRequestError = null
    this.runtimeGeneration++
    clearTimeout(this.runtimeTimer)
    this.runtimeTimer = undefined
    this.runtimeChecking = false
    this.runtimeFailed = false
    this.acknowledgedFingerprint = null
    this.acknowledgedRuntime = null
    this.appliedProfileId = ''
    if (preserveDrafts) {
      this.cliGeneration++
      this.cliLoading = false
      this.cliFailed = false
    } else this.resetCli()
  }

  private snapshot(): CodexCardState {
    const host = this.scope.getSnapshot()
    const wslSelected = commandOf(host.value) === 'wsl'
    const user = host.user && typeof host.user === 'object' ? host.user : null
    const base = host.base && typeof host.base === 'object' ? host.base as CodexSettings : {}
    const wsl = Object.fromEntries(WSL_FIELDS.map(field => [field,
      this.resetDraft ? base[field] ?? '' : this.wslDraft[field] ?? host.value?.[field] ?? '',
    ])) as Record<WslField, string>
    const profiles = normalizeProfiles(host.value?.wslAccountProfiles)
    const requestedActiveId = normalizeProfileId(host.value?.wslActiveAccountProfileId)
    const activeProfile = profiles.find(profile => profile.id === requestedActiveId) ?? null
    const activeProfileId = activeProfile?.id ?? ''
    const cliValues = Object.fromEntries(CLI_FIELDS.map(field => [field,
      this.cliDraft[field] ?? this.cli?.config[field] ?? '',
    ])) as Record<CliField, string>
    const contextValues = Object.fromEntries(CONTEXT_FIELDS.map(field => [field,
      this.contextDraft[field] ?? String(this.cli?.config[field] ?? ''),
    ])) as Record<ContextField, string>
    const contextWindow = parseTokenCount(contextValues.contextWindow)
    const autoCompactTokenLimit = parseTokenCount(contextValues.autoCompactTokenLimit)
    const autoCompactScope = parseScope(contextValues.autoCompactScope)
    const contextInvalid = contextWindow === undefined || autoCompactTokenLimit === undefined || autoCompactScope === undefined ||
      (contextWindow !== null && autoCompactTokenLimit !== null && autoCompactTokenLimit >= contextWindow)
    const model = this.cli?.models.find(item => item.id === cliValues.model)
    const cliDirty = Object.keys(this.cliDraft).length > 0 || Object.keys(this.contextDraft).length > 0
    const cliInvalid = contextInvalid || (Boolean(cliValues.model) && !model) ||
      (Boolean(cliValues.effort) && !model?.reasoningEfforts.includes(cliValues.effort)) ||
      (Boolean(cliValues.serviceTier) && cliValues.serviceTier !== 'default' &&
        !model?.serviceTiers.some(tier => tier.id === cliValues.serviceTier)) ||
      (this.cliDraft.serviceTier !== undefined && !['default', 'priority'].includes(this.cliDraft.serviceTier))
    const dirty = (!activeProfile && !wslSelected) || this.resetDraft || Object.keys(this.wslDraft).length > 0
    const savedNetwork = networkSelection(host.value?.wslProxyMode, host.value?.wslProxyUrl)
    const mode = this.networkDraft.mode ?? savedNetwork?.mode ?? 'inherit'
    const url = this.networkDraft.url ?? host.value?.wslProxyUrl ?? DEFAULT_PROXY_URL
    const canonicalUrl = normalizeProxyUrl(url)
    const networkDirty = mode !== savedNetwork?.mode || (canonicalUrl ?? url) !== (normalizeProxyUrl(host.value?.wslProxyUrl ?? DEFAULT_PROXY_URL) ?? host.value?.wslProxyUrl)
    const runtimeApplied = host.status === 'ready' && this.acknowledgedFingerprint === this.profileFingerprint
    const networkEnabled = host.status === 'ready' && host.writable && runtimeApplied && this.acknowledgedRuntime?.changedAt !== null &&
      Boolean(this.acknowledgedRuntime) && !this.networkPending && !this.loginPending && !this.saving && !this.profilesSaving &&
      !this.cliSaving && !this.networkSaving && !this.profileActiveChanging
    const networkTested = canonicalUrl !== null && this.hasNetworkEvidence(canonicalUrl)
    return {
      ...wsl,
      available: host.status === 'ready', settingsStatus: host.status, writable: host.writable,
      dirty,
      invalid: !validDistribution(wsl.wslDistribution) || !validLinuxPath(wsl.wslCodexExecutable) ||
        !validLinuxPath(wsl.wslCodexHome) || !validLinuxPath(wsl.wslDefaultCwd),
      saving: this.saving, failed: !!this.saveFailure, saveFailure: this.saveFailure, wslSelected,
      overridden: Boolean(user && WSL_FIELDS.some(field => Object.prototype.hasOwnProperty.call(user, field))),
      profiles, activeProfileId, activeProfile, ...modeTargets(host.value, profiles, activeProfile), profilesSaving: this.profilesSaving,
      profileActiveChanging: this.profileActiveChanging,
      runtimeApplied,
      runtimeIdentity: this.acknowledgedRuntime ? JSON.stringify(this.acknowledgedRuntime) : null,
      runtimeChecking: this.runtimeChecking, runtimeFailed: this.runtimeFailed,
      appliedProfileId: this.appliedProfileId, loginPending: this.loginPending,
      profilesFailed: !!this.profileFailure, switchBusy: this.profileFailure === 'authSwitchBusy', profileFailure: this.profileFailure,
      profileMutationsDisabled: !host.writable || this.saving || this.profilesSaving || this.cliSaving || this.networkSaving || dirty || cliDirty || this.loginPending || this.modelsRefreshing,
      cli: this.cli, cliValues, contextValues, contextInvalid, cliLoading: this.cliLoading, cliSaving: this.cliSaving,
      cliFailed: this.cliFailed, cliRequestError: this.cliRequestError, cliDirty, cliInvalid,
      modelsRefreshing: this.modelsRefreshing, modelsRefreshStatus: this.modelsRefreshStatus,
      modelsRefreshSource: this.modelsRefreshStatus === 'ready' || this.modelsRefreshStatus === 'empty' ? this.cli?.catalogRefresh : undefined,
      modelsRefreshErrorCode: this.modelsRefreshStatus === 'failed' && this.cliRequestError?.operation === 'refreshModels'
        ? this.cliRequestError.code : null,
      network: { mode, url, saved: savedNetwork, applied: this.networkApplied, pending: this.networkPending,
        dirty: networkDirty, invalid: canonicalUrl === null, enabled: networkEnabled, busy: this.networkBusy,
        saving: this.networkSaving, error: this.networkError, results: this.networkResults,
        canSave: networkEnabled && networkDirty && canonicalUrl !== null && !this.networkBusy && (mode !== 'proxy' || networkTested) },
    }
  }
  private publish(): void { if (!this.disposed) this.store.set(this.snapshot()) }

  setLoginPending(pending: boolean): void {
    if (this.disposed || this.loginPending === pending) return
    this.loginPending = pending
    if (pending) {
      this.clearNetworkEvidence()
      if (this.cli?.apiProfile) {
        this.cli = { ...this.cli, models: [], apiCatalog: undefined, catalogRefresh: undefined }
        this.modelsRefreshStatus = 'idle'
      }
    }
    if (pending && this.modelsRefreshing) {
      this.cliGeneration++
      this.modelsRefreshing = false
      this.modelsRefreshStatus = 'idle'
    }
    this.publish()
  }

  private async assertSwitchSafe(): Promise<void> {
    const result = await callAccountRpc(this.accountRpc, 'switchStatus', {})
    if (!result || typeof result !== 'object' || !('canSwitch' in result) || typeof result.canSwitch !== 'boolean') {
      throw new AccountFailure('authStatusInvalid')
    }
    if (!result.canSwitch || this.loginPending) throw new AccountFailure('authSwitchBusy')
  }

  /** Never change a state domain while the Host still owns an official login. */
  private async assertNoPendingLogin(): Promise<void> {
    if (this.loginPending) throw new AccountFailure('authSwitchBusy')
    const data = await callAccountRpc(this.accountRpc, 'status', {})
    if (this.loginPending || (data && typeof data === 'object' &&
      (('accountBusy' in data && data.accountBusy === true) || ('state' in data && data.state === 'pending')))) {
      throw new AccountFailure('authSwitchBusy')
    }
    if (!data || typeof data !== 'object' || Array.isArray(data) || ('accountBusy' in data && data.accountBusy !== false) || !('pending' in data) || data.pending !== null ||
      !('available' in data) || typeof data.available !== 'boolean' || !('state' in data) ||
      typeof data.state !== 'string' || !['idle', 'signedIn', 'failed', 'canceled'].includes(data.state) || this.loginPending) {
      throw new AccountFailure('authStatusInvalid')
    }
  }

  private async mutate(ops: Parameters<ConfigForm<CodexSettings>['mutate']>[0], revision?: number): Promise<void> {
    if (this.disposed || this.loginPending || !await this.scope.mutate(ops, revision)) throw new Error('Settings write not accepted')
    const resolved = this.scope.getSnapshot().value
    for (const op of ops) {
      if (op.op === 'set' && ['wslActiveAccountProfileId', 'wslSubscriptionProfileId', 'wslApiProfileId'].includes(String(op.path[0]))
        && (resolved?.[op.path[0] as keyof CodexSettings] ?? '') !== op.value) throw new Error('Profile override not applied')
    }
  }

  editWsl(field: WslField, value: string): void {
    if (this.saving || this.profilesSaving) return
    if (this.resetDraft) {
      const state = this.snapshot()
      this.wslDraft = Object.fromEntries(WSL_FIELDS.map(key => [key, state[key]]))
    }
    this.saveFailure = null
    this.resetDraft = false
    this.wslDraft[field] = value
    this.publish()
  }
  reset(): void {
    if (this.saving || this.profilesSaving) return
    this.saveFailure = null
    this.wslDraft = {}
    this.resetDraft = true
    this.publish()
  }
  discard(): void {
    if (this.saving || this.profilesSaving) return
    this.saveFailure = null
    this.wslDraft = {}
    this.resetDraft = false
    this.publish()
  }
  save(): void {
    const state = this.snapshot()
    if (this.disposed || this.loginPending || this.saving || this.profilesSaving || this.cliSaving || this.networkSaving || state.cliDirty || !state.available || !state.writable || state.invalid || !state.dirty) return
    this.saving = true
    this.beginTransition(state.activeProfile ?? state)
    this.saveFailure = null
    this.publish()
    void (async () => {
      try {
        await this.assertNoPendingLogin()
        await this.mutate([
          ...WSL_FIELDS.map(field => this.resetDraft
            ? { op: 'unset' as const, path: [field] }
            : { op: 'set' as const, path: [field], value: state[field].trim() }),
          { op: 'set', path: ['codexCommand'], value: 'wsl' },
        ])
        this.wslDraft = {}
        this.resetDraft = false
        // Old CLI defaults may belong to another distribution or CODEX_HOME.
        this.invalidateRuntime()
      } catch (error) { this.saveFailure = error instanceof AccountFailure ? error.key : 'runtimeSaveFailed' }
      finally {
        this.saving = false
        this.publish()
        if (!this.saveFailure && this.cliRequested) this.checkRuntime()
      }
    })()
  }

  async saveProfile(profile: WslAccountProfileInput, activate: boolean): Promise<SaveProfileResult> {
    if (this.disposed) return { ok: false, error: 'disposed' }
    const state = this.snapshot()
    if (!this.canMutateProfiles(state)) return { ok: false, error: 'blocked' }
    const candidate = normalizeProfile({
      ...profile,
      id: profile.id === undefined ? createProfileId(profile.name, state.profiles) : profile.id,
    })
    if (!candidate || !isValidProfile(candidate)) return { ok: false, error: 'invalid' }
    const existingIndex = state.profiles.findIndex(item => item.id === candidate.id)
    if (existingIndex < 0 && state.profiles.length >= MAX_ACCOUNT_PROFILES) return { ok: false, error: 'limit' }
    const others = state.profiles.filter(item => item.id !== candidate.id)
    if (others.some(item => item.name.toLowerCase() === candidate.name.toLowerCase())) {
      return { ok: false, error: 'duplicate-name' }
    }
    if (others.some(item => item.wslDistribution.toLowerCase() === candidate.wslDistribution.toLowerCase() &&
      item.wslCodexHome.toLowerCase() === candidate.wslCodexHome.toLowerCase())) {
      return { ok: false, error: 'duplicate-location' }
    }
    const next = existingIndex < 0
      ? [...state.profiles, candidate]
      : state.profiles.map(item => item.id === candidate.id ? candidate : item)
    const profileChangesActive = (activate && state.activeProfileId !== candidate.id) ||
      (state.activeProfileId === candidate.id && WSL_FIELDS.some(field => state.activeProfile?.[field] !== candidate[field]))
    const revision = this.scope.getSnapshot().revision
    this.profilesSaving = true
    if (profileChangesActive) this.beginTransition(candidate)
    this.profileActiveChanging = profileChangesActive
    this.profileFailure = null
    this.publish()
    let reloadCli = false
    try {
      if (profileChangesActive) await this.assertSwitchSafe()
      const operations: Array<{ op: 'set'; path: string[]; value: Record<string, string>[] | string }> = [
        { op: 'set', path: ['wslAccountProfiles'], value: serializeProfiles(next) },
      ]
      if (activate || profileChangesActive) operations.push(...selectionOps(state, candidate))
      // Only this request's ConfigForm acknowledgment can report a successful save.
      await this.mutate(operations, revision)
      if (this.disposed) return { ok: false, error: 'disposed' }
      if (profileChangesActive) {
        this.invalidateRuntime()
        reloadCli = this.cliRequested
      }
      return { ok: true, id: candidate.id }
    } catch (error) {
      if (this.disposed) return { ok: false, error: 'disposed' }
      this.profileFailure = error instanceof AccountFailure ? error.key : 'runtimeSaveFailed'
      return { ok: false, error: 'save-failed' }
    } finally {
      this.profilesSaving = false
      this.profileActiveChanging = false
      this.publish()
      if (reloadCli) this.loadCli()
    }
  }

  activateProfile(id: string): void {
    const state = this.snapshot()
    if (!this.canMutateProfiles(state)) return
    const profileId = normalizeProfileId(id)
    const selected = state.profiles.find(profile => profile.id === profileId)
    if (id !== '' && (!profileId || !selected) || profileId === state.activeProfileId) return
    const revision = this.scope.getSnapshot().revision
    this.profilesSaving = true
    const legacy = this.scope.getSnapshot().value
    if (selected) this.beginTransition(selected)
    else this.beginTransition(legacy ?? {}, commandOf(legacy))
    this.profileActiveChanging = true
    this.profileFailure = null
    this.publish()
    void (async () => {
      let reloadCli = false
      try {
        await this.assertSwitchSafe()
        await this.mutate(selectionOps(state, selected), revision)
        this.invalidateRuntime()
        reloadCli = this.cliRequested
      } catch (error) { this.profileFailure = error instanceof AccountFailure ? error.key : 'runtimeSaveFailed' }
      finally {
        this.profilesSaving = false
        this.profileActiveChanging = false
        this.publish()
        if (reloadCli) this.loadCli()
      }
    })()
  }

  removeProfile(id: string): void {
    const state = this.snapshot()
    if (!this.canMutateProfiles(state)) return
    const profileId = normalizeProfileId(id)
    if (!profileId || !state.profiles.some(profile => profile.id === profileId)) return
    const wasActive = state.activeProfileId === profileId
    const next = state.profiles.filter(profile => profile.id !== profileId)
    const revision = this.scope.getSnapshot().revision
    this.profilesSaving = true
    if (wasActive) {
      const legacy = this.scope.getSnapshot().value
      this.beginTransition(legacy ?? {}, commandOf(legacy))
    }
    this.profileActiveChanging = wasActive
    this.profileFailure = null
    this.publish()
    void (async () => {
      try {
        const operations: Array<{ op: 'set'; path: string[]; value: Record<string, string>[] | string }> = [
          { op: 'set', path: ['wslAccountProfiles'], value: serializeProfiles(next) },
        ]
        if (wasActive) {
          await this.assertSwitchSafe()
          operations.push(...selectionOps(state))
        }
        const settings = this.scope.getSnapshot().value
        for (const key of ['wslSubscriptionProfileId', 'wslApiProfileId'] as const) {
          const existing = operations.find(op => op.path[0] === key)
          if (existing?.value === profileId) existing.value = ''
          else if (!existing && settings?.[key] === profileId) operations.push({ op: 'set', path: [key], value: '' })
        }
        await this.mutate(operations, revision)
        if (wasActive) this.invalidateRuntime()
      } catch (error) { this.profileFailure = error instanceof AccountFailure ? error.key : 'runtimeSaveFailed' }
      finally {
        this.profilesSaving = false; this.profileActiveChanging = false; this.publish()
        if (wasActive && !this.profileFailure && this.cliRequested) this.checkRuntime()
      }
    })()
  }

  private canMutateProfiles(state: CodexCardState): boolean {
    return state.available && state.writable && !state.profileMutationsDisabled
  }

  private runtimeTarget(): { id: string; fields: Record<WslField, string>; command: string; network: NetworkSelection | null; proxyUrl: string | null } {
    const value = this.scope.getSnapshot().value
    const activeId = normalizeProfileId(value?.wslActiveAccountProfileId)
    const active = normalizeProfiles(value?.wslAccountProfiles).find(profile => profile.id === activeId)
    const fields = Object.fromEntries(WSL_FIELDS.map(field => [field, (active?.[field] ?? value?.[field] ?? '').trim()])) as Record<WslField, string>
    return { id: activeId, fields, command: active ? 'wsl' : commandOf(value),
      network: networkSelection(value?.wslProxyMode, value?.wslProxyUrl), proxyUrl: normalizeProxyUrl(value?.wslProxyUrl ?? DEFAULT_PROXY_URL) }
  }

  private getProfileFingerprint(): string {
    return JSON.stringify(this.runtimeTarget())
  }

  private getEffectiveRuntimeFingerprint(): string {
    const { fields, command, network, proxyUrl } = this.runtimeTarget()
    return JSON.stringify({ fields, command, network, proxyUrl })
  }

  private beginTransition(target: Partial<Record<WslField, string>>, command = 'wsl'): void {
    const fields = Object.fromEntries(WSL_FIELDS.map(field => [field, (target[field] ?? '').trim()]))
    this.transitionStartedAt = JSON.stringify({ fields, command, network: this.runtimeTarget().network, proxyUrl: this.runtimeTarget().proxyUrl }) === this.effectiveRuntimeFingerprint ? 0 : Date.now()
  }

  /** Closing the card stops polling, but keeps explicit user drafts and accepted values. */
  pauseRuntimeChecks(): void {
    this.cliRequested = false
    // The controller outlives the settings page. A previous failed switch
    // must not look like a new write when the page is opened again.
    this.profileFailure = null
    this.clearNetworkEvidence()
    this.runtimeGeneration++
    clearTimeout(this.runtimeTimer)
    this.runtimeTimer = undefined
    this.runtimeChecking = false
    this.publish()
  }

  /** A saved selection is not an applied state domain. Read only status until it is. */
  checkRuntime(): void {
    const state = this.snapshot()
    if (this.disposed || this.runtimeChecking || this.saving || this.profilesSaving || this.networkSaving || !state.available) return
    if (state.runtimeApplied) return
    const target = this.runtimeTarget()
    if (target.command !== 'wsl' || target.id && !state.activeProfile) return
    clearTimeout(this.runtimeTimer)
    const generation = ++this.runtimeGeneration
    const fingerprint = this.profileFingerprint
    this.runtimeChecking = true
    this.runtimeFailed = false
    this.publish()
    void this.request('/api/relay/codex/status', {
      method: 'GET', cache: 'no-store', headers: { accept: 'application/json' },
    }).then(async response => {
      if (!response.ok) throw new Error('Runtime unavailable')
      const data: unknown = await response.json()
      if (this.disposed || generation !== this.runtimeGeneration) return
      if (!data || typeof data !== 'object' || !('state' in data) || typeof data.state !== 'string') {
        throw new Error('Invalid runtime status')
      }
      if (['connection-failed', 'unavailable', 'rebind-required'].includes(data.state) || ('selectionFailed' in data && data.selectionFailed === true)) {
        this.runtimeFailed = true
        return
      }
      this.networkPending = ('selectionPending' in data && data.selectionPending === true) ||
        ('runtimePending' in data && data.runtimePending === true) || ('selectionApplied' in data && data.selectionApplied === false)
      const publicNetwork = readRuntimeNetwork(data)
      if (publicNetwork) this.networkApplied = publicNetwork
      if (!matchesRuntime(data, target.fields, this.transitionStartedAt, target.network, target.proxyUrl)) return
      const runtime = data.runtime
      if (state.apiSelected) {
        const selection = (data as { selection?: { apiKeyProfileId?: string } }).selection
        if (selection?.apiKeyProfileId !== target.id || runtime.codexHome !== target.fields.wslCodexHome) return
      }
      this.acknowledgedRuntime = { distribution: runtime.distribution.toLowerCase(),
        codexHome: normalizeLinuxPath(runtime.codexHome), executable: normalizeLinuxPath(runtime.path),
        originalSelection: Object.prototype.hasOwnProperty.call(data, 'selection'),
        changedAt: 'changedAt' in data && typeof data.changedAt === 'number' && Number.isSafeInteger(data.changedAt) && data.changedAt >= 0 ? data.changedAt : null }
      this.acknowledgedFingerprint = fingerprint
      this.appliedProfileId = target.id
    }).catch(() => {
      if (generation === this.runtimeGeneration) this.runtimeFailed = true
    }).finally(() => {
      if (this.disposed || generation !== this.runtimeGeneration) return
      this.runtimeChecking = false
      this.publish()
      if (this.snapshot().runtimeApplied) {
        if (this.cliRequested) this.loadCli()
      } else if (this.cliRequested) {
        this.runtimeTimer = setTimeout(() => this.checkRuntime(), 1_500)
      }
    })
  }

  private resetCli(): void {
    this.cliGeneration++
    this.cli = null
    this.cliDraft = {}
    this.contextDraft = {}
    this.cliLoading = false
    this.cliFailed = false
  }

  refreshModels(): void {
    const state = this.snapshot()
    if (this.disposed || !state.runtimeApplied || state.loginPending || state.dirty || this.saving ||
      this.profilesSaving || this.networkSaving || this.cliLoading || this.cliSaving || this.modelsRefreshing) return
    const generation = ++this.cliGeneration
    this.modelsRefreshing = true
    this.modelsRefreshStatus = 'idle'
    this.cliRequestError = null
    this.publish()
    void this.fetchCli('refreshModels', {}, generation).then(value => {
      if (generation !== this.cliGeneration || this.disposed) return
      if (!value) throw new Error('Catalog unavailable')
      // Catalog refresh never discards dirty CLI/context drafts or moves their baseline.
      this.cli = this.cli ? { ...value, config: this.cli.config } : value
      this.cliFailed = false
      this.modelsRefreshStatus = value.models.length ? 'ready' : 'empty'
    }).catch(error => {
      if (generation === this.cliGeneration && !this.disposed) {
        this.modelsRefreshStatus = 'failed'
        this.recordCliRequestError('refreshModels', error)
      }
    }).finally(() => {
      if (generation === this.cliGeneration && !this.disposed) { this.modelsRefreshing = false; this.publish() }
    })
  }

  loadCli(): void {
    if (this.disposed) return
    this.cliRequested = true
    const state = this.snapshot()
    if (state.activeProfileId && (!state.activeProfile || state.profilesSaving)) return
    if (!state.runtimeApplied) { this.checkRuntime(); return }
    if (this.modelsRefreshing || this.cliLoading || this.cliSaving || this.saving || this.profilesSaving || this.networkSaving || Object.keys(this.cliDraft).length || Object.keys(this.contextDraft).length) return
    const generation = ++this.cliGeneration
    this.cliLoading = true
    this.modelsRefreshStatus = 'idle'
    this.cliFailed = false
    this.cliRequestError = null
    this.publish()
    void this.fetchCli('read', {}, generation).then(value => {
      if (generation === this.cliGeneration) this.cli = value
    }).catch(error => {
      if (generation === this.cliGeneration) { this.cli = null; this.cliFailed = true; this.recordCliRequestError('read', error) }
    }).finally(() => {
      if (generation === this.cliGeneration) { this.cliLoading = false; this.publish() }
    })
  }
  editCli(field: CliField, value: string): void {
    if (this.cliSaving || this.cliLoading || !this.cli) return
    this.cliFailed = false
    if (value === (this.cli.config[field] ?? '')) delete this.cliDraft[field]
    else this.cliDraft[field] = value
    this.publish()
  }
  editContext(field: ContextField, value: string): void {
    if (this.cliSaving || this.cliLoading || !this.cli) return
    this.cliFailed = false
    const parsed = field === 'autoCompactScope' ? parseScope(value) : parseTokenCount(value)
    if (parsed !== undefined && parsed === this.cli.config[field]) delete this.contextDraft[field]
    else this.contextDraft[field] = value
    this.publish()
  }
  discardCli(): void {
    if (this.cliSaving) return
    this.cliDraft = {}
    this.contextDraft = {}
    this.cliFailed = false
    this.publish()
  }
  saveCli(): void {
    const state = this.snapshot()
    if (this.disposed || !state.runtimeApplied || !state.writable || !state.available || (!state.wslSelected && !state.activeProfile) || state.dirty || this.saving || this.profilesSaving ||
      this.modelsRefreshing || this.cliLoading || this.cliSaving || this.networkSaving || !this.cli || !state.cliDirty || state.cliInvalid ||
      (state.activeProfileId && !state.activeProfile)) return
    const changes: Record<string, string | number | null> = { ...this.cliDraft }
    if (changes.effort === '') changes.effort = null
    for (const field of CONTEXT_FIELDS) {
      if (this.contextDraft[field] === undefined) continue
      const parsed = field === 'autoCompactScope'
        ? parseScope(state.contextValues[field]) : parseTokenCount(state.contextValues[field])
      if (parsed === undefined) return
      changes[field] = parsed
    }
    const generation = ++this.cliGeneration
    this.cliSaving = true
    this.cliFailed = false
    this.cliRequestError = null
    this.publish()
    void this.fetchCli('write', changes, generation)
      .then(value => {
        if (!value) throw new Error('Unavailable')
        if (generation === this.cliGeneration) { this.cli = value; this.cliDraft = {}; this.contextDraft = {} }
      }).catch(error => { if (generation === this.cliGeneration) { this.cliFailed = true; this.recordCliRequestError('write', error) } })
      .finally(() => { this.cliSaving = false; this.publish() })
  }
  private recordCliRequestError(operation: 'read' | 'refreshModels' | 'write', error: unknown): void {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined
    this.cliRequestError = { operation, code: cliRequestFailure(code, 'CODEX_CLI_RESPONSE_INVALID').code }
  }
  private async fetchCli(method: 'read' | 'refreshModels' | 'write', payload: object, generation: number): Promise<CliSettings | null> {
    let data: unknown
    if (this.accountRpc !== UNINJECTED_ACCOUNT_RPC) {
      let reply: unknown
      try { reply = await this.accountRpc.call(CLI_RPC_CHANNEL, method, payload) }
      catch { throw cliRequestFailure(undefined, 'CODEX_CLI_RPC_FAILED') }
      if (!reply || typeof reply !== 'object' || !('ok' in reply)) throw cliRequestFailure(undefined, 'CODEX_CLI_RESPONSE_INVALID')
      if (reply.ok !== true) {
        const error = 'error' in reply ? reply.error : null
        throw cliRequestFailure(error && typeof error === 'object' && 'code' in error ? error.code : undefined, 'CODEX_CLI_RPC_FAILED')
      }
      if (!('value' in reply)) throw cliRequestFailure(undefined, 'CODEX_CLI_RESPONSE_INVALID')
      data = reply.value
    } else {
      try {
        const response = await this.request(CLI_URL, { cache: 'no-store', ...(method === 'read' ? {} : {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(method === 'refreshModels' ? { action: 'refreshModels' } : payload),
        }) })
        data = await response.json()
        if (!response.ok) throw cliRequestFailure(data && typeof data === 'object' && 'code' in data ? data.code : undefined, 'CODEX_CLI_HTTP_FAILED')
      } catch (error) {
        const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined
        throw cliRequestFailure(code, 'CODEX_CLI_HTTP_FAILED')
      }
    }
    if (this.disposed || generation !== this.cliGeneration) return null
    if (!data || typeof data !== 'object' || !('available' in data)) throw new Error('Invalid response')
    if (data.available === false) return null
    if (data.available !== true || !('config' in data) || !('models' in data) || !Array.isArray(data.models)) throw new Error('Invalid response')
    const config = data.config
    if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('Invalid response')
    const values = config as Record<string, unknown>
    if (!CLI_FIELDS.every(key => values[key] === null || typeof values[key] === 'string') ||
      !(['contextWindow', 'autoCompactTokenLimit'] as const).every(key => values[key] === null || isPositiveSafeInteger(values[key])) ||
      !(values.autoCompactScope === null || values.autoCompactScope === 'total' || values.autoCompactScope === 'body_after_prefix')) {
      throw new Error('Invalid response')
    }
    const runtime = 'runtime' in data ? data.runtime : null
    if (!runtime || typeof runtime !== 'object' ||
      !(['distribution', 'version', 'executable', 'linuxHome', 'codexHome'] as const)
        .every(key => (runtime as Record<string, unknown>)[key] === null ||
          typeof (runtime as Record<string, unknown>)[key] === 'string')) throw new Error('Invalid response')
    const models = data.models.map((model: unknown) => {
      if (!model || typeof model !== 'object') throw new Error('Invalid model')
      const item = model as CliModel
      if (typeof item.id !== 'string' || typeof item.name !== 'string' || !Array.isArray(item.reasoningEfforts) ||
        !item.reasoningEfforts.every(value => typeof value === 'string') || !Array.isArray(item.serviceTiers) ||
        !item.serviceTiers.every(tier => typeof tier?.id === 'string' && typeof tier?.name === 'string') ||
        !(item.defaultReasoningEffort === null || typeof item.defaultReasoningEffort === 'string')) throw new Error('Invalid model')
      return item
    })
    const resolved = runtime as CliSettings['runtime']
    const target = this.runtimeTarget().fields
    const acknowledged = this.acknowledgedRuntime
    // Original configured paths may be symlinks. Bind CLI data to the resolved runtime
    // that actually acknowledged those originals, not to the text of the settings input.
    if (!acknowledged ||
      ((acknowledged.originalSelection || target.wslDistribution || resolved.distribution !== null) &&
        resolved.distribution?.toLowerCase() !== acknowledged.distribution) ||
      ((acknowledged.originalSelection || target.wslCodexHome || resolved.codexHome !== null) &&
        (resolved.codexHome === null || normalizeLinuxPath(resolved.codexHome) !== acknowledged.codexHome)) ||
      ((acknowledged.originalSelection || target.wslCodexExecutable || resolved.executable !== null) &&
        (resolved.executable === null || normalizeLinuxPath(resolved.executable) !== acknowledged.executable))) {
      this.invalidateRuntime()
      this.publish()
      if (this.cliRequested) this.checkRuntime()
      throw new Error('CLI state belongs to a different runtime')
    }
    const catalog = 'catalog' in data && data.catalog && typeof data.catalog === 'object' ? data.catalog : null
    const source = catalog && 'refresh' in catalog ? catalog.refresh : undefined
    // Older Hosts may lack attribution. Never promote an unverified read to an online update.
    const apiProfile = 'apiProfile' in data && data.apiProfile === true
    let apiCatalog: CliSettings['apiCatalog']
    if (source === 'api-online') {
      const { total, native, checkedAt } = catalog as NonNullable<CliSettings['apiCatalog']>
      if (!apiProfile || !Number.isSafeInteger(total) || !Number.isSafeInteger(native) || total < models.length || native < models.length ||
        total > 5000 || native > 500 || !isPositiveSafeInteger(checkedAt) || checkedAt > 8640000000000000) throw new Error('Invalid API catalog')
      apiCatalog = { total, native, checkedAt }
    } else if (apiProfile && method === 'refreshModels') throw new Error('Missing API catalog')
    const catalogRefresh = apiCatalog ? 'api-online' : method === 'refreshModels' ? (source === 'native-updated' ? source : 'native-cache') : undefined
    return { available: true, runtime: resolved, config: values as unknown as CliSettings['config'], models, catalogRefresh, apiProfile, apiCatalog }
  }
  private stopNetworkRequest(): void {
    this.networkGeneration++
    this.networkAbort?.abort()
    this.networkAbort = null
    this.networkBusy = null
  }
  private clearNetworkEvidence(): void {
    this.stopNetworkRequest()
    this.networkEvidence = null
    this.networkResults = []
    this.networkError = null
  }
  cancelNetwork(): void { this.clearNetworkEvidence(); this.publish() }
  private hasNetworkEvidence(url: string): boolean {
    const runtime = this.acknowledgedRuntime
    return Boolean(runtime && this.networkEvidence && this.networkEvidence.fingerprint === this.profileFingerprint &&
      this.networkEvidence.distribution === runtime.distribution && this.networkEvidence.changedAt === runtime.changedAt &&
      this.networkResults.some(result => result.mode === 'proxy' && result.proxyUrl === url && transportReachable(result)))
  }
  editNetworkMode(mode: ProxyMode): void {
    if (!isProxyMode(mode) || !this.snapshot().network.enabled) return
    this.clearNetworkEvidence()
    this.networkDraft.mode = mode
    this.publish()
  }
  editNetworkUrl(url: string): void {
    if (!this.snapshot().network.enabled) return
    this.clearNetworkEvidence()
    this.networkDraft.url = url
    this.publish()
  }
  discardNetwork(): void {
    if (this.networkSaving) return
    this.clearNetworkEvidence()
    this.networkDraft = {}
    this.publish()
  }
  restoreNetworkInheritance(): void { this.editNetworkMode('inherit') }
  useNetworkProxy(url: string): void {
    const origin = normalizeProxyUrl(url)
    if (!this.snapshot().network.enabled || this.networkBusy || !origin || !this.hasNetworkEvidence(origin)) return
    this.networkDraft = { mode: 'proxy', url: origin }
    this.networkError = null
    this.publish()
  }
  probeNetwork(): void { this.requestNetwork('probe') }
  detectNetwork(): void { this.requestNetwork('detect') }
  private requestNetwork(method: 'probe' | 'detect'): void {
    const state = this.snapshot()
    const origin = normalizeProxyUrl(state.network.url)
    const runtime = this.acknowledgedRuntime
    if (this.disposed || !state.network.enabled || !runtime || runtime.changedAt === null ||
      (method === 'probe' && state.network.mode === 'proxy' && !origin)) return
    this.clearNetworkEvidence()
    const generation = this.networkGeneration
    const fingerprint = this.profileFingerprint
    const abort = new AbortController()
    this.networkAbort = abort
    this.networkBusy = method
    this.publish()
    const payload = method === 'detect' ? {} : { mode: state.network.mode,
      ...(state.network.mode === 'proxy' ? { proxyUrl: origin } : {}) }
    void Promise.resolve().then(() => {
      if (abort.signal.aborted || generation !== this.networkGeneration || this.disposed) return null
      return this.accountRpc.call(NETWORK_RPC_CHANNEL, method, payload, abort.signal)
    }).then(reply => {
      if (this.disposed || abort.signal.aborted || generation !== this.networkGeneration || fingerprint !== this.profileFingerprint || this.loginPending) return
      if (!reply || typeof reply !== 'object' || !('ok' in reply) || reply.ok !== true || !('value' in reply)) {
        this.networkError = 'request'; return
      }
      const dto = decodeNetworkDTO(reply.value, method)
      const runtimeMismatch = dto && (dto.runtime.distribution.toLowerCase() !== runtime.distribution ||
        dto.runtime.changedAt !== runtime.changedAt || !sameNetwork(dto.applied, this.networkApplied))
      if (runtimeMismatch) {
        // A reconnect/account transition can happen without a config revision.
        // Re-read public acknowledgment, but never reuse this mismatched probe.
        this.acknowledgedFingerprint = null
        this.acknowledgedRuntime = null
        this.appliedProfileId = ''
        this.cliGeneration++
        this.cliLoading = false
        this.modelsRefreshing = false
        this.modelsRefreshStatus = 'idle'
      }
      if (!dto || runtimeMismatch || (method === 'probe' &&
          (dto.results[0].mode !== state.network.mode || dto.results[0].proxyUrl !== (state.network.mode === 'proxy' ? origin : null)))) {
        this.networkError = 'invalid-response'; return
      }
      this.networkPending = dto.pending
      if (dto.pending) { this.acknowledgedFingerprint = null; this.appliedProfileId = '' }
      this.networkResults = dto.results
      if (!dto.pending) this.networkEvidence = { fingerprint, distribution: runtime.distribution, changedAt: runtime.changedAt! }
    }).catch(() => {
      if (!this.disposed && !abort.signal.aborted && generation === this.networkGeneration) this.networkError = 'request'
    }).finally(() => {
      if (!this.disposed && generation === this.networkGeneration) {
        this.networkBusy = null
        this.networkAbort = null
        this.publish()
        if (this.cliRequested && !this.snapshot().runtimeApplied) this.checkRuntime()
      }
    })
  }
  saveNetwork(): void {
    const state = this.snapshot()
    if (this.disposed || !state.network.canSave) return
    const url = normalizeProxyUrl(state.network.url)!
    const mode = state.network.mode
    const fingerprint = this.profileFingerprint
    const generation = this.networkGeneration
    this.networkSaving = true
    this.networkError = null
    this.publish()
    void (async () => {
      try {
        await this.assertNoPendingLogin()
        if (this.disposed || generation !== this.networkGeneration || fingerprint !== this.profileFingerprint ||
          (mode === 'proxy' && !this.hasNetworkEvidence(url))) throw new Error('Network selection changed')
        this.transitionStartedAt = Date.now()
        // ConfigForm is the only persistence path. Never discard or replace other fields/drafts.
        await this.mutate([{ op: 'set', path: ['wslProxyMode'], value: mode }, { op: 'set', path: ['wslProxyUrl'], value: url }])
        const accepted = this.scope.getSnapshot().value
        if (accepted?.wslProxyMode !== mode || normalizeProxyUrl(accepted.wslProxyUrl) !== url) throw new Error('Network settings refused')
        this.networkDraft = {}
        this.invalidateRuntime(true)
      } catch (error) { if (!this.disposed) this.networkError = error instanceof AccountFailure ? error.key : 'save' }
      finally {
        this.networkSaving = false
        this.publish()
        if (!this.disposed && !this.networkError && this.cliRequested) this.checkRuntime()
      }
    })()
  }

  inject(): CodexCardFace {
    return {
      accountRpc: this.accountRpc,
      hooks: { codexCard: this.store }, editWsl: (field, value) => this.editWsl(field, value),
      reset: () => this.reset(), save: () => this.save(), discard: () => this.discard(),
      saveProfile: (profile, activate) => this.saveProfile(profile, activate),
      activateProfile: id => this.activateProfile(id), removeProfile: id => this.removeProfile(id),
      refreshModels: () => this.refreshModels(),
      loadCli: () => this.loadCli(), checkRuntime: () => this.checkRuntime(),
      pauseRuntimeChecks: () => this.pauseRuntimeChecks(),
      clearSwitchCheck: () => {
        // A fresh status read supersedes a preflight error, never a rejected
        // ConfigForm mutation. It does not retry or confirm a profile switch.
        if (this.profileFailure && this.profileFailure !== 'runtimeSaveFailed') {
          this.profileFailure = null
          this.publish()
        }
      },
      setLoginPending: pending => this.setLoginPending(pending),
      editCli: (field, value) => this.editCli(field, value),
      editContext: (field, value) => this.editContext(field, value),
      saveCli: () => this.saveCli(), discardCli: () => this.discardCli(),
      editNetworkMode: mode => this.editNetworkMode(mode), editNetworkUrl: url => this.editNetworkUrl(url),
      probeNetwork: () => this.probeNetwork(), detectNetwork: () => this.detectNetwork(),
      useNetworkProxy: url => this.useNetworkProxy(url), saveNetwork: () => this.saveNetwork(),
      discardNetwork: () => this.discardNetwork(), restoreNetworkInheritance: () => this.restoreNetworkInheritance(),
      cancelNetwork: () => this.cancelNetwork(),
    }
  }
}

interface RuntimeAcknowledgment {
  state: 'connected'
  runtime: { distribution: string; codexHome: string; path: string }
}

/** Missing network fields in older public status only acknowledge inherit, never proxy/direct. */
function readRuntimeNetwork(value: unknown): NetworkSelection | null {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !('state' in value) || value.state !== 'connected') return null
  if ('selectionApplied' in value && value.selectionApplied !== true) return null
  if (!('runtime' in value) || !value.runtime || typeof value.runtime !== 'object' || Array.isArray(value.runtime)) return null
  const runtime = value.runtime as Record<string, unknown>
  if (runtime.source !== 'wsl' || typeof runtime.distribution !== 'string' || !runtime.distribution || !validDistribution(runtime.distribution) ||
    typeof runtime.codexHome !== 'string' || !runtime.codexHome || !validLinuxPath(runtime.codexHome) ||
    typeof runtime.path !== 'string' || !runtime.path || !validLinuxPath(runtime.path)) return null
  if ('selection' in value) {
    if (!value.selection || typeof value.selection !== 'object' || Array.isArray(value.selection)) return null
    const selection = value.selection as Record<string, unknown>
    if (('wslProxyMode' in selection || 'wslProxyUrl' in selection) && !('selectionApplied' in value && value.selectionApplied === true)) return null
    if ('wslProxyUrl' in selection && !normalizeProxyUrl(selection.wslProxyUrl)) return null
    return networkSelection(selection.wslProxyMode, selection.wslProxyUrl)
  }
  return { mode: 'inherit' }
}

/** Only public, connected runtime facts can acknowledge a settings switch. */
export function matchesRuntime(value: unknown, fields: Record<WslField, string>, notBefore: number,
  network: NetworkSelection | null = { mode: 'inherit' }, proxyUrl: string | null = DEFAULT_PROXY_URL): value is RuntimeAcknowledgment {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const status = value as Record<string, unknown>
  if (status.state !== 'connected' || status.selectionPending === true || status.runtimePending === true ||
    (status.selectionApplied !== undefined && status.selectionApplied !== true) ||
    (status.runtimePending !== undefined && typeof status.runtimePending !== 'boolean') ||
    (status.selectionPending !== undefined && typeof status.selectionPending !== 'boolean') ||
    !sameNetwork(readRuntimeNetwork(status), network) ||
    !status.runtime || typeof status.runtime !== 'object' || Array.isArray(status.runtime)) return false
  const runtime = status.runtime as Record<string, unknown>
  if (runtime.source !== 'wsl' || typeof runtime.distribution !== 'string' || !runtime.distribution || !validDistribution(runtime.distribution) ||
    typeof runtime.codexHome !== 'string' || !runtime.codexHome || !validLinuxPath(runtime.codexHome) ||
    typeof runtime.path !== 'string' || !runtime.path || !validLinuxPath(runtime.path)) return false
  if (Object.prototype.hasOwnProperty.call(status, 'selection')) {
    // The Host publishes the immutable COMMITTED entry's originals alongside its
    // connected runtime. Settings.value is desired state and is never such proof.
    const selection = status.selection
    if (!selection || typeof selection !== 'object' || Array.isArray(selection)) return false
    const original = selection as Record<string, unknown>
    const hasNetworkSelection = 'wslProxyMode' in original || 'wslProxyUrl' in original
    if (proxyUrl === null || (hasNetworkSelection
      ? normalizeProxyUrl(original.wslProxyUrl ?? DEFAULT_PROXY_URL) !== proxyUrl
      : proxyUrl !== DEFAULT_PROXY_URL)) return false
    if (typeof original.codexCommand !== 'string' || original.codexCommand.trim().toLowerCase() !== 'wsl' ||
      !WSL_FIELDS.every(field => typeof original[field] === 'string') ||
      !validDistribution(original.wslDistribution as string) ||
      !WSL_FIELDS.filter(field => field !== 'wslDistribution').every(field => validLinuxPath(original[field] as string))) return false
    return (original.wslDistribution as string).trim().toLowerCase() === fields.wslDistribution.trim().toLowerCase() &&
      WSL_FIELDS.filter(field => field !== 'wslDistribution').every(field =>
        normalizeLinuxPath(original[field] as string) === normalizeLinuxPath(fields[field])) &&
      (!fields.wslDistribution || runtime.distribution.toLowerCase() === fields.wslDistribution.toLowerCase())
  }
  // Older APIs have no original-selection DTO. Their metadata fallback cannot
  // prove symlink aliases or newly configured proxy URLs.
  if (proxyUrl !== DEFAULT_PROXY_URL) return false
  if (notBefore && (typeof status.changedAt !== 'number' || status.changedAt < notBefore)) return false
  return (!fields.wslDistribution || runtime.distribution.toLowerCase() === fields.wslDistribution.toLowerCase()) &&
    (!fields.wslCodexHome || normalizeLinuxPath(runtime.codexHome) === normalizeLinuxPath(fields.wslCodexHome)) &&
    (!fields.wslCodexExecutable || normalizeLinuxPath(runtime.path) === normalizeLinuxPath(fields.wslCodexExecutable)) &&
    (!fields.wslDefaultCwd || typeof runtime.defaultCwd === 'string' && normalizeLinuxPath(runtime.defaultCwd) === normalizeLinuxPath(fields.wslDefaultCwd))
}

/** Browser-safe POSIX spelling normalization; never resolves a path on the client. */
function normalizeLinuxPath(value: string): string {
  const path = value.trim()
  if (!path) return ''
  const parts: string[] = []
  for (const part of path.split('/')) {
    if (!part || part === '.') continue
    if (part === '..') parts.pop()
    else parts.push(part)
  }
  return `${path.startsWith('/') ? '/' : ''}${parts.join('/')}`
}

function serializeProfiles(profiles: readonly WslAccountProfile[]): Array<Record<string, string>> {
  return profiles.map(profile => ({
    id: profile.id,
    name: profile.name,
    wslDistribution: profile.wslDistribution,
    wslCodexExecutable: profile.wslCodexExecutable,
    wslCodexHome: profile.wslCodexHome,
    wslDefaultCwd: profile.wslDefaultCwd,
  }))
}

function createProfileId(name: string, profiles: readonly WslAccountProfile[]): string {
  const stem = name.trim().toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  const base = (/^[a-z]/.test(stem) ? stem : `profile-${stem}`).slice(0, 32).replace(/-+$/g, '') || 'profile'
  const ids = new Set(profiles.map(profile => profile.id.toLowerCase()))
  if (!ids.has(base)) return base
  for (let suffix = 2; suffix <= MAX_ACCOUNT_PROFILES + 1; suffix++) {
    const tail = `-${suffix}`
    const candidate = `${base.slice(0, 32 - tail.length).replace(/-+$/g, '')}${tail}`
    if (!ids.has(candidate)) return candidate
  }
  return ''
}

export function normalizeProfiles(value: unknown): WslAccountProfile[] {
  if (!Array.isArray(value)) return []
  const profiles: WslAccountProfile[] = []
  const ids = new Set<string>()
  const names = new Set<string>()
  const locations = new Set<string>()
  for (const item of value) {
    if (profiles.length >= MAX_ACCOUNT_PROFILES) break
    const profile = normalizeProfile(item)
    if (!profile || !isValidProfile(profile)) continue
    const id = profile.id.toLowerCase()
    const name = profile.name.toLowerCase()
    const location = `${profile.wslDistribution.toLowerCase()}\u0000${profile.wslCodexHome.toLowerCase()}`
    if (ids.has(id) || names.has(name) || locations.has(location)) continue
    ids.add(id)
    names.add(name)
    locations.add(location)
    profiles.push(profile)
  }
  return profiles
}

function normalizeProfile(value: unknown): WslAccountProfile | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const item = value as Record<string, unknown>
  if (!WSL_FIELDS.every(field => typeof item[field] === 'string') || typeof item.id !== 'string' || typeof item.name !== 'string') return null
  const strings = item as Record<string, string>
  return {
    id: strings.id.trim(),
    name: strings.name.trim(),
    wslDistribution: strings.wslDistribution.trim(),
    wslCodexExecutable: strings.wslCodexExecutable.trim(),
    wslCodexHome: strings.wslCodexHome.trim(),
    wslDefaultCwd: strings.wslDefaultCwd.trim(),
  }
}

function normalizeProfileId(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function isValidProfile(profile: WslAccountProfile): boolean {
  return /^[a-z][a-z0-9-]{0,31}$/.test(profile.id) &&
    profile.name.length >= 1 && profile.name.length <= 64 && !/[\x00-\x1f\x7f]/.test(profile.name) &&
    validDistribution(profile.wslDistribution) && validLinuxPath(profile.wslCodexExecutable) &&
    Boolean(profile.wslCodexHome) && validLinuxPath(profile.wslCodexHome) && validLinuxPath(profile.wslDefaultCwd)
}

function isPositiveSafeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}
function parseTokenCount(value: string): number | null | undefined {
  const text = value.trim()
  if (!text) return null
  if (!/^[0-9]+$/.test(text)) return undefined
  const number = Number(text)
  return isPositiveSafeInteger(number) ? number : undefined
}
function parseScope(value: string): AutoCompactScope | null | undefined {
  if (!value) return null
  return value === 'total' || value === 'body_after_prefix' ? value : undefined
}
function validLinuxPath(value: string): boolean {
  const path = value.trim()
  return !/[\\\x00-\x1f\x7f]/.test(value) && (path === '' || (path.startsWith('/') && !path.startsWith('//')))
}
function validDistribution(value: string): boolean {
  const name = value.trim()
  return !/[\/\\\x00-\x1f\x7f]/.test(value) && (name === '' || !name.startsWith('-'))
}
