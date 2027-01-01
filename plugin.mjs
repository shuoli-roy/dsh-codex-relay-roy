import { EventEmitter } from "node:events";
import { definePlugin } from "./internal/plugin-sdk.mjs";
import { CodexAppServerClient, RELAY_CODEX_APP_SERVER_ARGS } from "./app-server-client.mjs";
import { CodexSessionRuntime } from "./session-runtime.mjs";
import { toWslHostPath } from "./wsl-path.mjs";
import { normalizeWslNetworkSettings, networkSelectionFingerprint } from "./codex-network-config.mjs";
import { isVerifiedWslNetworkRuntime, wslApiKeyStamp, revealWslApiKey } from "./wsl-runtime.mjs";
import { CodexNetworkDiagnostics, networkError } from "./codex-network.mjs";
import { maintenanceError, maintenanceFingerprint } from "./codex-cli-maintenance.mjs";

// Process-wide fence: two Host entries/profiles can resolve to the same CLI.
// No relay turn/login/reload may start while any selected CLI is being changed.
const maintenanceControllers = new Set();
let maintenanceOwner = null;

export const CODEX_EXECUTION_CAPABILITY = "relay.execution.codex.v1";
export const CODEX_TERMINAL_CAPABILITY = "relay.terminal.codex.v1";

export function createCodexExecutionPlugin(config = {}) {
  const controller = config.controller ?? new CodexRuntimeController(config);
  return definePlugin({
    manifest: {
      id: "relay.execution.codex",
      version: "1.0.0",
      provides: {
        [CODEX_EXECUTION_CAPABILITY]: "1.0.0",
        [CODEX_TERMINAL_CAPABILITY]: "1.0.0",
      },
      optional: { "relay.logging.v1": "^1.0.0" },
      permissions: ["process:codex-app-server", "filesystem:workspace"],
    },
    activate({ capabilities, defer }) {
      const logger = config.logger ?? capabilities.optional("relay.logging.v1") ?? console;
      controller.logger = logger;
      controller.onReload = config.onReload;
      const ready = controller.start(config.command);
      defer(() => controller.close());
      void ready.catch((error) => {
        if (controller.closed && error?.code === "CODEX_APP_SERVER_START_CANCELLED") return;
        const detail = error?.details ?? error?.cause?.details ?? {};
        const context = [
          detail.phase && `phase=${detail.phase}`,
          detail.exitCode != null && `exit=${detail.exitCode}`,
          detail.signal && `signal=${detail.signal}`,
          detail.spawnCode && `spawn=${detail.spawnCode}`,
          detail.rpcCode != null && `rpc=${detail.rpcCode}`,
          detail.stderrTail && `stderr=${detail.stderrTail}`,
        ].filter(Boolean).join("; ");
        logger.error?.(`DSH-Codex Relay unavailable [${error?.code ?? "CODEX_APP_SERVER_CONNECTION_FAILED"}]: `
          + `${error?.message ?? error}${context ? ` (${context})` : ""}`);
      });

      return {
        capabilities: {
          [CODEX_EXECUTION_CAPABILITY]: executionCapability(controller),
          [CODEX_TERMINAL_CAPABILITY]: terminalCapability(controller),
        },
      };
    },
  });
}

export class CodexRuntimeController extends EventEmitter {
  constructor(config = {}) {
    super();
    this.config = { ...config };
    maintenanceControllers.add(this);
    this.cwd = config.cwd ?? process.cwd();
    this.current = null;
    this.ready = null;
    this.started = false;
    this.closed = false;
    this.reloadPromise = null;
    this.switching = false;
    this.desiredCommand = undefined;
    this.logger = console;
    this.onReload = null;
    this.reloadLocks = new Set();
    this.reloadWaiters = new Set();
    this.selectionGeneration = 0;
    // Until a native launch is confirmed, inherit is the unchanged baseline;
    // pending=true explicitly prevents this from acknowledging a requested proxy.
    this.appliedNetwork = { mode: "inherit" };
    this.network = new CodexNetworkDiagnostics({ context: () => this.networkContext(), run: config.networkRun });
  }

  async start(command) {
    if (maintenanceOwner) throw maintenanceError("CODEX_MAINTENANCE_BUSY");
    if (this.started) return this.ready;
    this.started = true;
    command = normalizeRuntimeSelection(command);
    this.desiredCommand = command;
    const entry = this.createCandidate(command, this.createClient(command));
    this.current = entry;
    this.ready = entry.ready;
    this.attach(entry);
    try {
      await entry.ready;
      this.confirmAppliedNetwork(entry);
      if (!this.closed && this.current === entry) this.emit("connectionStatus", this.status());
    } catch (error) {
      await entry.runtime.close().catch(() => {});
      throw error;
    }
    if (!this.closed && !sameRuntimeSelection(this.desiredCommand, command)) {
      void this.reload(this.desiredCommand).catch((error) => this.logReloadFailure(error));
    }
    return entry.ready;
  }

  /** Hold an explicitly started native auth flow across a settings reload. */
  acquireReloadLock(reason = "native operation") {
    if (maintenanceOwner) throw maintenanceError("CODEX_MAINTENANCE_BUSY");
    if (this.closed || this.switching || this.started && !sameRuntimeSelection(this.desiredCommand, this.current?.command)) {
      throw Object.assign(new Error("Codex runtime is closing or switching."), { code: "CODEX_AUTH_BUSY" });
    }
    // Exclude sign-in/out or credential refresh in either direction while an
    // explicit picker lookup uses a second native process. Never gate Turns.
    // Unlike browser OAuth, a key mutation is synchronous native state change.
    // Exclude turns, imports, competing mutations and catalog lookups both ways.
    for (const item of maintenanceControllers) {
      if ((reason === 'codex-auth-api-key' && (item.reloadLocks.size || !item.isReloadSafe()))
        || [...item.reloadLocks].some(lock => lock.reason === 'codex-auth-api-key')) {
        throw Object.assign(new Error('A native operation is in progress.'), { code: 'CODEX_AUTH_BUSY', statusCode: 409 });
      }
    }
    const catalog = reason === 'codex:catalog-refresh';
    const auth = String(reason).startsWith('codex-auth-');
    if (catalog || auth) {
      for (const controller of maintenanceControllers) {
        for (const current of controller.reloadLocks) {
          if (current.reason === 'codex:catalog-refresh' || (catalog && current.reason?.startsWith('codex-auth-'))) {
            throw Object.assign(new Error('Codex account or model refresh is busy.'), { code: catalog ? 'CODEX_CLI_WRITE_BUSY' : 'CODEX_AUTH_BUSY', statusCode: 409 });
          }
        }
      }
    }
    const lock = { reason: String(reason).slice(0, 120) };
    this.reloadLocks.add(lock);
    this.emit("reloadLockChanged");
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.reloadLocks.delete(lock);
      this.emit("reloadLockChanged");
    };
  }

  isReloadSafe() {
    return this.reloadLocks.size === 0 && this.isRuntimeReloadSafe(this.current?.runtime);
  }

  isRuntimeReloadSafe(runtime) {
    return runtime?.isReloadSafe?.() ?? true;
  }

  waitForReloadSafety(runtime) {
    if (this.closed || this.reloadLocks.size === 0 && this.isRuntimeReloadSafe(runtime)) return null;
    return new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        runtime?.off("change", check);
        this.off("reloadLockChanged", check);
        this.reloadWaiters.delete(finish);
        resolve();
      };
      const check = () => {
        if (this.closed || this.reloadLocks.size === 0 && this.isRuntimeReloadSafe(runtime)) finish();
      };
      this.reloadWaiters.add(finish);
      runtime?.on("change", check);
      this.on("reloadLockChanged", check);
      check();
    });
  }

  wakeReloadWaiters() {
    for (const finish of [...this.reloadWaiters]) finish();
  }

  async reload(command) {
    command = normalizeRuntimeSelection(command);
    if (!sameRuntimeSelection(command, this.desiredCommand)) this.selectionGeneration++;
    this.desiredCommand = command;
    if (!this.started || this.closed) return;
    if (this.reloadPromise) return this.reloadPromise;
    let succeeded = false;
    this.selectionFailed = false;
    this.reloadPromise = this.processReload().then((result) => {
      succeeded = true;
      return result;
    }, error => {
      this.selectionFailed = true;
      throw error;
    }).finally(() => {
      this.reloadPromise = null;
      if (succeeded && !this.closed && !sameRuntimeSelection(this.desiredCommand, this.current?.command)) {
        void this.reload(this.desiredCommand).catch((error) => this.logReloadFailure(error));
      }
    });
    return this.reloadPromise;
  }

  async processReload() {
    const previous = this.current;
    if (!previous) return;
    const waitForSafety = this.waitForReloadSafety(previous.runtime);
    if (waitForSafety) await waitForSafety;
    if (this.closed || this.current !== previous || sameRuntimeSelection(this.desiredCommand, previous.command) && previous.runtime.status().state === 'connected') return;
    const command = this.desiredCommand;
    this.switching = true;
    try {
      let candidate;
      try {
        candidate = await this.startCandidate(command, this.createClient(command));
      } catch (error) {
        // A superseded candidate must not fail-close the still-owned old domain
        // or prevent the latest desired selection from starting in the queue.
        if (!this.closed && !sameRuntimeSelection(command, this.desiredCommand)) return;
        // A failed WSL-to-WSL candidate is NOT applied: keep the owned old
        // native domain and report desired/committed mismatch until reverted.
        // Explicit WSL selection must never leave a Windows runtime serving requests.
        if (!this.closed && isWslSelection(command) && previous.client.isWsl !== true) {
          // A Turn may have started during candidate preflight. Failing the target
          // must not interrupt that admitted Turn/approval in the previous domain.
          const failedWait = this.waitForReloadSafety(previous.runtime);
          if (failedWait) await failedWait;
          if (this.closed || this.current !== previous) throw error;
          this.detach(previous);
          await previous.runtime.close();
          if (this.closed || this.current !== previous) throw error;
          const failed = this.createCandidate(command, new FailedCodexClient(error, { isWsl: true }));
          this.current = failed;
          this.ready = failed.ready;
          this.attach(failed);
          await failed.ready.catch(() => {});
          // The failed candidate emitted its unavailable status before it was
          // attached. Publish it after attachment so optional routes unregister.
          this.emit("connectionStatus", this.status());
          this.emit("change");
        }
        throw error;
      }
      await this.waitForReloadSafety(previous.runtime);
      if (this.closed || this.current !== previous || !sameRuntimeSelection(command, this.desiredCommand)
        || sameRuntimeSelection(this.desiredCommand, previous.command) && previous.runtime.status().state === 'connected') {
        await candidate.runtime.close();
        return;
      }
      try {
        // Thread IDs/settings belong to a runtime state directory, not to Windows/WSL interchangeably.
        if (!previous.client.isWsl && !candidate.client.isWsl) candidate.runtime.adoptStateFrom(previous.runtime);
        this.detach(previous);
        this.current = candidate;
        this.ready = candidate.ready;
        this.confirmAppliedNetwork(candidate);
        this.attach(candidate);
        await previous.runtime.close();
        this.onReload?.({ command, models: candidate.runtime.models });
        this.emit("reloaded", { command });
        return command;
      } catch (error) {
        await candidate.runtime.close().catch(() => {});
        throw error;
      }
    } finally {
      this.switching = false;
      if (!this.closed) {
        this.emit("connectionStatus", this.status());
        this.emit("change");
      }
    }
  }

  async startCandidate(command, client) {
    const entry = this.createCandidate(command, client);
    try {
      await entry.ready;
      return entry;
    } catch (error) {
      const verified = verifiedNetworkRuntime(client);
      if (verified) error.verifiedWslRuntime = verified;
      await entry.runtime.close().catch(() => {});
      throw error;
    }
  }

  createCandidate(command, client) {
    const runtime = new CodexSessionRuntime({ client, cwd: this.cwd });
    const ready = runtime.initialize();
    return { command, client, runtime, ready };
  }

  createClient(command) {
    if (this.config.client && !this.current) return this.config.client;
    if (typeof this.config.clientFactory === "function") {
      return this.config.clientFactory(command);
    }
    return createAppServerClient({ ...this.config, command });
  }

  attach(entry) {
    const forward = (event) => (...args) => this.emit(event, ...args);
    entry.forwarders = [
      [entry.runtime, "activity", forward("activity")],
      [entry.runtime, "request", forward("request")],
      [entry.runtime, "change", forward("change")],
      [entry.runtime, "connectionStatus", forward("connectionStatus")],
      [entry.runtime, "modelsInvalidated", () => {
        if (this.current === entry && !this.closed) {
          this.emit("modelsInvalidated");
          this.onReload?.({ command: entry.command, models: [] });
        }
      }],
      [entry.runtime, "modelsUpdated", (models) => {
        if (this.current === entry && !this.closed) {
          this.emit("modelsUpdated", models);
          this.onReload?.({ command: entry.command, models });
        }
      }],
      [entry.client, "notification", forward("notification")],
    ];
    for (const [emitter, event, listener] of entry.forwarders) emitter.on(event, listener);
  }

  detach(entry) {
    for (const [emitter, event, listener] of entry.forwarders ?? []) emitter.off(event, listener);
    entry.forwarders = [];
  }

  async close() {
    if (this.closePromise) return this.closePromise;
    this.closePromise = this.closeOnce();
    return this.closePromise;
  }

  async closeOnce() {
    if (this.closed) return;
    this.closed = true;
    maintenanceControllers.delete(this);
    this.current?.runtime.stopRequests?.();
    await this.network.dispose();
    this.reloadLocks.clear();
    this.emit("reloadLockChanged");
    this.wakeReloadWaiters();
    if (this.current) {
      this.current.runtime.emit("change");
      this.detach(this.current);
      await this.current.runtime.close();
    }
    await this.reloadPromise?.catch(() => {});
  }

  logReloadFailure(error) {
    this.current?.runtime.addDiagnostic?.(
      `Codex runtime reload failed: ${error?.message ?? error}`,
    );
    this.logger.error?.(`Relay Codex runtime reload failed: ${error?.stack ?? error}`);
    this.emit("change");
  }

  whenReady() { return this.ready ?? Promise.reject(notStartedError()); }
  status() {
    const status = this.current?.runtime.status() ?? initialUnavailableStatus();
    const selection = this.current?.command;
    // This is the committed entry, never the saved/queued desired selection.
    // Original configured paths are needed to acknowledge executable symlinks;
    // runtime.path remains the discovered canonical executable.
    return typeof selection === 'object' && selection !== null ? {
      ...status, selection: { ...selection },
      selectionPending: this.switching || !sameRuntimeSelection(this.desiredCommand, selection),
      selectionFailed: this.selectionFailed === true,
      selectionApplied: this.current?.selectionApplied === true && status.state === "connected",
    } : status;
  }
  confirmAppliedNetwork(entry) {
    const launch = entry.client?.launch;
    const network = normalizeWslNetworkSettings(typeof entry.command === "object" ? entry.command : this.config);
    entry.selectionApplied = entry.client?.isWsl === true && isVerifiedWslNetworkRuntime(launch?.verifiedNetworkRuntime)
      && entry.runtime.status().state === "connected"
      && networkSelectionFingerprint(launch) === networkSelectionFingerprint(network);
    if (entry.selectionApplied) this.appliedNetwork = { mode: network.wslProxyMode,
      ...(network.wslProxyMode === "proxy" ? { url: network.wslProxyUrl } : {}) };
  }
  networkContext() {
    const entry = this.current;
    if (this.closed || !entry) throw networkError("CODEX_NETWORK_WSL_REQUIRED");
    if (this.switching || !sameRuntimeSelection(this.desiredCommand, entry.command)) {
      throw networkError("CODEX_NETWORK_SELECTION_PENDING", 409);
    }
    if (entry.client?.isWsl !== true) throw networkError("CODEX_NETWORK_WSL_REQUIRED");
    const verified = verifiedNetworkRuntime(entry.client);
    if (!verified) throw networkError("CODEX_NETWORK_WSL_REQUIRED");
    const generation = this.selectionGeneration;
    const accountGeneration = entry.runtime.accountGeneration;
    const changedAt = entry.runtime.status().changedAt;
    const desired = this.desiredCommand;
    const network = normalizeWslNetworkSettings(typeof entry.command === "object" ? entry.command : this.config);
    const fence = () => {
      if (this.closed || this.current !== entry || this.switching || this.selectionGeneration !== generation
        || this.desiredCommand !== desired || !sameRuntimeSelection(this.desiredCommand, entry.command)
        || entry.runtime.accountGeneration !== accountGeneration || entry.runtime.status().changedAt !== changedAt) {
        throw networkError("CODEX_NETWORK_RUNTIME_CHANGED", 409);
      }
    };
    return { verified, fence, savedUrl: network.wslProxyUrl,
      fingerprint: JSON.stringify([generation, accountGeneration, changedAt, runtimeSelectionFingerprint(entry.command)]),
      runtime: { distribution: verified.distribution, changedAt }, applied: { ...this.appliedNetwork },
      pending: entry.selectionApplied !== true || entry.runtime.status().state !== "connected" };
  }
  probeNetwork(input, options) { return this.network.probe(input, options); }
  detectNetwork(input, options) { return this.network.detect(input, options); }
  maintenanceContext() {
    if (maintenanceOwner?.uncertain) throw maintenanceError("CODEX_MAINTENANCE_CLEANUP", 503);
    const entry = this.current, launch = entry?.client?.launch;
    if (this.closed || entry?.client?.isWsl !== true || !isVerifiedWslNetworkRuntime(launch?.verifiedNetworkRuntime)
      || !launch?.argsPrefix || !launch.executable) throw maintenanceError("CODEX_MAINTENANCE_UNAVAILABLE", 503);
    if (this.switching || !sameRuntimeSelection(this.desiredCommand, entry.command)) throw maintenanceError("CODEX_MAINTENANCE_STALE");
    const generation = this.selectionGeneration, account = entry.runtime.accountGeneration, desired = this.desiredCommand;
    const fingerprint = maintenanceFingerprint([generation, account, entry.runtime.status().changedAt,
      runtimeSelectionFingerprint(entry.command), launch.distribution, launch.executable, launch.homeDirectory]);
    const fence = () => {
      if (this.closed || this.current !== entry || this.switching || this.selectionGeneration !== generation
        || entry.runtime.accountGeneration !== account || this.desiredCommand !== desired
        || !sameRuntimeSelection(this.desiredCommand, entry.command)) throw maintenanceError("CODEX_MAINTENANCE_STALE");
    };
    // Match createAppServerClient's merged WSL config, including legacy string
    // selections. A configured release path is a pin, not an alias to retarget.
    const selected = typeof entry.command === 'object' ? entry.command.wslCodexExecutable : this.config.wslCodexExecutable;
    const selectedExecutable = typeof selected === 'string' ? selected.trim() : '';
    const relatedLaunches = alias => [...maintenanceControllers].flatMap(controller => {
      const other = controller.current, candidate = other?.client?.launch;
      const configured = other?.command && typeof other.command === 'object' ? other.command.wslCodexExecutable : controller.config.wslCodexExecutable;
      const path = typeof configured === 'string' ? configured.trim() : '';
      return !controller.closed && isVerifiedWslNetworkRuntime(candidate?.verifiedNetworkRuntime)
        && candidate.homeDirectory === launch.homeDirectory && candidate.distribution === launch.distribution
        && (path === selectedExecutable || path === alias) ? [candidate] : [];
    });
    return { launch, fence, fingerprint, selectedExecutable, relatedLaunches };
  }
  acquireMaintenance() {
    if (maintenanceOwner) throw maintenanceError("CODEX_MAINTENANCE_BUSY");
    const controllers = [...maintenanceControllers].filter(item => item.started && !item.closed);
    if (controllers.some(item => item.switching || item.reloadPromise || item.reloadLocks.size
      || !sameRuntimeSelection(item.desiredCommand, item.current?.command)
      || !item.isRuntimeReloadSafe(item.current?.runtime)
      || item.current?.runtime.status().state === "starting")) throw maintenanceError("CODEX_MAINTENANCE_BUSY");
    const lease = { uncertain: false };
    maintenanceOwner = lease;
    for (const item of controllers) { item.reloadLocks.add(lease); item.emit("reloadLockChanged"); }
    let released = false;
    const release = () => {
      if (released || lease.uncertain) return;
      released = true;
      if (maintenanceOwner === lease) maintenanceOwner = null;
      for (const item of controllers) { item.reloadLocks.delete(lease); item.emit("reloadLockChanged"); }
    };
    release.quarantine = () => { lease.uncertain = true; };
    return release;
  }
  settingsFence() {
    const entry = this.current;
    const generation = entry?.runtime.accountGeneration;
    const desired = this.desiredCommand;
    return () => {
      if (this.closed || this.current !== entry || this.switching || this.desiredCommand !== desired
        || !sameRuntimeSelection(this.desiredCommand, entry?.command)
        || entry?.runtime.accountGeneration !== generation || entry?.runtime.status().state !== "connected") {
        throw Object.assign(new Error("Codex account or runtime changed."), {
          code: "CODEX_CLI_RUNTIME_CHANGED", statusCode: 409,
        });
      }
    };
  }
  async refreshModels() {
    const fence = this.settingsFence();
    fence();
    const entry = this.current;
    if (maintenanceOwner) throw Object.assign(new Error('Codex maintenance is busy.'), { code: 'CODEX_CLI_WRITE_BUSY', statusCode: 409 });
    if (entry.client?.launch?.apiKeyProof && !entry.command?.apiKeyProfileId) {
      throw Object.assign(new Error('Select the private API profile.'), { code: 'CODEX_CLI_API_PROFILE', statusCode: 409 });
    }
    const release = this.acquireReloadLock('codex:catalog-refresh');
    try {
      const result = await entry.runtime.refreshModels(fence);
      fence();
      this.onReload?.({ command: entry.command, models: entry.runtime.models });
      return result;
    } finally { release(); }
  }
  listModels() { return structuredClone(this.current?.runtime.models ?? []); }
  hasSession(sessionId) { return this.current?.runtime.sessions.has(sessionId) ?? false; }
  getSession(...args) { return this.current?.runtime.getSession(...args) ?? null; }
  patchSession(sessionId, patch) {
    const session = this.current?.runtime.sessions.get(sessionId);
    if (session) Object.assign(session, structuredClone(patch));
    return Boolean(session);
  }
  listWorkspaceThreads(...args) { return this.current.runtime.listWorkspaceThreads(...args); }
  readThread(...args) { return this.current.runtime.readThread(...args); }
  async selectedOperation(method, args) {
    if (this.switching || !sameRuntimeSelection(this.desiredCommand, this.current?.command)) {
      throw Object.assign(new Error("Wait for the selected Codex state domain to finish switching."), { code: "CODEX_RUNTIME_SWITCH_PENDING" });
    }
    const release = this.acquireReloadLock(`codex:${method}`);
    try {
      const entry = this.current;
      if (entry.client?.launch?.apiKeyProof) {
        const { account } = await entry.client.request('account/read', { refreshToken: false });
        if (account?.type !== 'apiKey' || entry !== this.current || !sameRuntimeSelection(this.desiredCommand, entry.command)) {
          throw Object.assign(new Error('Connect the isolated OpenAI API profile before starting work.'), { code: 'CODEX_API_ACCOUNT_REQUIRED' });
        }
      }
      return await entry.runtime[method](...args);
    } finally { release(); }
  }
  createSession(...args) { return this.selectedOperation("createSession", args); }
  forkSession(...args) { return this.selectedOperation("forkSession", args); }
  resumeSession(...args) { return this.selectedOperation("resumeSession", args); }
  sendMessage(...args) { return this.selectedOperation("sendMessage", args); }
  interruptTurn(...args) { return this.current.runtime.interruptTurn(...args); }
  releaseSession(...args) { return this.current.runtime.releaseSession(...args); }
  claimRequest(request) { return this.current.runtime.claimRequest(request); }
  resolveRequest(...args) { return this.current.runtime.resolveRequest(...args); }
  respondDynamicTool(...args) { return this.current.runtime.respondDynamicTool(...args); }
  rejectRequest(...args) { return this.current.runtime.rejectRequest(...args); }
  request(...args) {
    if (maintenanceOwner) throw maintenanceError("CODEX_MAINTENANCE_BUSY");
    return this.current.client.request(...args);
  }
  subscribeActivity(listener) { return subscribe(this, "activity", listener); }
  subscribeRequest(listener) { return subscribe(this, "request", listener); }
  subscribeStatus(listener) { return subscribe(this, "connectionStatus", listener); }
  subscribeNotification(listener) { return subscribe(this, "notification", listener); }
}

function selectionCommand(selection) {
  return typeof selection === "object" && selection !== null ? selection.codexCommand : selection;
}

function isWslSelection(selection) {
  return (selectionCommand(selection)?.trim() || process.env.RELAY_CODEX_COMMAND?.trim() || "").toLowerCase() === "wsl";
}

export function normalizeRuntimeSelection(selection) {
  if (typeof selection !== "object" || selection === null) return selection;
  return Object.freeze({
    codexCommand: selection.codexCommand ?? "",
    wslDistribution: selection.wslDistribution ?? "",
    wslCodexExecutable: selection.wslCodexExecutable ?? "",
    wslCodexHome: selection.wslCodexHome ?? "",
    ...(selection.apiKeyProfileId ? { apiKeyProfileId: selection.apiKeyProfileId } : {}),
    wslDefaultCwd: selection.wslDefaultCwd ?? "",
    ...normalizeWslNetworkSettings(selection),
  });
}

export function runtimeSelectionFingerprint(selection) {
  return JSON.stringify(normalizeRuntimeSelection(selection));
}

export function sameRuntimeSelection(left, right) {
  return runtimeSelectionFingerprint(left) === runtimeSelectionFingerprint(right);
}

function verifiedNetworkRuntime(client) {
  const descriptor = client?.launch?.verifiedNetworkRuntime;
  if (isVerifiedWslNetworkRuntime(descriptor)) return descriptor;
  const seen = new Set();
  for (let error = client?.lastFailure ?? client?.error; error && !seen.has(error); error = error.cause) {
    seen.add(error);
    if (isVerifiedWslNetworkRuntime(error.verifiedWslRuntime)) return error.verifiedWslRuntime;
  }
  return null;
}

function createAppServerClient(config) {
  try {
    return new CodexAppServerClient({
      command: selectionCommand(config.command),
      wsl: typeof config.command === "object" ? { ...config, ...config.command, apiKeyProfileId: config.command.apiKeyProfileId } : config,
      args: config.args ?? RELAY_CODEX_APP_SERVER_ARGS,
      requestTimeoutMs: positiveInteger(config.requestTimeoutMs, 60_000),
    });
  } catch (error) {
    return new FailedCodexClient(error, { isWsl: isWslSelection(config.command) });
  }
}

class FailedCodexClient extends EventEmitter {
  constructor(error, { isWsl = false } = {}) {
    super();
    this.isWsl = isWsl;
    this.error = error;
    this.process = null;
  }

  async start() { throw this.error; }
  async request() { throw this.error; }
  respond() { throw this.error; }
  respondError() {}
  async close() {}
}

function executionCapability(runtime) {
  // Stamp checks never open the credential. An explicit reveal additionally
  // fences the exact live entry, including a queued or reverted reload.
  const privateReader = async (read, check = () => {}) => {
    const entry = runtime.current, client = entry?.client, launch = client?.launch;
    const generation = runtime.selectionGeneration, applied = runtime.settingsFence();
    const fence = () => {
      applied(); check();
      if (generation !== runtime.selectionGeneration || entry.selectionApplied !== true || !entry.command?.apiKeyProfileId
        || client?.isWsl !== true || launch !== client.launch || !launch?.apiKeyProof
        || launch.codexHome !== entry.command.wslCodexHome || !isVerifiedWslNetworkRuntime(launch.verifiedNetworkRuntime)
        || JSON.stringify(client.appServerArgs) !== JSON.stringify(RELAY_CODEX_APP_SERVER_ARGS)) {
        throw new Error('Private API login unavailable.');
      }
    };
    fence();
    const value = await read(launch, fence);
    fence();
    return value;
  };
  return Object.freeze({
    apiKeyStamp: () => privateReader(wslApiKeyStamp),
    revealApiKey: (stamp, check) => privateReader((launch, fence) => revealWslApiKey(launch, stamp, fence), check),
    whenReady: () => runtime.whenReady(),
    isNativeRuntime: () => runtime.status().state === "connected" && runtime.current?.client?.isWsl === true,
    hostReadPath: (value) => runtime.current?.client?.isWsl
      ? toWslHostPath(value, runtime.current.client.launch.distribution) : value,
    codexHome: () => runtime.current?.client?.isWsl ? runtime.current.client.launch.codexHome : undefined,
    isApiKeyProfile: () => !!runtime.current?.client?.launch?.apiKeyProof,
    isApiKeyProfileSafe: async mode => {
      const entry = runtime.current;
      const selected = () => entry === runtime.current && !runtime.switching && !runtime.closed
        && !!entry?.command?.apiKeyProfileId && sameRuntimeSelection(entry.command, runtime.desiredCommand);
      return selected() && await entry.client.launch.apiKeyProof?.(mode) === true && selected();
    },
    acquireReloadLock: (reason) => runtime.acquireReloadLock(reason),
    isReloadSafe: () => runtime.isReloadSafe(),
    // Ignores explicit account/profile locks, but observes native turns and
    // interactions. Destructive account operations use it before taking a lock.
    isOperationSafe: () => runtime.isRuntimeReloadSafe(runtime.current?.runtime),
    status: () => runtime.status(),
    subscribeStatus: (listener) => runtime.subscribeStatus(listener),
    subscribeReload: (listener) => subscribe(runtime, "reloaded", listener),
    // Host-side controls use the same selected App Server client as the
    // execution adapter; omitting this method fatally broke bundle activation.
    request: (...args) => runtime.request(...args),
    listModels: () => runtime.listModels(),
    apiCatalog: () => structuredClone(runtime.current?.runtime.apiCatalog ?? null),
    // Settings routes consume this capability, not the controller directly.
    // Keep explicit refresh and its account/runtime fence available at this boundary.
    refreshModels: () => runtime.refreshModels(),
    settingsFence: () => runtime.settingsFence(),
    maintenanceContext: () => runtime.maintenanceContext(),
    acquireMaintenance: () => runtime.acquireMaintenance(),
    // Anonymous diagnostics must be available through the activated facade,
    // including when Codex startup failed after Linux runtime verification.
    probeNetwork: (input, options) => runtime.probeNetwork(input, options),
    detectNetwork: (input, options) => runtime.detectNetwork(input, options),
    hasSession: (sessionId) => runtime.hasSession(sessionId),
    getSession: (sessionId) => runtime.getSession(sessionId),
    patchSession: (sessionId, patch) => runtime.patchSession(sessionId, patch),
    async listWorkspaceThreads(...args) {
      await runtime.whenReady();
      return runtime.listWorkspaceThreads(...args);
    },
    async readThread(...args) {
      await runtime.whenReady();
      return runtime.readThread(...args);
    },
    createSession: runtime.createSession.bind(runtime),
    forkSession: runtime.forkSession.bind(runtime),
    resumeSession: runtime.resumeSession.bind(runtime),
    sendMessage: runtime.sendMessage.bind(runtime),
    interruptTurn: runtime.interruptTurn.bind(runtime),
    listBackgroundTerminals: (threadId) => runtime.current.runtime.listBackgroundTerminals(threadId),
    terminateBackgroundProcesses: (threadId, ids) => runtime.current.runtime.terminateBackgroundProcesses(threadId, ids, true),
    releaseSession: runtime.releaseSession.bind(runtime),
    claimRequest: runtime.claimRequest?.bind(runtime),
    resolveRequest: runtime.resolveRequest.bind(runtime),
    respondDynamicTool: runtime.respondDynamicTool.bind(runtime),
    rejectRequest: runtime.rejectRequest.bind(runtime),
    subscribeActivity: (listener) => runtime.subscribeActivity(listener),
    subscribeRequest: (listener) => runtime.subscribeRequest(listener),
    subscribeNotification: (listener) => runtime.subscribeNotification(listener),
  });
}

function terminalCapability(client) {
  return Object.freeze({
    whenReady: () => client.whenReady(),
    request: client.request.bind(client),
    subscribeNotification: listener => client.subscribeNotification(listener),
  });
}

function notStartedError() {
  const error = new Error("Codex runtime has not started");
  error.code = "CODEX_RUNTIME_NOT_STARTED";
  return error;
}

function initialUnavailableStatus() {
  return { state: "unavailable", code: "CODEX_RUNTIME_NOT_STARTED", message: "Codex runtime has not started." };
}

function subscribe(emitter, event, listener) {
  emitter.on(event, listener);
  let active = true;
  return () => {
    if (!active) return;
    active = false;
    emitter.off(event, listener);
  };
}

function positiveInteger(value, fallback) {
  return Number.isSafeInteger(value) && value > 0 ? value : fallback;
}
