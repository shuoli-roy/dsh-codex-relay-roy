import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-model-selection/client'
export function sessionPreset(session: { agentPreset?: string | null; projectionValues?: { agentPreset?: string | null } } | undefined): string | null | undefined
export interface CurrentSessionSelection {
  getSnapshot(): Readonly<{ current: string | undefined }>
  subscribe(listener: () => void): () => void
}
export function sessionSelection(ctx: unknown): CurrentSessionSelection
export function openDshSession(ctx: unknown, sessionId: string): void | Promise<void>
export function modelDirectory(ctx: unknown, sessionId: string): Pick<ReturnType<Context['modelDirectories']['directoryFor']>, 'load' | 'select'>
