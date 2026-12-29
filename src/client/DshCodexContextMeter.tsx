import { LegacyStyles } from './LegacyStyles.tsx'
/**
 * Adapted from DeepSeek Harness ContextMeter.tsx and ContextMeter.module.css.
 * MIT Copyright (c) 2026 DeepSeek. Upstream rc3 commit:
 * a4c74a91e06b00fe0b0937bde982170c526cc842.
 * Modified: accepts the Codex AppServer last measured prompt or confirmed
 * post-compaction estimate instead of DSH projections; omits the unavailable DSH heuristic
 * system/tools/messages breakdown. See the bundled DSH MIT LICENSE.
 */
import { Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'
import { RelayAnchoredPanel, useRelayAnchoredDialog } from './RelayAnchoredDialog.tsx'
import css from './DshCodexContextMeter.module.css'

/** Native DSH ring geometry: 14px viewBox, 2px strokes. */
const RADIUS = 5.5
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

type ContextLabelKey = 'relayContextUsed' | 'relayContextDetail' | 'relayContextPanel'
  | 'relayContextLastSample' | 'relayContextLastSampleDetail'
  | 'relayContextUnmeasured' | 'relayContextUnmeasuredDetail' | 'relayContextUnknownWindow'
  | 'relayContextChecking' | 'relayContextPending' | 'relayContextUnavailable'
  | 'relayContextEstimated' | 'relayContextEstimatedUsed'
  | 'relayContextEstimatedDetail' | 'relayContextEstimatedSampleDetail'
export type DshCodexContextMeterContext =
  /** Last measured AppServer tokenUsage.last.inputTokens and modelContextWindow. */
  | { kind?: 'measured'; usedTokens: number; contextWindow: number; percent: number; measured?: true }
  /** Backend-confirmed compaction recompute, explicitly NOT an input measurement. */
  | { kind: 'estimated'; usedTokens: number; contextWindow: number; percent: number;
      source: 'codex-compaction-recompute'; measured?: never }
  /** No reliable Codex tokenUsage sample; the context window is unknown, not zero. */
  | { kind?: undefined; usedTokens: 0; contextWindow: null; percent: 0; measured: false;
      state?: 'unused' | 'checking' | 'pending' | 'unavailable' }
export interface DshCodexContextMeterProps {
  context: DshCodexContextMeterContext
  label: (key: ContextLabelKey, params?: Record<string, unknown>) => string
}

/** Same rounding and K/M thresholds as stock DSH's compact context figures. */
function formatTokens(value: number): string {
  const scaled = (candidate: number): string => String(candidate >= 100
    ? Math.round(candidate)
    : Math.round(candidate * 10) / 10)
  if (value < 1_000) return String(value)
  if (value < 1_000_000) return `${scaled(value / 1_000)}K`
  return `${scaled(value / 1_000_000)}M`
}

export function DshCodexContextMeter({ context, label }: DshCodexContextMeterProps) {
  // A missing or nonfinite measured sample is unknown, not zero occupancy.
  // The explicit pre-sample baseline is the only case allowed to display zero
  // without an official capacity. Keep measured counts even above the window.
  const unmeasured = context.measured === false
  const estimated = context.kind === 'estimated'
  const valid = unmeasured
    ? context.usedTokens === 0 && context.contextWindow === null && context.percent === 0
    : Number.isSafeInteger(context.usedTokens) && context.usedTokens >= 0
      && Number.isSafeInteger(context.contextWindow) && context.contextWindow > 0
      && Number.isFinite(context.percent)
      && (!estimated || context.source === 'codex-compaction-recompute'
        && context.percent === Math.min(100, Math.max(0, Math.round(context.usedTokens / context.contextWindow * 100))))
  const dialog = useRelayAnchoredDialog(valid)
  const percent = unmeasured ? 0 : Math.min(100, Math.max(0, context.percent))
  const uncertain = unmeasured && context.state !== 'unused'

  if (!valid) return null
  const reading = uncertain ? '?' : `${estimated ? '~' : ''}${Math.round(percent)}%`
  const summary = unmeasured
    ? label(context.state === 'pending' ? 'relayContextPending'
      : context.state === 'unavailable' ? 'relayContextUnavailable'
        : context.state === 'unused' ? 'relayContextUnmeasured' : 'relayContextChecking')
    : label(estimated ? 'relayContextEstimatedUsed' : 'relayContextUsed', { percent: Math.round(percent) })
  // Style the reading independently without assuming whether a locale's
  // template appends its own percent sign to numeric interpolation.
  const headerSummary = uncertain ? label('relayContextPanel') : summary
  const readingIndex = headerSummary.indexOf(reading)
  const headBefore = readingIndex < 0 ? headerSummary : headerSummary.slice(0, readingIndex).trim()
  const headAfter = readingIndex < 0 ? '' : headerSummary.slice(readingIndex + reading.length).trim()
  const detail = unmeasured ? uncertain ? summary : label('relayContextUnmeasuredDetail')
    : label(estimated ? 'relayContextEstimatedDetail' : 'relayContextDetail', {
      used: context.usedTokens.toLocaleString(), window: context.contextWindow.toLocaleString(),
      percent: Math.round(percent),
    })
  const sampleCaveat = unmeasured ? ''
    : label(estimated ? 'relayContextEstimatedSampleDetail' : 'relayContextLastSampleDetail')
  const figures = unmeasured
    ? `~${uncertain ? label('relayContextUnknownWindow') : '0'} / ${label('relayContextUnknownWindow')}`
    : `~${formatTokens(context.usedTokens)} / ${formatTokens(context.contextWindow)}`

  return (
    <span {...dialog.anchorProps} className={css.root}>
      <LegacyStyles name="DshCodexContextMeter" />
      <Tooltip label={sampleCaveat ? `${detail} — ${sampleCaveat}` : detail}
        side="top" delayMs={200} disabled={dialog.open} portal>
        <button {...dialog.triggerProps} type="button" className={css.trigger}
          aria-label={summary} aria-description={sampleCaveat || detail}>
          <svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true">
            <circle className={css.track} cx="7" cy="7" r={RADIUS} />
            <circle className={css.fill} cx="7" cy="7" r={RADIUS}
              strokeDasharray={`${CIRCUMFERENCE * percent / 100} ${CIRCUMFERENCE}`}
              transform="rotate(-90 7 7)" />
            {uncertain && <text x="7" y="10" textAnchor="middle" className={css.unknown}>?</text>}
          </svg>
        </button>
      </Tooltip>
      {dialog.open && <RelayAnchoredPanel dialog={dialog} label={label('relayContextPanel')} className={css.panel}>
        <div className={css.header}>
          <span className={css.headline}>{headBefore}</span>
          {readingIndex >= 0 || unmeasured ? <span className={css.percent}>{reading}</span> : null}
          <span className={css.headline}>{headAfter}</span>
          <span className={css.figures}>{figures}</span>
        </div>
        <div className={css.bar} role="progressbar" aria-label={summary}
          aria-valuemin={0} aria-valuemax={100}
          aria-valuenow={uncertain ? undefined : Math.round(percent)}
          aria-valuetext={uncertain || estimated ? summary : undefined}>
          {percent > 0 && <div className={css.segment} style={{ width: `${percent}%` }} />}
        </div>
        {(unmeasured || estimated) && <div className={css.sample} title={sampleCaveat || undefined}
          aria-description={sampleCaveat || undefined}>
          {unmeasured ? detail : label('relayContextEstimated')}
        </div>}
      </RelayAnchoredPanel>}
    </span>
  )
}
