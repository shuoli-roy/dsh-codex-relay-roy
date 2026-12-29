import type { ConversationMatch, ConversationNodeDefinition } from '@deepseek-ai/dsh-client-ui-conversation/client'
import { legacyGroup } from '../../legacy-preview.mjs'
import type { ChatConversationViewNode } from '@deepseek-ai/dsh-client-ui-chat/client'

export const mediaNode = 'relay-codex-media'
export type MediaBlock = { callId: string, meta?: unknown, content: readonly unknown[] }
export type MediaTurn = { blocks: readonly MediaBlock[] }
declare module '@deepseek-ai/dsh-client-ui-chat/client' {
  interface ChatNodeDataMap { 'relay-codex-media': MediaTurn }
}

// Match only IDs minted by this bundle's live, imported and supplemental paths.
// Leave native tool pairing, ownership, trajectory and collapse settings untouched.
export function isRelayResult(id: unknown, meta: unknown): id is string {
  const group = (meta as { relayMedia?: { v?: number, entries?: unknown } } | undefined)?.relayMedia
  return typeof id === 'string' && /^(?:relay-media:.+|codex:.+:media:call|codex-media:.+:call)$/.test(id)
    && group?.v === 1 && Array.isArray(group.entries) && group.entries.length > 0
}

function blockOf(event: ConversationMatch['event']): MediaBlock | null {
  if (event.type === 'assistant/message') {
    const relayMedia = legacyGroup(event)
    return relayMedia ? { callId: `legacy:${event.seq}`, meta: { relayMedia }, content: [] } : null
  }
  if (event.type !== 'tool/result' || event.surfaceOp !== 'append') return null
  const { message, meta } = event.data
  const callId = message?.source?.callId
  return isRelayResult(callId, meta) ? { callId, meta, content: message.content } : null
}

// The Conversation engine already scopes a definition to one session. Each
// start after the first is folded through update, including paged history.
export const mediaDefinition: ConversationNodeDefinition<MediaTurn> = {
  kind: mediaNode, target: 'chat',
  match: event => {
    if (event.type !== 'tool/result' && event.type !== 'assistant/message') return null
    const block = blockOf(event)
    if (!block) return null
    const { threadId, turnId } = (block.meta as { relayMedia: { threadId?: unknown, turnId?: unknown } }).relayMedia
    const id = Number.isSafeInteger(event.data.turn) && typeof threadId === 'string' && typeof turnId === 'string'
      ? JSON.stringify([event.data.turn, threadId, turnId]) : block.callId
    return { id, role: 'start' }
  },
  start: (_, { event }) => {
    const block = blockOf(event)
    return { blocks: block ? [block] : [] }
  },
  update: ({ state }, { event }) => {
    const next = blockOf(event)
    if (!next || state.blocks.some(block => block.callId === next.callId)) return state
    return { blocks: [...state.blocks, next] }
  },
  buildViewNode(context): ChatConversationViewNode | null {
    if (!context.start || !context.state) return null
    return {
      key: context.key, kind: mediaNode, id: context.id, target: 'chat',
      anchorSeq: context.start.event.seq, location: context.start.location,
      visibility: 'visible', groupTree: 'turn', data: context.state,
    }
  },
}
