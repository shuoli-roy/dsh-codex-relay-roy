import { createElement } from 'react'
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type { ConnectionHandle } from '@deepseek-ai/dsh-client-connection/client'
import type { ChatNodeOwnerProps } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { SettingsSectionOwnerProps } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { SidebarFooterActionOwnerProps } from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-client-ui-model-selection/client'
import { AdvancedDebugPreference } from '../../advanced-debug-preference.mjs'
import { openDshSession, sessionSelection } from '../../dsh-client-compat.mjs'
import { installModelSelection, type ModelSelectionContext } from '../../model-selection.mjs'
import {
  AdvancedDebugGuard,
  AdvancedDebugSection,
  HiddenSessionLogAction,
  type AdvancedDebugInjected,
} from './AdvancedDebug.tsx'
import { CodexActivityView, GroupedCodexToolActivityView } from './CodexActivityView.tsx'
import { installProcessPresentation } from './process-presentation.tsx'
import { installRelayMedia } from './RelayMedia.tsx'
import { CODEX_ACTIVITY_TOOL } from '../../codex-activity-wire.mjs'
import { codexActivityDefinition } from './codex-activity.ts'
import { en, zh, type CodexLocaleKey } from './locales.ts'
import { WorkspaceImportController } from './workspace-import-controller.ts'
import { CodexStatusBadge } from './CodexStatus.tsx'
import {
  importCodexWorkspace,
  refreshImportedWorkspace,
  scanCodexWorkspace,
} from './workspace-import-client.mjs'
import { observeSessionOpen, syncOpenedCodexSessionAndRefresh } from './session-open-sync.mjs'
import { conversationEvents, withConversationRuntime } from './compatible-runtime.ts'
import { CodexCard } from './CodexCard.tsx'
import { CodexRelayControls } from './CodexRelayControls.tsx'
import { NativeContextDock } from './NativeContextDock.tsx'
import { installWorkbench } from './TurnWorkbench.tsx'
import { installCodexStats } from './install-codex-stats.mjs'
import { CODEX_SETTINGS_NAMESPACE, CodexCardController, type CodexSettings } from './codex-card-controller.ts'

type DshSlotContractAnchors =
  | ChatNodeOwnerProps
  | SettingsSectionOwnerProps
  | SidebarFooterActionOwnerProps

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    'relay.codex': CodexLocaleKey
  }
}

export const inject = ['slots', 'theme', 'locale', 'sessions', 'workspaces', 'connection', 'configForms', 'uiSession', 'uiWorkspace']

export function apply(ctx: ClientContext): () => void {
  const advancedDebug = applyAdvancedDebug(ctx)
  applySessionOpenSync(ctx)
  applyConnectionStatus(ctx)
  applyRuntimeSettings(ctx)
  applyComposerControls(ctx)
  return withConversationRuntime(ctx, inner => {
    applyActivityPresentation(inner)
    installRelayMedia(inner)
    installProcessPresentation(inner, advancedDebug)
    return installModelSelection(inner as ModelSelectionContext, 'relay-codex', 'relay-codex', 'relay-claude')
  })
}

function applyComposerControls(ctx: ClientContext): void {
  // Preserve the actual stock stats component and its billing/count/time seats;
  // only a Codex-specific render prop masks unscoped historical decode ratios.
  installCodexStats(ctx)
  ctx.inject(['slots', 'modelDirectories'], scope => {
    scope.slots.inject('conversation.input.right', () => scope.slots.register({
      name: 'conversation.input.right',
      id: 'dsh-codex-relay-controls',
      order: 10,
      locale: 'relay.codex',
      inject: sessionId => ({ directory: scope.modelDirectories.directoryFor(sessionId).store }),
    }, CodexRelayControls))
    // Official stats is order 0 below the composer card. Keep the native Codex
    // ring directly after it; only its dialog is portaled. No DOM relocation or model-seat edits.
    scope.slots.inject('conversation.composer.dock', () => scope.slots.register({
      name: 'conversation.composer.dock',
      id: 'roy-codex-context',
      order: 10,
      locale: 'relay.codex',
      inject: sessionId => ({ directory: scope.modelDirectories.directoryFor(sessionId).store }),
    }, NativeContextDock))
    installWorkbench(scope)
  })
}

/** Register a feature-owned settings section; ui-settings owns the shared form.
 * DSH 0.4 removed `settings.plugins.tab`: `settings.section` entries appear in
 * Settings and are also listed on the Plugins page for this bundle. */
export function applyRuntimeSettings(ctx: ClientContext): void {
  const connection = ctx.get('connection') as ConnectionHandle
  const card = new CodexCardController(
    ctx.configForms.get<CodexSettings>(CODEX_SETTINGS_NAMESPACE), undefined, connection.rpc,
  )
  const face = card.inject()
  const workspaceImport = new WorkspaceImportController({
    workspaces: ctx.workspaces.list, sessions: sessionSelection(ctx), runtime: face.hooks.codexCard,
    scan: cwd => scanCodexWorkspace(cwd),
    run: (cwd, threadIds, onProgress) => importCodexWorkspace(cwd, { threadIds, onProgress }),
    refresh: () => refreshImportedWorkspace(ctx.sessions, ctx.workspaces),
  })
  ctx.effect(() => () => { workspaceImport.dispose(); card.dispose() }, 'relay-codex: settings controllers')
  const t = ctx.locale.bind('relay.codex')
  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section',
    id: CODEX_SETTINGS_NAMESPACE,
    order: 20,
    label: () => t('runtimeTitle'),
    locale: 'relay.codex',
    inject: () => ({ ...face, workspaceImport }),
  }, CodexCard))
}

function applyActivityPresentation(ctx: ClientContext): void {
  ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({
    name: 'tool.call.toolview',
    key: CODEX_ACTIVITY_TOOL,
  }, GroupedCodexToolActivityView))
  conversationEvents(ctx).register(codexActivityDefinition)
  ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
    name: 'conversation.chat.node',
    key: 'relay-codex-activity',
  }, CodexActivityView))
}

function applyConnectionStatus(ctx: ClientContext): void {
  ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register({
    name: 'conversation.session.header.actions',
    id: 'relay-codex-connection-status',
    order: -19,
    locale: 'relay.codex',
  }, CodexStatusBadge))
}

function applySessionOpenSync(ctx: ClientContext): void {
  const selected = sessionSelection(ctx)
  ctx.effect(() => observeSessionOpen(
    {
      getSnapshot: () => ({ sessionId: selected.getSnapshot().current }),
      subscribe: listener => selected.subscribe(listener),
    },
    (sessionId, isLatestSelection) => syncOpenedCodexSessionAndRefresh(
      sessionId,
      () => refreshImportedWorkspace(ctx.sessions, ctx.workspaces),
      fetch,
      rebuiltSessionId => openDshSession(ctx, rebuiltSessionId),
      undefined,
      isLatestSelection,
    ),
    error => console.warn('Codex open-time history sync failed:', error),
  ), 'relay-codex: open-time history sync')
}

function applyAdvancedDebug(ctx: ClientContext): AdvancedDebugPreference {
  ctx.effect(() => ctx.locale.register('relay.codex', { zh, en }), 'relay-codex: dictionaries')
  const t = ctx.locale.bind('relay.codex')
  const advancedDebug = new AdvancedDebugPreference()
  const hooks: Pick<AdvancedDebugInjected, 'hooks'> = { hooks: { advancedDebug } }
  ctx.effect(() => () => { advancedDebug.dispose() }, 'relay-codex: advanced debug preference')
  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section', id: 'relay-codex-advanced-debug', order: 90,
    label: () => t('advancedNav'), locale: 'relay.codex',
    inject: (): AdvancedDebugInjected => ({ ...hooks, setAdvancedDebug: enabled => { advancedDebug.set(enabled) } }),
  }, AdvancedDebugSection))
  ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register({
    name: 'conversation.session.header.actions', id: 'relay-codex-advanced-debug-guard', order: -20,
    inject: () => hooks,
  }, AdvancedDebugGuard))
  ctx.slots.inject('conversation.session.header.utilities', () => {
    let removeShadow: (() => void) | undefined
    const reconcile = (): void => {
      if (advancedDebug.getSnapshot()) {
        removeShadow?.(); removeShadow = undefined
      } else if (removeShadow === undefined) {
        removeShadow = ctx.slots.register({
          name: 'conversation.session.header.utilities', id: 'session-log-download', priority: -100,
        }, HiddenSessionLogAction)
      }
    }
    const unsubscribe = advancedDebug.subscribe(reconcile); reconcile()
    return () => { unsubscribe(); removeShadow?.() }
  })
  return advancedDebug
}
