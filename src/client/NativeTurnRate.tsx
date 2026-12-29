import { LegacyStyles } from './LegacyStyles.tsx'
import { useEffect, useState } from 'react'
import { Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'
import { RelayAnchoredPanel, useRelayAnchoredDialog } from './RelayAnchoredDialog.tsx'
import { isNativeTurnThroughput } from '../../codex-turn-throughput.mjs'
import { createSharedTelemetryReads } from './shared-telemetry.mjs'
import { formatDshStatisticalRate } from './codex-stats-display.mjs'
import css from './CodexStatsPills.module.css'

const read = createSharedTelemetryReads()
type Label = (key: string, params?: Record<string, unknown>) => string
type Throughput = { state: string; reason?: string; outputTokens?: number; durationMs?: number; tokensPerSecond?: number }
type View = { sessionId: string; model: string | null; throughput: Throughput }

/** Native totals and native full-turn wall time; never a DSH timing fallback. */
export function NativeTurnRate({ sessionId, refreshKey, label }: { sessionId: string; refreshKey: string; label: Label }) {
  const [view, setView] = useState<View | null>(null)
  const dialog = useRelayAnchoredDialog()
  useEffect(() => {
    const controller = new AbortController()
    let pending = false
    const refresh = async () => {
      if (pending || document.hidden || controller.signal.aborted) return
      pending = true
      try {
        const response = await read(`/api/relay/codex/telemetry?view=performance&sessionId=${encodeURIComponent(sessionId)}`, {
          method: 'GET', credentials: 'same-origin', headers: { accept: 'application/json' }, cache: 'no-store', signal: controller.signal,
        })
        const body = response.body as View
        if (!response.ok || body?.sessionId !== sessionId
          || !(body.model === null || typeof body.model === 'string' && body.model.trim() && body.model.length <= 160)) throw Error('Invalid native rate view')
        const value = body.throughput
        const throughput: Throughput = body.model && isNativeTurnThroughput(value) ? value
          : value?.state === 'pending' ? { state: 'pending' }
            : { state: 'unknown', reason: value?.reason }
        if (!controller.signal.aborted) setView({ sessionId, model: body.model, throughput })
      } catch {
        if (!controller.signal.aborted) setView({ sessionId, model: null, throughput: { state: 'unknown' } })
      } finally { pending = false }
    }
    void refresh()
    const timer = window.setInterval(() => { void refresh() }, 5000)
    document.addEventListener('visibilitychange', refresh)
    return () => { controller.abort(); window.clearInterval(timer); document.removeEventListener('visibilitychange', refresh) }
  }, [sessionId, refreshKey])
  const current = view?.sessionId === sessionId ? view : null
  const value = current?.throughput
  const available = isNativeTurnThroughput(value)
  const rate = available ? formatDshStatisticalRate(value!.tokensPerSecond) : null
  const caption = available ? label('nativeRateCaption', { rate })
    : label(value?.state === 'pending' ? 'nativeRatePending' : 'nativeRateUnknown')
  const reason = value?.state === 'pending' ? 'nativeRatePendingDetail'
    : value?.reason === 'missing-baseline' ? 'nativeRateMissingBaseline'
      : value?.reason === 'missing-duration' ? 'nativeRateMissingDuration' : 'nativeRateUnavailable'
  const tooltip = `${caption} — ${label('nativeRatePurpose')}`
  return <span {...dialog.anchorProps} className={css.anchor} data-native-turn-rate="">
    <LegacyStyles name="CodexStatsPills" />
    <Tooltip label={tooltip} side="top" delayMs={200} disabled={dialog.open}>
      <button {...dialog.triggerProps} type="button" className={css.pill} aria-label={tooltip}>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.25">
          <path d="M2 11.5V8m4 3.5v-7m4 7V7m4 4.5V3" />
        </svg>
        <span className={css.label}>{caption}</span>
      </button>
    </Tooltip>
    {dialog.open && <RelayAnchoredPanel dialog={dialog} label={label('nativeRateTitle')} className={css.panel}>
      <div className={css.title}>{label('nativeRateTitle')}</div>
      <dl className={css.details}>
        <dt>{label('nativeRateModel')}</dt><dd>{current?.model ?? label('statsRateUnknown')}</dd>
        <dt>{label('nativeRateOutput')}</dt><dd>{available ? value!.outputTokens!.toLocaleString() : label('statsRateUnknown')}</dd>
        <dt>{label('nativeRateDuration')}</dt><dd>{available ? label('nativeRateSeconds', { seconds: value!.durationMs! / 1000 }) : label('statsRateUnknown')}</dd>
        <dt>{label('nativeRateTitle')}</dt><dd>{available ? `${rate} tok/s` : label('statsRateUnknown')}</dd>
      </dl>
      <p className={css.note}>{label('nativeRatePurpose')}</p>
      {!available && <p className={css.note}>{label(reason)}</p>}
    </RelayAnchoredPanel>}
  </span>
}
