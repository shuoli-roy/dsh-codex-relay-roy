/*
 * MODIFIED FOR dsh-codex-native-wsl (2026): display-only fork of the compact
 * Codex Connect quota indicator. Removed its OAuth status fetch, provider/model
 * directory subscription, polling, and Spark/model-to-bucket selection; the
 * owning relay supplies only sanitized native WSL App Server quota windows.
 * Original: dsh-codex-connect, Copyright 2026 Frank Song; upstream dsh-codex,
 * Copyright 2026 Yan-Zero. Apache License, Version 2.0.
 * Pinned source: https://github.com/franksong2702/dsh-codex-connect/blob/94e12483cd908b7852c255c51dd668400fb8e205/src/client/OpenAICodexQuotaIndicator.tsx
 * See docs/licenses/codex-connect-LICENSE and docs/licenses/codex-connect-NOTICE.
 */

import { useId, useState } from 'react'

export interface CodexQuotaWindow {
  readonly kind: 'weekly' | 'fiveHour'
  /** The remaining percentage as supplied by the owning WSL relay, in [0, 100]. */
  readonly remainingPercent: number
  /** App Server Unix timestamp in SECONDS, not milliseconds. */
  readonly resetsAt?: number
}

export interface OpenAICodexQuotaIndicatorProps {
  /** Validated native WSL account/rateLimits/read windows; never another plugin's account data. */
  readonly quotas: readonly CodexQuotaWindow[]
  readonly labels: {
    /** Compact bucket labels, normally "7d" and "5h". */
    readonly weekly: string
    readonly fiveHour: string
    /** Receives an already locale-formatted, at-most-one-decimal number (without %). */
    readonly remaining: (percent: string) => string
    /** Receives a locally formatted reset date/time. */
    readonly resets: (time: string) => string
  }
}

const QUOTA_PROGRESS_WIDTH_PX = 48
const QUOTA_PROGRESS_TRACK_HEIGHT_PX = 6

type QuotaProgressColor = 'green' | 'yellow' | 'orange' | 'red'

function quotaProgressColor(remainingPercent: number): {
  readonly name: QuotaProgressColor
  readonly value: string
} {
  if (remainingPercent >= 60) {
    return { name: 'green', value: 'var(--dsw-alias-state-success-primary, #22c55e)' }
  }
  if (remainingPercent >= 40) {
    return { name: 'yellow', value: 'var(--dsw-alias-state-warn-primary, #eab308)' }
  }
  if (remainingPercent >= 20) {
    return { name: 'orange', value: '#f97316' }
  }
  return { name: 'red', value: 'var(--dsw-alias-state-error-primary, #ef4444)' }
}

function validResetAt(value: unknown): value is number {
  // Reject accidental millisecond epochs (and implausible years beyond 9999).
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
    && value <= 253_402_300_799 && Number.isFinite(new Date(value * 1_000).getTime())
}

/** Format a server-declared Unix-second reset in the user's local timezone. */
function formatResetAt(value: unknown): string | undefined {
  if (!validResetAt(value)) return undefined
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value * 1_000))
}

function validWindow(value: unknown): value is CodexQuotaWindow {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const window = value as Partial<Record<keyof CodexQuotaWindow, unknown>>
  return (window.kind === 'weekly' || window.kind === 'fiveHour')
    && typeof window.remainingPercent === 'number'
    && Number.isFinite(window.remainingPercent)
    && window.remainingPercent >= 0 && window.remainingPercent <= 100
    && (window.resetsAt === undefined || validResetAt(window.resetsAt))
}

/** Render only the windows selected by the relay; never read OAuth or model state here. */
export function OpenAICodexQuotaIndicator({ quotas, labels }: OpenAICodexQuotaIndicatorProps) {
  const [isHovered, setIsHovered] = useState(false)
  const [isFocused, setIsFocused] = useState(false)
  const tooltipId = useId()
  const seen = new Set<CodexQuotaWindow['kind']>()
  const visible = (Array.isArray(quotas) ? quotas : [])
    .filter((quota): quota is CodexQuotaWindow => validWindow(quota))
    .filter(quota => {
      if (seen.has(quota.kind)) return false
      seen.add(quota.kind)
      return true
    })
    .map(quota => {
      const shortLabel = labels[quota.kind]
      const percent = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(quota.remainingPercent)
      const reset = formatResetAt(quota.resetsAt)
      return {
        ...quota,
        shortLabel,
        summary: `${shortLabel}: ${labels.remaining(percent)}${reset === undefined ? '' : ` · ${labels.resets(reset)}`}`,
      }
    })
  if (visible.length === 0) return null

  const summary = visible.map(quota => quota.summary).join('; ')
  const tooltipVisible = isHovered || isFocused
  return (
    <span
      role="status"
      data-relay-codex-quota={visible.map(quota => quota.kind).join(',')}
      aria-label={summary}
      aria-describedby={tooltipVisible ? tooltipId : undefined}
      tabIndex={0}
      onMouseEnter={() => { setIsHovered(true) }}
      onMouseLeave={() => { setIsHovered(false) }}
      onFocus={() => { setIsFocused(true) }}
      onBlur={() => { setIsFocused(false) }}
      style={{
        display: 'inline-flex',
        width: `${QUOTA_PROGRESS_WIDTH_PX + 22}px`,
        minHeight: '28px',
        position: 'relative',
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'column',
        gap: '3px',
      }}
    >
      {visible.map(quota => {
        const progressColor = quotaProgressColor(quota.remainingPercent)
        return <span
          key={quota.kind}
          aria-hidden="true"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
        >
          <span style={{
            width: 18,
            color: 'var(--dsw-alias-label-tertiary)',
            fontSize: 9,
            lineHeight: '10px',
            textAlign: 'right',
          }}>
            {quota.shortLabel}
          </span>
          <span
            data-relay-codex-quota-track={quota.kind}
            style={{
              display: 'block',
              width: `${QUOTA_PROGRESS_WIDTH_PX}px`,
              height: `${QUOTA_PROGRESS_TRACK_HEIGHT_PX}px`,
              borderRadius: '999px',
              backgroundColor: 'var(--dsw-alias-border-l2)',
              overflow: 'hidden',
            }}
          >
            <span
              data-relay-codex-quota-progress={quota.kind}
              data-relay-codex-quota-color={progressColor.name}
              style={{
                display: 'block',
                width: `${quota.remainingPercent}%`,
                height: '100%',
                borderRadius: 'inherit',
                backgroundColor: progressColor.value,
              }}
            />
          </span>
        </span>
      })}
      {tooltipVisible ? (
        <span
          id={tooltipId}
          role="tooltip"
          data-relay-codex-quota-tooltip={visible.map(quota => quota.kind).join(',')}
          style={{
            position: 'absolute',
            bottom: 'calc(100% + 6px)',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 1000,
            whiteSpace: 'nowrap',
            pointerEvents: 'none',
            padding: '4px 8px',
            borderRadius: '6px',
            backgroundColor: 'var(--dsw-specific-tip, #1f2329)',
            color: 'var(--dsw-alias-label-primary, #ffffff)',
            boxShadow: 'var(--dsw-shadow-lv2, 0 4px 12px rgb(0 0 0 / 12%))',
            fontSize: '12px',
            lineHeight: '18px',
          }}
        >{summary}</span>
      ) : null}
    </span>
  )
}
