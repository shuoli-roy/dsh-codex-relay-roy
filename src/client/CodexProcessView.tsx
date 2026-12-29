import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'

type ProcessProps = PropsRuntime<'conversation.chat.node', 'relay-codex-process'>

/**
 * Defensive fallback for an already projected process node. Persisted assistant
 * text, images, reasoning and tools must render through their native owners,
 * never through a second turn-wide body with an independent collapse state.
 * The installer no longer registers this renderer or its projection definition.
 */
export function CodexProcessView(_props: ProcessProps): null {
  return null
}
