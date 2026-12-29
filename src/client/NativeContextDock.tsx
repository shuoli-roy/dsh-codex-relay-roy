import { useEffect, useState } from 'react'
import { sessionPreset } from '../../dsh-client-compat.mjs'
import { createSharedTelemetryReads } from './shared-telemetry.mjs'
import { tokenUsageFingerprint } from './token-usage-presence.mjs'
import { nativeSampleDisplaySource, type CodexRelayControlsProps } from './CodexRelayControls.tsx'
import { DshCodexContextMeter } from './DshCodexContextMeter.tsx'

const read = createSharedTelemetryReads()
const ENDPOINT = '/api/relay/codex/telemetry'
// Version-reviewed public composer marker + standard ring/ARIA geometry. No
// generated class names, private renderer APIs, global projection or DOM edits.
// Slot/Tooltip wrappers and sibling order can vary; scope suppression to the
// composer containing our marker, excluding any wrapper that contains it.
export const NATIVE_CONTEXT_DUPLICATE_SELECTOR = '[data-composer-dock]:has([data-roy-codex-context-dock]) > span:not([data-roy-codex-context-dock]):not(:has([data-roy-codex-context-dock])):has(button[aria-haspopup="dialog"] svg[viewBox="0 0 14 14"] > circle[r="5.5"])'

/** A last native input sample belongs to its binding/model, not the next model
 * selection. Closing/reopening the view never creates a model/account request.
 */
export function NativeContextDock(props: CodexRelayControlsProps) {
  const catalogPreset = props.useSessions(state => sessionPreset(state.byId[props.sessionId]))
  const preset = props.useProjection('agentPreset') ?? catalogPreset
  const usage = tokenUsageFingerprint(props.useProjection('tokenUsage'))
  const key = preset === 'relay-codex' ? String(props.sessionId) : null
  type View = { key: string; model: string | null; context: unknown }
  const [view, setView] = useState<View | null>(null)
  useEffect(() => {
    if (key === null) return
    const controller = new AbortController()
    let pending = false
    const refresh = async () => {
      if (pending || document.hidden || controller.signal.aborted) return
      pending = true
      try {
        const response = await read(`${ENDPOINT}?view=context&sessionId=${encodeURIComponent(key)}`, {
          method: 'GET', credentials: 'same-origin', headers: { accept: 'application/json' },
          cache: 'no-store', signal: controller.signal,
        })
        const value = response.body as Record<string, unknown>
        if (!response.ok || !value || value.sessionId !== key
          || typeof value.hasNativeHistory !== 'boolean'
          || !(value.model === null || typeof value.model === 'string' && value.model.length <= 160)) {
          throw new Error('Invalid native context view')
        }
        if (!controller.signal.aborted) setView({ key, model: value.model as string | null,
          context: value.context })
      } catch {
        if (!controller.signal.aborted) setView({ key, model: null, context: { kind: 'unavailable' } })
      } finally { pending = false }
    }
    void refresh()
    const timer = window.setInterval(() => { void refresh() }, 5000)
    document.addEventListener('visibilitychange', refresh)
    return () => { controller.abort(); window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh) }
  }, [key, usage])
  const current = view?.key === key ? view : null
  let display = nativeSampleDisplaySource(current?.context)
  if (key === null) return null
  if (display.measured === false && display.state === 'unused') {
    display = nativeSampleDisplaySource({ kind: 'unavailable' })
  }
  const label: typeof props.t = (name, args) => {
    // The native context endpoint reports pending only during active compaction.
    const text = props.t(name === 'relayContextPending' ? 'relayContextCompactionPending' : name, args)
    return current?.model && ['relayContextLastSampleDetail', 'relayContextEstimatedSampleDetail'].includes(name)
      ? `${text} (${current.model})` : text
  }
  return <span data-roy-codex-context-dock="">
    <style>{`${NATIVE_CONTEXT_DUPLICATE_SELECTOR}{display:none!important}`}</style>
    <DshCodexContextMeter context={display} label={label} />
  </span>
}
