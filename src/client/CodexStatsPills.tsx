import { LegacyStyles } from './LegacyStyles.tsx'
import { createElement, useCallback, useMemo, useRef, useSyncExternalStore } from 'react'
import type { ComponentType } from 'react'
import { Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'
import { RelayAnchoredPanel, useRelayAnchoredDialog } from './RelayAnchoredDialog.tsx'
import { codexReferenceReasonLocale, createCodexStatsSelectionTracker, formatDshStatisticalRate, isCodexStatsRoute, maskCodexSessionStats } from './codex-stats-display.mjs'
import { ROY_CODEX_PERFORMANCE_KEY } from '../../codex-performance.mjs'
import css from './CodexStatsPills.module.css'
import { NativeTurnRate } from './NativeTurnRate.tsx'

type Route = { provider: string; model: string }
type Label = (key: string, params?: Record<string, unknown>) => string
type ProjectionHook = (key: string) => unknown
type StockProps = {
  sessionId: string
  useProjection: ProjectionHook
  [key: string]: unknown
}
type PerformanceView = {
  version: number
  turn: number | null; step: number | null
  statistical?: { state: string; kind: string; reason?: string; outputTokens?: number;
    observedDurationMs?: number; tokensPerSecond?: number }
  reference: { state: string; reason?: string; tokens?: number; durationMs?: number; tokensPerSecond?: number }
  coverage: { matchedSteps: number; timedSteps: number; knownOutputSteps: number }
}
type Directory = {
  getSnapshot: () => { current: Route | null; pending?: Route | null }
  subscribe: (listener: () => void) => () => void
}
export type CodexStatsPillsProps = StockProps & {
  stockComponent: ComponentType<StockProps>
  royStatsDirectory: Directory
  royStatsLabel: Label
}

/** A genuine stock element for every non-Codex provider, not an empty list cell. */
export function CodexStatsPills({ stockComponent: Stock, royStatsDirectory: directory,
  royStatsLabel: label, ...stockProps }: CodexStatsPillsProps) {
  const preset = stockProps.useProjection('agentPreset')
  const view = stockProps.useProjection(ROY_CODEX_PERFORMANCE_KEY)
  const tracker = useRef<ReturnType<typeof createCodexStatsSelectionTracker> | null>(null)
  if (tracker.current === null) tracker.current = createCodexStatsSelectionTracker()
  const owner = { directory, sessionId: String(stockProps.sessionId), view,
    projectionSource: stockProps.useProjection, sessionSource: stockProps.useSession }
  const latestOwner = useRef(owner)
  latestOwner.current = owner
  const subscribe = useCallback((listener: () => void) => directory.subscribe(() => {
    tracker.current!.observe(directory.getSnapshot(), latestOwner.current)
    listener()
  }), [directory])
  const snapshot = useCallback(() => directory.getSnapshot(), [directory])
  const state = useSyncExternalStore(subscribe, snapshot, snapshot)
  tracker.current.observe(state, owner)
  const current = state.current
  if (preset === 'relay-codex' || preset == null && current?.provider === 'relay-codex') return <SafeCodexStats key={String(stockProps.sessionId)}
    stockComponent={Stock} stockProps={stockProps} route={{ provider: 'relay-codex', model: '' }} label={label}
    performance={view as PerformanceView} legacyWire={false} native />
  if (!isCodexStatsRoute(current)) return createElement(Stock, stockProps)
  const performance = tracker.current.select(view, { sessionId: owner.sessionId, route: current }) as PerformanceView
  const legacyWire = typeof view === 'object' && view !== null && 'version' in view && view.version === 1
  return <SafeCodexStats key={JSON.stringify([stockProps.sessionId, current!.provider, current!.model])}
    stockComponent={Stock} stockProps={stockProps} route={current!} label={label} performance={performance} legacyWire={legacyWire} />
}

function SafeCodexStats({ stockComponent: Stock, stockProps, route, label, performance, legacyWire, native = false }: {
  stockComponent: ComponentType<StockProps>; stockProps: StockProps; route: Route; label: Label
  performance: PerformanceView; legacyWire: boolean; native?: boolean
}) {
  const projected = stockProps.useProjection('sessionStats')
  const usage = stockProps.useProjection('tokenUsage') as Record<string, number> | undefined
  // DSH 0.4 removed ChatSnapshot.legacy. The shipped sessionStats projection
  // is authoritative; when it is absent, activity figures stay hidden while
  // token usage still renders. Never read the retired legacy node slice.
  const stats = useMemo(() => projected === undefined || projected === null
    ? undefined : maskCodexSessionStats(projected, []), [projected])
  const originalProjection = stockProps.useProjection
  // Only this private render prop is masked. The shared source, tokenUsage and
  // every other consumer retain the exact unmodified authoritative projections.
  const useSafeProjection = useMemo(() => function useSafeProjection(key: string) {
    const value = originalProjection(key)
    return key === 'sessionStats' ? stats : value
  }, [originalProjection, stats])
  const hasUsage = usage !== undefined && usage !== null
    && ['uncachedInputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'outputTokens']
      .some(key => typeof usage[key] === 'number' && usage[key] > 0)
  const stockElement = createElement(Stock, { ...stockProps, useProjection: useSafeProjection })
  if (!((stats?.steps ?? 0) > 0 || hasUsage)) return stockElement
  return <div className={css.root} data-roy-codex-stats="">
    <LegacyStyles name="CodexStatsPills" />
    {stockElement}
    {native ? <NativeTurnRate sessionId={String(stockProps.sessionId)} label={label}
      refreshKey={JSON.stringify([performance?.turn, performance?.step, performance?.statistical?.state, usage])} />
      : <CodexRatePill route={route} label={label} performance={performance} legacyWire={legacyWire} />}
  </div>
}

/** Scoped stock-formula statistics lead; end-to-end and hardware caveats stay distinct. */
function CodexRatePill({ route, label, performance, legacyWire }: {
  route: Route; label: Label; performance: PerformanceView; legacyWire: boolean
}) {
  const dialog = useRelayAnchoredDialog()
  const connection = label(route.provider === 'relay-codex' ? 'statsRateRelay' : 'statsRateConnect')
  const scope = label('statsRateScope')
  const purpose = label('statsRateStatisticalPurpose')
  const coordinate = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? String(value) : label('statsRateUnknown')
  const coordinates = label('statsRateCoordinates', {
    turn: coordinate(performance.turn), step: coordinate(performance.step),
  })
  const hasCurrentPosition = [performance.turn, performance.step].every(value =>
    typeof value === 'number' && Number.isSafeInteger(value) && value >= 0)
  const statistical = performance.statistical
  const statisticalAvailable = hasCurrentPosition && performance.version === 2
    && statistical?.state === 'available' && statistical.kind === 'dsh-observed-output'
    && typeof statistical.outputTokens === 'number' && Number.isSafeInteger(statistical.outputTokens)
    && statistical.outputTokens >= 0 && typeof statistical.observedDurationMs === 'number'
    && Number.isSafeInteger(statistical.observedDurationMs) && statistical.observedDurationMs > 0
    && typeof statistical.tokensPerSecond === 'number' && Number.isFinite(statistical.tokensPerSecond)
    && statistical.tokensPerSecond >= 0
    && statistical.tokensPerSecond === statistical.outputTokens / (statistical.observedDurationMs / 1000)
  const statisticalRate = statisticalAvailable ? formatDshStatisticalRate(statistical.tokensPerSecond) : null
  const statisticalReason = statistical?.state === 'available' && !statisticalAvailable
    ? 'missing-provenance' : statistical?.reason
  const statisticalReasonKey = legacyWire && statisticalReason === 'missing-provenance'
    ? 'statsRateStatisticalLegacy' : codexReferenceReasonLocale(statisticalReason)
  const statisticalDetail = statisticalAvailable ? label('statsRateStatisticalSample', {
    tokens: statistical.outputTokens!.toLocaleString(), seconds: statistical.observedDurationMs! / 1000,
  }) : label(statisticalReasonKey)
  const caption = statisticalAvailable ? label('statsRateStatisticalCaption', { rate: statisticalRate })
    : statisticalReason === 'missing-first-token-time' ? label('statsRateStatisticalMissingFirst') : label('statsRateCaption')
  const reference = performance.reference
  const available = hasCurrentPosition && reference.state === 'available'
    && typeof reference.tokensPerSecond === 'number' && Number.isFinite(reference.tokensPerSecond)
    && reference.tokensPerSecond >= 0 && typeof reference.tokens === 'number'
    && Number.isSafeInteger(reference.tokens) && reference.tokens > 0
    && typeof reference.durationMs === 'number' && Number.isSafeInteger(reference.durationMs)
    && reference.durationMs > 0
  const rate = available ? new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 })
    .format(reference.tokensPerSecond!) : null
  const referenceReasonKey = codexReferenceReasonLocale(reference.state === 'available' && !available
    ? 'missing-provenance' : reference.reason)
  const referenceDetail = available ? label('statsRateReferenceSample', {
    tokens: reference.tokens!.toLocaleString(), seconds: reference.durationMs! / 1000,
  }) : label(referenceReasonKey)
  // A scope/selection rejection has no current coverage; do not present its
  // intentionally cleared wire counters as an actual measured zero-step sample.
  const coverage = hasCurrentPosition ? performance.coverage : undefined
  const statisticalSummary = statisticalAvailable ? label('statsRateStatisticalValue', { rate: statisticalRate }) : statisticalDetail
  const tooltip = `${connection} · ${route.model} · ${coordinates} — ${scope}`
    + ` — ${label('statsRateStatisticalTitle')}: ${statisticalSummary} — ${purpose}`
  return <span {...dialog.anchorProps} className={css.anchor}>
    <Tooltip label={tooltip} side="top" delayMs={200} disabled={dialog.open}>
      <button {...dialog.triggerProps} type="button" className={css.pill} aria-label={tooltip}>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none"
          stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 11.5V8m4 3.5v-7m4 7V7m4 4.5V3" />
        </svg>
        <span className={css.label}>{caption}</span>
      </button>
    </Tooltip>
    {dialog.open && <RelayAnchoredPanel dialog={dialog} label={label('statsRateTitle')} className={css.panel}>
      <div className={css.title}>{label('statsRateTitle')}</div>
      <p className={css.scope}>{scope}</p>
      <dl className={css.details}>
        <dt>{label('statsRateConnection')}</dt><dd>{connection}</dd>
        <dt>{label('statsRateModel')}</dt><dd>{route.model}</dd>
        <dt>{label('statsRateTurnStep')}</dt><dd>{coordinates}</dd>
        <dt>{label('statsRateStatisticalTitle')}</dt>
        <dd data-roy-stats-statistical-value="">{statisticalAvailable
          ? label('statsRateStatisticalValue', { rate: statisticalRate }) : label('statsRateUnknown')}</dd>
        <dt>{label('statsRateReference')}</dt>
        <dd>{available ? label('statsRateReferenceValue', { rate }) : label('statsRateUnknown')}</dd>
        <dt>{label('statsRateDecode')}</dt><dd>{label('statsRateUnknown')}</dd>
      </dl>
      <p className={css.note}>{purpose}</p>
      <p className={css.note} data-roy-stats-statistical-state={statisticalAvailable ? 'available' : 'unknown'}
        data-roy-stats-statistical-reason={statisticalAvailable ? undefined : statisticalReasonKey}>{statisticalDetail}</p>
      <p className={css.note}>{label('statsRateReferencePurpose')}</p>
      <p className={css.note} data-roy-stats-reference-state={available ? 'available' : 'unknown'}
        data-roy-stats-reference-reason={available ? undefined : referenceReasonKey}>{referenceDetail}</p>
      <p className={css.note}>{label('statsRateCoverage')}: {label('statsRateCoverageValue', {
        matched: coordinate(coverage?.matchedSteps),
        timed: coordinate(coverage?.timedSteps),
        known: coordinate(coverage?.knownOutputSteps),
      })}</p>
      <p className={css.note}>{label('statsRateDecodeUnknown')}</p>
      <p className={css.note}>{label('statsRateHistoricalNotice')}</p>
    </RelayAnchoredPanel>}
  </span>
}
