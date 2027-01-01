import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { definePlugin } from "./internal/plugin-sdk.mjs";
import { CodexDshAdapter, CODEX_PROVIDER } from "./codex-adapter.js";
import { CodexWorkspaceImporter } from "./codex-import.mjs";
import { CodexHistorySynchronizer } from "./codex-history-sync.mjs";
import { registerCodexImportRoute } from "./codex-import-route.js";
import { registerCodexSyncRoute } from "./codex-sync-route.js";
import { CodexLinkStore } from "./codex-link-store.js";
import { CODEX_APP_DYNAMIC_TOOLS, handleCodexServerRequest } from "./codex-tools.js";
import { DshCodexImportTarget } from "./dsh-import-target.js";
import { registerCodexStatusRoute } from "./codex-status-route.js";
import { registerCodexRelayControlRoute } from "./codex-relay-control-route.js";
import { CodexRelayControl } from "./codex-relay-control.mjs";
import { registerCodexCliSettingsRoute } from "./codex-cli-settings-route.js";
import { registerCodexRelayAuthRoutes } from "./codex-relay-auth-route.js";
import { CodexOptionalServices } from "./codex-optional-services.mjs";
import { registerCodexNetworkRoutes } from "./codex-network-route.js";
import { registerCodexMaintenanceRoutes } from "./codex-cli-maintenance-route.js";
import { registerRoyCodexPerformanceProjection } from "./codex-performance-projection.mjs";
import { registerMediaRoutes } from './media-route.mjs';
import { createWorkbench } from './turn-workbench.mjs';
import { registerWorkbenchRoutes } from './turn-routes.mjs';

export function createDshCodexPlugin(ctx, config = {}) {
  return definePlugin({
    manifest: {
      id: "relay.dsh.codex", version: "1.0.0",
      provides: { "relay.dsh.codex.v1": "1.0.0" },
      requires: { "relay.execution.codex.v1": "^1.0.0" },
      optional: { "relay.terminal.codex.v1": "^1.0.0" },
      permissions: ["dsh:llm", "dsh:agents", "dsh:web-server"],
    },
    async activate({ capabilities, defer }) {
      const runtime = capabilities.require("relay.execution.codex.v1");
      const terminal = capabilities.optional("relay.terminal.codex.v1");
      const resolveAgent = createAgentLookup(ctx);
      const linkStore = new CodexLinkStore(resolveLinkPath(config.codexLinkPath));
      const adapter = new CodexDshAdapter({
        runtime, ready: runtime.whenReady(),
        questionContext: ctx,
        linkStore,
        attachments: ctx.attachments, logger: ctx.logger,
        dynamicTools: CODEX_APP_DYNAMIC_TOOLS,
        executionGuidance: config.codexExecutionGuidance !== false,
        executionMode: config.codexExecutionMode ?? "enhanced",
      });
      defer(() => adapter.disposeInteractions());
      const target = new DshCodexImportTarget({ ctx, runtime, adapter, media:adapter.media, logger: ctx.logger });
      defer(registerMediaRoutes(ctx,adapter));
      const workbench=createWorkbench({ctx,adapter,runtime});
      adapter.workbench=workbench;
      defer(()=>workbench.dispose());
      defer(registerWorkbenchRoutes(ctx,workbench));
      const importer = new CodexWorkspaceImporter({
        runtime,
        adapter,
        target,
        logger: ctx.logger,
      });
      const synchronizer = new CodexHistorySynchronizer({ adapter, target });
      defer(ctx.llm.registerAdapter([CODEX_PROVIDER], adapter));
      // Pure, numeric-only custom view; never replaces SDK statistics or billing.
      defer(registerRoyCodexPerformanceProjection(ctx));
      // Status is read-only and remains available when WSL startup fails.
      // All App Server-dependent routes are one reversible, readiness-gated
      // sub-state; a missing capability must never tear down DSH Web.
      defer(registerCodexStatusRoute(ctx, { runtime, adapter }));
      // Anonymous Linux diagnostics share status/auth lifecycle, not optional
      // model readiness. The capability itself requires a verified distro/HOME.
      defer(registerCodexNetworkRoutes(ctx, { runtime }));
      // Independent of account/model readiness; never installs on activation.
      if (typeof runtime.maintenanceContext === "function") defer(registerCodexMaintenanceRoutes(ctx, { runtime }));
      const controls = typeof runtime.request === "function" ? new CodexRelayControl({
        runtime, adapter, getAgent: sessionId => ctx.agents.get(sessionId),
      }) : null;
      // The account status/settings page must stay usable after a failed model
      // catalog or WSL startup. The auth service itself checks native readiness.
      if (controls) {
        defer(registerCodexRelayAuthRoutes(ctx, { runtime, onAccountChange: () => controls.invalidateAccount() }));
        if (typeof runtime.subscribeNotification === "function") defer(runtime.subscribeNotification(message => {
          if (message?.method === "account/rateLimits/updated") controls.invalidateQuota();
        }));
      }
      const optional = new CodexOptionalServices({
        runtime, adapter, getAgent: sessionId => ctx.agents.get(sessionId), logger: ctx.logger,
        register: [
          () => registerCodexImportRoute(ctx, {
            importer, token: config.codexImportToken ?? process.env.RELAY_CODEX_IMPORT_TOKEN,
          }),
          () => registerCodexSyncRoute(ctx, {
            synchronizer, token: config.codexImportToken ?? process.env.RELAY_CODEX_IMPORT_TOKEN,
          }),
          () => registerCodexRelayControlRoute(ctx, { runtime, adapter, controls }),
          () => registerCodexCliSettingsRoute(ctx, { runtime }),
        ],
      });
      defer(optional.start());
      defer(runtime.subscribeRequest((request) => {
        void handleCodexServerRequest(ctx, { adapter, runtime, request })
          .catch(() => ctx.logger.error('Relay failed to handle a Codex interaction.'));
      }));
      if (terminal) registerOptionalTerminalProvider(ctx, defer, terminal);
      defer(ctx.on("llm/stream", (options, next) => {
        if (options.purpose || !options.sessionId) return next();
        const agent = ctx.agents.get(options.sessionId);
        return agent && adapter.servesAgent(agent) ? adapter.stream(options) : next();
      }, { global: true, prepend: true }));
      defer(ctx.on("agent/created", ({ agent }) => { adapter.attachAgent(agent); }));
      defer(ctx.on("agent-preset/selected", (sessionId, preset) => {
        const agent = ctx.agents.get(sessionId);
        if (agent) adapter.attachAgent(agent, preset);
      }, { global: true }));
      defer(ctx.on("agent/disposed", ({ agent }) => {
        if (adapter.agents.get(String(agent.id)) === agent) adapter.detachAgent(agent.id);
      }));
      for (const agent of ctx.agents.list()) adapter.attachAgent(agent);
      return { capabilities: { "relay.dsh.codex.v1": Object.freeze({ provider: CODEX_PROVIDER }) } };
    },
  });
}

function registerOptionalTerminalProvider(ctx, defer, terminal) {
  const fiber = ctx.inject(["relayTerminalProviders"], (scope) => {
    if (scope.relayTerminalProviders.apiVersion !== 1) {
      throw new Error(`Codex requires terminal provider API v1, received ${scope.relayTerminalProviders.apiVersion}`);
    }
    scope.effect(() => scope.relayTerminalProviders.register({
      id: "codex-app-server",
      title: "Codex App Server",
      whenReady: () => terminal.whenReady(),
      request: (method, params, options) => terminal.request(method, params, options),
      subscribeNotification: listener => terminal.subscribeNotification(listener),
    }), "relay Codex terminal provider");
  });
  defer(() => fiber.dispose());
}

function createAgentLookup(ctx) {
  const lookup = ctx.typert.lookups.get("agent");
  if (!lookup) throw new Error("Codex requires DSH's configured shared Agent lookup");
  return async (sessionId) => {
    const agent = await lookup.resolve(sessionId);
    if (!agent) throw new Error(`session ${sessionId} was not found`);
    return agent;
  };
}

function resolveLinkPath(value) {
  const configured = value ?? process.env.RELAY_CODEX_LINK_PATH;
  return configured ? resolve(configured) : join(homedir(), ".relay", "codex-dsh-links.json");
}
