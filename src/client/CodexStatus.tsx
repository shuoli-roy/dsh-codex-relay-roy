import { LegacyStyles } from './LegacyStyles.tsx'
import { useEffect, useState, type ReactNode } from 'react'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import { sessionPreset } from '../../dsh-client-compat.mjs'
import { fetchCodexStatus, statusLocaleKey, type CodexConnectionStatus } from './codex-status-client.mjs'
import css from './AdvancedDebug.module.css'

interface EmptyInjected {}

type CodexStatusBadgeProps = PropsRuntime<'conversation.session.header.actions'>
  & PropsLocale<'relay.codex'>
  & InjectFace<EmptyInjected>

export function useCodexStatus(sessionId?: string, enabled = true): CodexConnectionStatus | null {
  const [snapshot, setSnapshot] = useState<{ owner?: string; status: CodexConnectionStatus } | null>(null)
  useEffect(() => {
    const setStatus = (status: CodexConnectionStatus | null) => setSnapshot(status ? { owner: sessionId, status } : null)
    if (!enabled) {
      setStatus(null)
      return
    }
    let active = true
    const refresh = (): void => {
      void fetchCodexStatus(sessionId).then(value => {
        if (active) setStatus(value)
      }).catch(() => {
        if (active) setStatus({
          state: 'connection-failed',
          code: 'CODEX_STATUS_UNAVAILABLE',
          message: 'DSH could not read Codex connection status.',
          action: 'Restart DSH and try again.',
          changedAt: Date.now(),
        })
      })
    }
    refresh()
    const timer = window.setInterval(refresh, 5_000)
    window.addEventListener('focus', refresh)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [sessionId, enabled])
  return enabled && snapshot?.owner === sessionId ? snapshot?.status ?? null : null
}

export function CodexStatusBadge({ sessionId, useSessions, t }: CodexStatusBadgeProps): ReactNode {
  const preset = useSessions((state: SessionListState) => sessionPreset(state.byId[sessionId]))
  const status = useCodexStatus(String(sessionId), preset === 'relay-codex')
  if (preset !== 'relay-codex' || status === null) return null
  if (status.state === 'connected') {
    const issue = 'questionIssue' in status ? status.questionIssue : undefined
    const key = issue === 'unconfirmed' ? 'questionDeliveryUnknown' : issue === 'expired' ? 'questionExpired'
      : issue === 'unavailable' ? 'questionUnavailable' : null
    return key ? <span role="status" title={t(key)} className={`${css.statusBadge} ${css.statusError}`}>
      <LegacyStyles name="AdvancedDebug" />{t(key)}
    </span> : null
  }
  return (
    <span
      className={`${css.statusBadge} ${status.state === 'rebind-required' ? css.statusRebind : css.statusError}`}
      title={`${status.message} ${status.action ?? ''}`.trim()}
      data-codex-status={status.state}
    >
      <LegacyStyles name="AdvancedDebug" />
      {t(statusLocaleKey(status))}
    </span>
  )
}
