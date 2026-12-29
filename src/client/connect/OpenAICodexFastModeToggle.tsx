/*
 * Copyright 2026 Frank Song (Codex Connect component; original visual design).
 * Copyright 2026 Yan-Zero (upstream attribution retained from Codex Connect's Apache-2.0 license).
 * Licensed under the Apache License, Version 2.0; see docs/licenses/codex-connect-LICENSE.
 * Source: https://github.com/franksong2702/dsh-codex-connect/blob/94e12483cd908b7852c255c51dd668400fb8e205/src/client/OpenAICodexFastModeToggle.tsx
 * Codex Connect version: 0.1.0-alpha.4.42.
 * MODIFIED for the native WSL relay: removed Codex Connect's provider eligibility,
 * session store, OAuth-specific state and Fast endpoint requests. The parent owns
 * native telemetry and requests; this component renders its supplied state only.
 */
import { useId, useState } from 'react'

const FAST_MODE_ACTIVE_COLOR = '#f97316'

export interface OpenAICodexFastModeToggleProps {
  enabled: boolean
  pending: boolean
  label: string
  onToggle: () => void
}

/** The Codex Connect lightning control, adapted to the parent's native relay state. */
export function OpenAICodexFastModeToggle({
  enabled,
  pending,
  label,
  onToggle,
}: OpenAICodexFastModeToggleProps) {
  const [tooltipVisible, setTooltipVisible] = useState(false)
  const tooltipId = useId()

  return (
    <span
      onMouseEnter={() => { setTooltipVisible(true) }}
      onMouseLeave={() => { setTooltipVisible(false) }}
      onFocus={() => { setTooltipVisible(true) }}
      onBlur={() => { setTooltipVisible(false) }}
      style={{
        display: 'inline-flex',
        position: 'relative',
        width: 30,
        height: 30,
      }}
    >
      <button
        type="button"
        data-relay-codex-fast-mode={enabled ? 'on' : 'off'}
        aria-label={label}
        aria-describedby={tooltipVisible ? tooltipId : undefined}
        aria-pressed={enabled}
        aria-busy={pending}
        disabled={pending}
        onClick={() => { if (!pending) onToggle() }}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 30,
          height: 30,
          padding: 0,
          border: 0,
          borderRadius: 8,
          background: 'transparent',
          color: enabled ? FAST_MODE_ACTIVE_COLOR : 'var(--dsw-alias-label-secondary)',
          cursor: pending ? 'default' : 'pointer',
          opacity: pending ? 0.6 : 1,
        }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path
            data-relay-codex-fast-mode-bolt={enabled ? 'filled' : 'outline'}
            d="M13.1 2.75 5.35 13.1h5.8l-.95 8.15 8.45-11.2h-5.9l.35-7.3Z"
            fill={enabled ? 'currentColor' : 'none'}
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      {tooltipVisible && (
        <span
          id={tooltipId}
          role="tooltip"
          style={{
            position: 'absolute',
            left: '50%',
            bottom: 'calc(100% + 8px)',
            zIndex: 1000,
            transform: 'translateX(-50%)',
            padding: '4px 8px',
            borderRadius: 6,
            background: 'var(--dsw-specific-tip, #1f2329)',
            boxShadow: 'var(--dsw-shadow-lv2)',
            color: 'var(--dsw-alias-label-primary, #fff)',
            fontSize: 12,
            lineHeight: '18px',
            whiteSpace: 'nowrap',
            pointerEvents: 'none',
          }}
        >
          {label}
        </span>
      )}
    </span>
  )
}
