import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'

export type AccountQuotaValue = { available: false } | {
  fiveHour?: { usedPercent: number; remainingPercent: number; resetsAt?: number }
  weekly?: { usedPercent: number; remainingPercent: number; resetsAt?: number }
}

/** Presentational only: refresh is owned by the account action, never polling. */
export function AccountQuota({ quota, t }: { quota: AccountQuotaValue | null; t: PropsLocale<'relay.codex'>['t'] }) {
  if (!quota) return null
  if ('available' in quota) return <p role="status">{t('relayFastReadError')}</p>
  return <div className="roy-relay-quota" aria-label={t('authRefresh')}>
    {(['fiveHour', 'weekly'] as const).map(name => {
      const window = quota[name]
      const label = t(name === 'fiveHour' ? 'relayFiveHour' : 'relayWeekly')
      if (!window) return <p key={name}>{label}: —</p>
      const reset = window.resetsAt === undefined ? null : new Date(window.resetsAt * 1000)
      return <div key={name} className="roy-relay-quota-window">
        <div className="roy-relay-quota-label"><span>{label}</span><span>{t('relayRemaining', { percent: String(Math.round(window.remainingPercent * 10) / 10) })}</span></div>
        <progress aria-label={label} max={100} value={window.remainingPercent} />
        {reset && Number.isFinite(reset.getTime()) ? <small>{t('relayResets', { time: reset.toLocaleString() })}</small> : null}
      </div>
    })}
  </div>
}
