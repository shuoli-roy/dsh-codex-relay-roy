import { LegacyStyles } from './LegacyStyles.tsx'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import type { ModelDirectoryState } from '@deepseek-ai/dsh-client-ui-model-selection/client'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type {} from '@deepseek-ai/dsh-token-meter/client'
import { sessionPreset } from '../../dsh-client-compat.mjs'
import { OpenAICodexFastModeToggle } from './connect/OpenAICodexFastModeToggle.tsx'
import { OpenAICodexQuotaIndicator } from './connect/OpenAICodexQuotaIndicator.tsx'
import { createSharedTelemetryReads } from './shared-telemetry.mjs'
import { tokenUsageFingerprint } from './token-usage-presence.mjs'
import { DshCodexContextMeter, type DshCodexContextMeterContext } from './DshCodexContextMeter.tsx'
import css from './CodexRelayControls.module.css'

const ENDPOINT = '/api/relay/codex/telemetry'
const REFRESH_MS = 60_000
const readTelemetry = createSharedTelemetryReads()

/** Keys to add to the existing relay.codex dictionaries when registering this control. */
export type CodexRelayControlLocaleKey =
  | 'relayFastOn' | 'relayFastOff' | 'relayFastBusy' | 'relayFastReadError' | 'relayFastWriteError'
  | 'relayWeekly' | 'relayFiveHour' | 'relayRemaining' | 'relayResets' | 'relayContextUsed'
  | 'relayContextDetail' | 'relayContextAvailable' | 'relayContextPanel' | 'relayContextLastSample'
  | 'relayContextLastSampleDetail' | 'relayContextUnmeasured' | 'relayContextUnmeasuredDetail'
  | 'relayContextChecking' | 'relayContextPending' | 'relayContextUnavailable'
  | 'relayContextUnknownWindow' | 'relayContextEstimated' | 'relayContextEstimatedUsed'
  | 'relayContextEstimatedDetail' | 'relayContextEstimatedSampleDetail'

/** Bind the existing per-session native model directory; this component never selects models. */
export interface CodexRelayControlsFace {
  directory: Pick<SnapshotStore<ModelDirectoryState>, 'getSnapshot' | 'subscribe'>
}

export type CodexRelayControlsProps = PropsRuntime<'conversation.input.right'>
  & PropsLocale<'relay.codex'>
  & InjectFace<CodexRelayControlsFace>

type QuotaWindow = { usedPercent: number; remainingPercent: number; resetsAt?: number }
type ContextTelemetry = { kind: 'measured'; usedTokens: number; contextWindow: number; percent: number }
  | { kind: 'estimated'; usedTokens: number; contextWindow: number; percent: number;
      source: 'codex-compaction-recompute' }
  | { kind: 'unused'; usedTokens: 0; contextWindow: null; percent: 0 }
  | { kind: 'pending' | 'unavailable' }
type Telemetry = {
  model: string
  fast: { available: boolean; enabled: boolean }
  quota: { weekly?: QuotaWindow; fiveHour?: QuotaWindow }
  context: ContextTelemetry
}
type RequestState = { key: string; view: Telemetry | null; pending: boolean; error: 'read' | 'write' | null }
type Scope = {
  key: string; controller: AbortController | null; lastRead: number; lastUsage: string | null
  needsRefresh: boolean; pending: boolean; disposed: boolean; refresh: (force?: boolean) => void
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
function percentage(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100
}
function quotaWindow(value: unknown): QuotaWindow | undefined {
  if (!object(value) || !percentage(value.usedPercent) || !percentage(value.remainingPercent)) return undefined
  if (Math.abs(value.usedPercent + value.remainingPercent - 100) > 1) return undefined
  return {
    usedPercent: value.usedPercent, remainingPercent: value.remainingPercent,
    ...(typeof value.resetsAt === 'number' && Number.isFinite(value.resetsAt) && value.resetsAt >= 0
      ? { resetsAt: value.resetsAt } : {}),
  }
}
function parseContext(value: unknown): ContextTelemetry {
  if (!object(value)) return { kind: 'unavailable' }
  if (value.kind === 'unused' && value.usedTokens === 0 && value.contextWindow === null && value.percent === 0) {
    return { kind: 'unused', usedTokens: 0, contextWindow: null, percent: 0 }
  }
  if (value.kind === 'pending') return { kind: 'pending' }
  if ((value.kind === 'measured' || value.kind === 'estimated')
    && typeof value.usedTokens === 'number' && Number.isSafeInteger(value.usedTokens) && value.usedTokens >= 0
    && typeof value.contextWindow === 'number' && Number.isSafeInteger(value.contextWindow)
    && value.contextWindow > 0 && percentage(value.percent)
    && value.percent === Math.min(100, Math.max(0, Math.round(value.usedTokens / value.contextWindow * 100)))) {
    const sample = { usedTokens: value.usedTokens, contextWindow: value.contextWindow, percent: value.percent }
    if (value.kind === 'measured') return { kind: 'measured', ...sample }
    // This DTO source is issued only after the backend confirms canonical compaction.
    // Raw total/last counters alone cannot prove that lifecycle or become occupancy.
    if (value.source === 'codex-compaction-recompute') {
      return { kind: 'estimated', ...sample, source: 'codex-compaction-recompute' }
    }
  }
  return { kind: 'unavailable' }
}

/** Pure native DTO selection; no DSH pressure, cumulative billing or retained sample. */
export function nativeSampleDisplaySource(
  value: unknown, fallback: 'checking' | 'unavailable' = 'checking',
): DshCodexContextMeterContext {
  const context = value === undefined ? null : parseContext(value)
  if (context?.kind === 'measured' || context?.kind === 'estimated') return context
  return { measured: false, usedTokens: 0, contextWindow: null, percent: 0,
    state: context?.kind === 'unused' ? 'unused'
      : context?.kind === 'pending' ? 'pending'
        : context?.kind === 'unavailable' ? 'unavailable' : fallback }
}
function parseTelemetry(value: unknown, modelId: string): Telemetry {
  if (!object(value) || value.model !== modelId || !object(value.fast)
    || typeof value.fast.available !== 'boolean' || typeof value.fast.enabled !== 'boolean') {
    throw new Error('Invalid Codex telemetry')
  }
  const quota = object(value.quota) && value.quota.available !== false ? value.quota : null
  const context = parseContext(value.context)
  return {
    model: modelId,
    fast: { available: value.fast.available, enabled: value.fast.enabled },
    quota: { weekly: quotaWindow(quota?.weekly), fiveHour: quotaWindow(quota?.fiveHour) },
    context,
  }
}
async function requestTelemetry(
  sessionId: string, modelId: string, signal: AbortSignal, enabled?: boolean,
): Promise<Telemetry> {
  const url = `${ENDPOINT}?sessionId=${encodeURIComponent(sessionId)}&modelId=${encodeURIComponent(modelId)}`
  if (enabled === undefined) {
    const response = await readTelemetry(url, {method: 'GET', credentials: 'same-origin', headers: {accept: 'application/json'}, cache: 'no-store', signal})
    if (!response.ok) throw new Error('Codex telemetry request failed')
    return parseTelemetry(response.body, modelId)
  }
  const response = await fetch(url, {
    method: enabled === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    headers: enabled === undefined ? { accept: 'application/json' } : { accept: 'application/json', 'content-type': 'application/json' },
    ...(enabled === undefined ? {} : { body: JSON.stringify({ sessionId, modelId, enabled }) }),
    signal,
  })
  // Errors may contain account data: never copy a response body or exception into the DOM.
  if (!response.ok) throw new Error('Codex telemetry request failed')
  return parseTelemetry(await response.json(), modelId)
}

/** Native model selection stays DSH-owned; Codex occupancy uses last App Server sample. */
export function CodexRelayControls(props: CodexRelayControlsProps & { placement?: 'toolbar' | 'dock' }) {
  const { directory, sessionId, useSessions, useProjection } = props
  const preset = useSessions((state: SessionListState) => sessionPreset(state.byId[sessionId]))
  const directoryState = useSyncExternalStore(
    listener => directory.subscribe(listener),
    () => directory.getSnapshot(),
  )
  const nativeContext = useProjection('contextPressure')
  const tokenUsage = useProjection('tokenUsage')
  const usage = tokenUsageFingerprint(tokenUsage)
  const modelId = preset === 'relay-codex' && directoryState.current?.provider === 'relay-codex'
    ? directoryState.current.model : null
  const key = modelId === null ? null : JSON.stringify([String(sessionId), modelId])
  const [state, setState] = useState<RequestState | null>(null)
  const scopeRef = useRef<Scope | null>(null)
  // Existing locale dictionary is extended by the registering plugin; no hard-coded copy or fake speeds.
  const label = props.t as (key: CodexRelayControlLocaleKey, params?: Record<string, unknown>) => string

  useEffect(() => {
    if (modelId === null || key === null) {
      scopeRef.current = null
      return
    }
    // Mount's initial GET already covers any existing usage; only later nonzero
    // projection changes need a force refresh, independent of quota polling.
    const scope: Scope = {
      key, controller: null, lastRead: -Infinity, lastUsage: usage,
      needsRefresh: false, pending: false, disposed: false, refresh: () => {},
    }
    scopeRef.current = scope
    setState({ key, view: null, pending: false, error: null })
    const refresh = (force = false): void => {
      if (scope.disposed || scope.pending || document.hidden
        || !force && (scope.controller !== null || Date.now() - scope.lastRead < REFRESH_MS)) return
      if (force) scope.controller?.abort() // A pre-turn GET must not overwrite fresh post-turn context.
      scope.lastRead = Date.now()
      scope.needsRefresh = false
      const controller = new AbortController()
      scope.controller = controller
      void requestTelemetry(String(sessionId), modelId, controller.signal).then(view => {
        if (!controller.signal.aborted && !scope.disposed && scopeRef.current === scope) {
          setState({ key, view, pending: false, error: null })
        }
      }).catch(() => {
        if (!controller.signal.aborted && !scope.disposed && scopeRef.current === scope) {
          setState({ key, view: null, pending: false, error: 'read' })
        }
      }).finally(() => {
        if (scope.controller === controller) scope.controller = null
      })
    }
    scope.refresh = refresh
    refresh()
    const timer = window.setInterval(() => refresh(scope.needsRefresh), REFRESH_MS)
    const onVisibility = (): void => { refresh(scope.needsRefresh) }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      scope.disposed = true
      scope.controller?.abort()
      scope.controller = null
      if (scopeRef.current === scope) scopeRef.current = null
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
    // Usage is a per-scope baseline, not an effect dependency: a change triggers
    // the separate projection effect below without remounting the polling scope.
  }, [key, modelId, sessionId])

  useEffect(() => {
    const scope = scopeRef.current
    if (!scope || scope.key !== key || scope.lastUsage === usage) return
    scope.lastUsage = usage
    if (usage !== null) {
      scope.needsRefresh = true
      scope.refresh(true)
    }
  }, [key, usage])

  const current = key !== null && state?.key === key ? state : null
  const view = current?.view ?? null
  const onToggle = (): void => {
    const scope = scopeRef.current
    if (!scope || scope.disposed || scope.key !== key || scope.pending || !view?.fast.available || current?.pending) return
    const enabled = !view.fast.enabled
    scope.pending = true
    scope.controller?.abort() // A prior GET cannot overwrite this write's result.
    const controller = new AbortController()
    scope.controller = controller
    setState({ key: scope.key, view, pending: true, error: null })
    void requestTelemetry(String(sessionId), view.model, controller.signal, enabled).then(next => {
      if (!controller.signal.aborted && !scope.disposed && scopeRef.current === scope) {
        scope.lastRead = Date.now()
        scope.needsRefresh = false
        setState({ key: scope.key, view: next, pending: false, error: null })
      }
    }).catch(() => {
      if (!controller.signal.aborted && !scope.disposed && scopeRef.current === scope) {
        setState({ key: scope.key, view, pending: false, error: 'write' })
      }
    }).finally(() => {
      scope.pending = false
      if (scope.controller === controller) scope.controller = null
      if (scope.needsRefresh && !scope.disposed) scope.refresh(true)
    })
  }

  if (key === null) return null
  const fast = view?.fast.available ? view.fast : null
  const quota = view?.quota
  // Stock DSH owns its context ring when capacity is known. Do not render a second ring.
  const stockHasCapacity = nativeContext !== undefined && nativeContext !== null
    && typeof nativeContext.contextWindow === 'number' && Number.isFinite(nativeContext.contextWindow)
    && nativeContext.contextWindow > 0
    && (typeof nativeContext.projectedTokens === 'number' && Number.isFinite(nativeContext.projectedTokens)
      && nativeContext.projectedTokens >= 0
      || typeof nativeContext.pressureTokens === 'number' && Number.isFinite(nativeContext.pressureTokens)
      && nativeContext.pressureTokens >= 0)
  // Native sample still owns occupancy; never fabricate a measured zero. The
  // dock stays absent until DSH has real nonzero token usage, matching the
  // official speed/cache stats lifecycle instead of showing an empty-session ring.
  const meterContext: DshCodexContextMeterContext | null = stockHasCapacity ? null
    : nativeSampleDisplaySource(view?.context, current?.error ? 'unavailable' : 'checking')
  if (props.placement === 'dock') {
    if (usage === null) return null
    return meterContext ? <span data-roy-codex-context-dock=""><DshCodexContextMeter context={meterContext} label={label} /></span> : null
  }
  if (!fast && !quota?.weekly && !quota?.fiveHour && !current?.error) return null

  // Feed the attributed Codex Connect presentation components from this relay's
  // own selected WSL App Server; never ask the other plugin for OAuth/account data.
  const quotaItems = [
    ...(quota?.weekly ? [{ kind: 'weekly' as const, ...quota.weekly }] : []),
    ...(quota?.fiveHour ? [{ kind: 'fiveHour' as const, ...quota.fiveHour }] : []),
  ]
  return (
    <span className={css.controls} data-relay-codex-controls="">
      <LegacyStyles name="CodexRelayControls" />
      {fast ? <OpenAICodexFastModeToggle enabled={fast.enabled} pending={!!current?.pending}
        label={label(current?.pending ? 'relayFastBusy' : fast.enabled ? 'relayFastOn' : 'relayFastOff')}
        onToggle={onToggle} /> : null}
      {quotaItems.length > 0 ? <OpenAICodexQuotaIndicator quotas={quotaItems} labels={{
        weekly: '7d', fiveHour: '5h',
        remaining: percent => label('relayRemaining', { percent }),
        resets: time => label('relayResets', { time }),
      }} /> : null}
      {current?.error ? <span role="alert" className={css.error}>
        {label(current.error === 'write' ? 'relayFastWriteError' : 'relayFastReadError')}
      </span> : null}
    </span>
  )
}
