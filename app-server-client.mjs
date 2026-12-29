import { spawn } from "node:child_process";
import { API_PROFILE_ARGS } from './codex-api-profile.mjs';
import { EventEmitter } from "node:events";
import readline from "node:readline";
import { codexSpawnError, resolveCodexLaunch } from "./codex-command.mjs";
import { resolveWslLaunch, stopWslProcess } from "./wsl-runtime.mjs";

const NATIVE_CODEX_CLIENT_INFO = {
  name: "relay_codex",
  title: "DSH Codex",
  version: "0.1.6-rc.1",
};

export const RELAY_CODEX_APP_SERVER_ARGS = [
  "-c",
  "features.code_mode_host=true",
  "-c",
  "features.shell_snapshot=false",
  "app-server",
  "--analytics-default-enabled",
];

const BYPASS_HOOK_TRUST_FLAG = "--dangerously-bypass-hook-trust";

const NATIVE_CODEX_CAPABILITIES = {
  experimentalApi: true,
  mcpServerOpenaiFormElicitation: false,
  // This host has no Desktop attestation provider or MCP App HTML renderer.
  requestAttestation: false,
  optOutNotificationMethods: [
    "thread/environment/connected",
    "thread/environment/disconnected",
    "externalAgentConfig/import/progress",
    "thread/compacted",
    "windows/worldWritableWarning",
    "turn/moderationMetadata",
    "authStatusChange",
    "loginChatGptComplete",
    "codex/event/task_started",
    "codex/event/agent_reasoning",
    "codex/event/agent_message",
    "codex/event/task_complete",
    "codex/event/mcp_tool_call_begin",
    "codex/event/mcp_tool_call_end",
    "codex/event/exec_command_begin",
    "codex/event/exec_command_end",
    "codex/event/exec_command_output_delta",
    "codex/event/exec_approval_request",
    "codex/event/apply_patch_approval_request",
    "codex/event/background_event",
    "codex/event/turn_diff",
    "codex/event/get_history_entry_response",
    "codex/event/agent_reasoning_delta",
    "codex/event/agent_reasoning_section_break",
    "codex/event/agent_message_delta",
    "codex/event/stream_error",
    "codex/event/error",
    "codex/event/turn_aborted",
    "codex/event/plan_delta",
    "codex/event/plan_update",
    "codex/event/patch_apply_begin",
    "codex/event/patch_apply_end",
    "codex/event/item_started",
    "codex/event/item_completed",
    "codex/event/user_message",
    "codex/event/agent_reasoning_raw_content",
    "codex/event/agent_reasoning_raw_content_delta",
    "codex/event/web_search_begin",
    "codex/event/web_search_end",
    "codex/event/mcp_list_tools_response",
    "codex/event/list_skills_response",
    "codex/event/list_remote_skills_response",
    "codex/event/remote_skill_downloaded",
    "codex/event/list_custom_prompts_response",
    "codex/event/raw_response_item",
    "codex/event/agent_message_content_delta",
    "codex/event/reasoning_content_delta",
    "codex/event/reasoning_raw_content_delta",
    "codex/event/warning",
    "codex/event/undo_started",
    "codex/event/undo_completed",
    "codex/event/shutdown_complete",
    "codex/event/entered_review_mode",
    "codex/event/exited_review_mode",
    "codex/event/view_image_tool_call",
    "codex/event/mcp_startup_update",
    "codex/event/mcp_startup_complete",
    "codex/event/remote_task_created",
    "codex/event/thread_rolled_back",
    "codex/event/thread_name_updated",
    "codex/event/elicitation_request",
    "codex/event/dynamic_tool_call_request",
    "codex/event/request_user_input",
    "codex/event/terminal_interaction",
    "codex/event/token_count",
    "codex/event/deprecation_notice",
    "thread/closed",
    "rawResponse/completed",
    "warning",
  ],
};

export class CodexAppServerClient extends EventEmitter {
  constructor({
    command,
    args = RELAY_CODEX_APP_SERVER_ARGS,
    requestTimeoutMs = 30_000,
    clientInfo = NATIVE_CODEX_CLIENT_INFO,
    capabilities = NATIVE_CODEX_CAPABILITIES,
    launchOptions = {},
    wsl = {},
    spawnProcess = spawn,
    resolveWsl = resolveWslLaunch,
  } = {}) {
    super();
    this.spawnProcess = spawnProcess;
    this.wslConfig = wsl;
    this.resolveWsl = () => resolveWsl(wsl, launchOptions);
    const requested = (typeof command === "string" ? command.trim() : "")
      || String((launchOptions.env ?? process.env).RELAY_CODEX_COMMAND ?? "").trim();
    this.isWsl = requested.toLowerCase() === "wsl";
    this.launch = this.isWsl
      ? { command: "wsl.exe", argsPrefix: [], source: "wsl", mode: "wsl" }
      : resolveCodexLaunch({ command, ...launchOptions });
    this.command = this.launch.command;
    this.commandSource = this.launch.source;
    this.launchMode = this.launch.mode;
    this.appServerArgs = [...args];
    this.bypassHookTrust = args.includes(BYPASS_HOOK_TRUST_FLAG);
    this.args = [...this.launch.argsPrefix, ...args];
    this.requestTimeoutMs = requestTimeoutMs;
    this.clientInfo = structuredClone(clientInfo);
    this.capabilities = structuredClone(capabilities);
    this.process = null;
    this.initialModels = null;
    this.nextRequestId = 1;
    this.pending = new Map();
    this.closed = false;
    this.lastFailure = null;
    this.startupPhase = null;
    this.stderrTail = "";
    this.stdoutReceived = false;
  }

  async start() {
    if (this.startPromise) return this.startPromise;
    if (this.process) return;
    this.startPromise = this.startOnce();
    try { return await this.startPromise; }
    finally { this.startPromise = null; }
  }

  async startOnce() {
    this.lastFailure = null;
    this.startupPhase = "discovery";
    try {
      if (this.isWsl) {
        this.launch = await this.resolveWsl();
        this.emit("diagnostic", `WSL runtime: ${JSON.stringify(this.launch.diagnostics ?? {})}`);
        // Disposal during asynchronous WSL discovery is cancellation, not a
        // successful start: returning here used to trigger a fake model/list
        // request against a nonexistent child and misdiagnose authentication.
        if (this.closed) throw startupCancelledError();
      }
      await this.startLaunch(this.launch);
    } catch (error) {
      if (this.closed || !this.launch.fallback) throw this.rememberFailure(error);
      this.emit(
        "diagnostic",
        `Automatic Codex runtime at ${this.launch.command} failed preflight: `
        + `${error?.code ?? "ERROR"} ${error?.message ?? error}; falling back to bundled runtime.`,
      );
      await this.stopProcess();
      this.launch = this.launch.fallback;
      this.applyLaunch(this.launch);
      try {
        await this.startLaunch(this.launch);
      } catch (fallbackError) {
        fallbackError.cause ??= error;
        throw this.rememberFailure(fallbackError);
      }
    }
  }

  async startLaunch(launch) {
    this.closed = false;
    this.applyLaunch(launch);
    this.initialModels = null;
    this.lastFailure = null;
    this.stderrTail = "";
    this.stdoutReceived = false;
    this.startupPhase = "spawn";
    let child;
    try {
      child = this.spawnProcess(this.command, this.args, {
        stdio: ["pipe", "pipe", "pipe"],
        windowsHide: true,
        ...(this.isWsl ? { env: launch.env } : {}),
        shell: this.isWsl ? false : process.platform === "win32" && /\.(?:bat|cmd)$/i.test(this.command),
      });
    } catch (error) { throw this.rememberFailure(this.spawnFailure(error)); }
    if (this.isWsl) this.emit("diagnostic", `WSL app-server spawned for ${launch.distribution}; protocol on stdout, diagnostics on stderr.`);
    this.process = child;
    if (this.isWsl) {
      this.wslChild = child;
      child.wslCleanup = launch.cleanup;
    }

    child.stdout.on("data", () => { this.stdoutReceived = true; });
    const output = readline.createInterface({ input: child.stdout });
    output.on("line", (line) => this.handleLine(line));
    child.stderr.setEncoding("utf8");
    let stderrComplete = "", stderrPending = "", oversizedLine = false;
    const flushStderr = () => {
      const safe = oversizedLine ? "[oversized stderr line omitted]" : sanitizeDiagnostic(stderrPending);
      stderrComplete = `${stderrComplete}${safe}\n`.slice(-4096);
      stderrPending = ""; oversizedLine = false;
      this.stderrTail = stderrComplete;
      this.emit("diagnostic", safe);
    };
    child.stderr.on("data", (chunk) => {
      if (launch.apiKeyProof) return; // No native stderr in key-profile diagnostics or tails.
      // Buffer lines so credential redaction works across arbitrary pipe chunks.
      const parts = String(chunk).split("\n");
      for (let index = 0; index < parts.length; index++) {
        if (!oversizedLine) {
          stderrPending += parts[index];
          if (stderrPending.length > 8192) { stderrPending = ""; oversizedLine = true; }
        }
        if (index < parts.length - 1) flushStderr();
      }
      this.stderrTail = `${stderrComplete}${oversizedLine ? "[oversized stderr line omitted]" : sanitizeDiagnostic(stderrPending)}`.slice(-4096);
    });
    child.stderr.once("end", () => { if (stderrPending || oversizedLine) flushStderr(); });
    child.stdin.on("error", (error) => this.handleStdinError(error));
    child.once("error", (error) => {
      if (this.process !== child) return;
      this.process = null;
      this.failAll(this.rememberFailure(this.spawnFailure(error)));
    });
    child.once("exit", (code, signal) => {
      if (this.process !== child) return;
      this.process = null;
      if (!this.closed) {
        const error = new Error(`codex app-server exited (${signal ?? code}) before the connection was closed; inspect runtime diagnostics.`);
        error.code = "CODEX_APP_SERVER_EXITED";
        error.exitCode = code;
        error.signal = signal;
        this.failAll(this.rememberFailure(error));
      }
      this.emit("exit", { code, signal });
      if (this.isWsl && !this.closed) {
        void this.stopProcess().catch((error) => this.emit("diagnostic", `WSL exit cleanup failed: ${error.message}`));
      }
    });

    try {
      this.startupPhase = "initialize";
      await this.request("initialize", {
        clientInfo: this.clientInfo,
        capabilities: this.capabilities,
      });
      this.notify("initialized", {});
      this.startupPhase = "model/list";
      const models = await this.request("model/list", { limit: 50, includeHidden: false });
      assertUsableModelList(models);
      this.initialModels = structuredClone(models);
      this.startupPhase = null;
    } catch (error) {
      this.rememberFailure(error);
      await this.stopProcess();
      throw this.rememberFailure(error);
    }
  }

  applyLaunch(launch) {
    this.command = launch.command;
    this.commandSource = launch.source;
    this.launchMode = launch.mode;
    if (launch.apiKeyProof && JSON.stringify(this.appServerArgs) !== JSON.stringify(RELAY_CODEX_APP_SERVER_ARGS)) {
      throw new Error('Custom Codex arguments are not supported for the isolated API profile.');
    }
    this.args = [...launch.argsPrefix, ...(launch.apiKeyProof ? API_PROFILE_ARGS : []), ...this.appServerArgs];
  }

  mapPath(value) {
    if (!this.isWsl) return value;
    if (!this.launch.mapPath) throw new Error("WSL runtime must finish discovery before mapping paths.");
    const mapped = this.launch.mapPath(value);
    this.emit("diagnostic", `WSL path ${JSON.stringify(value)} → ${JSON.stringify(mapped)}`);
    return mapped;
  }

  get runtimeInfo() {
    return {
      source: this.commandSource,
      path: this.isWsl ? this.launch.executable : this.launch.argsPrefix[0] ?? this.command,
      ...(this.isWsl ? {
        distribution: this.launch.distribution,
        linuxHome: this.launch.homeDirectory,
        codexHome: this.launch.codexHome,
        version: this.launch.version,
        defaultCwd: this.launch.defaultCwd,
      } : {}),
      modelCount: Array.isArray(this.initialModels?.data) ? this.initialModels.data.length : 0,
    };
  }

  request(method, params = {}, { timeoutMs = this.requestTimeoutMs } = {}) {
    if (this.lastFailure) return Promise.reject(this.lastFailure);
    if (!this.process?.stdin?.writable) {
      return Promise.reject(this.lastFailure ?? appServerNotRunningError());
    }
    const id = this.nextRequestId++;
    return new Promise((resolve, reject) => {
      const timer = timeoutMs === null ? null : setTimeout(() => {
        this.pending.delete(id);
        const error = new Error(`${method} timed out after ${timeoutMs}ms`);
        if (this.startupPhase) {
          error.code = method === "initialize" ? "CODEX_APP_SERVER_INITIALIZE_TIMEOUT" : "CODEX_APP_SERVER_STARTUP_TIMEOUT";
          error.method = method;
          this.rememberFailure(error);
        }
        reject(error);
      }, timeoutMs);
      this.pending.set(id, { method, resolve, reject, timer });
      try { this.write({ method, id, params }); }
      catch (error) { clearTimeout(timer); this.pending.delete(id); reject(error); }
    });
  }

  notify(method, params = {}) {
    this.write({ method, params });
  }

  respond(id, result) {
    this.write({ id, result });
  }

  respondError(id, code, message) {
    this.write({ id, error: { code, message } });
  }

  async close() {
    this.closed = true;
    const error = this.lastFailure ?? (this.startupPhase ? this.rememberFailure(startupCancelledError()) : new Error("codex app-server client closed"));
    this.failAll(error);
    await this.stopProcess();
    // Discovery may still be running; it observes closed before spawning.
    await this.startPromise?.catch(() => {});
    await this.stopProcess();
  }

  async stopProcess() {
    if (this.stopPromise) return this.stopPromise;
    this.stopPromise = this.stopProcessOnce();
    try { return await this.stopPromise; }
    finally { this.stopPromise = null; }
  }

  async stopProcessOnce() {
    const child = this.process ?? this.wslChild;
    if (!child) return;
    this.process = null;
    this.wslChild = null;
    this.failAll(this.lastFailure ?? new Error("codex app-server process stopped"));
    if (this.isWsl) {
      const result = await stopWslProcess(child, { cleanup: child.wslCleanup });
      for (const error of result.errors) this.emit("diagnostic", `WSL cleanup failed: ${error.message}`);
      if (!result.exited) this.emit("diagnostic", "WSL relay did not confirm exit after scoped cleanup.");
      return;
    }
    child.kill("SIGTERM");
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 1_000);
      child.once("exit", () => {
        clearTimeout(timer);
        resolve();
      });
    });
  }

  handleLine(line) {
    this.stdoutReceived = true;
    let message;
    try {
      // Drop API-shaped secrets in escaped strings too, before any event, log,
      // error or activity can observe a native reply in the isolated profile.
      message = JSON.parse(line, this.launch?.apiKeyProof ? (_key, value) => typeof value === 'string'
        ? value.replace(/(?<![A-Za-z0-9_])sk-[A-Za-z0-9_-]{16,}/g, '[REDACTED]') : value : undefined);
      if (!message || typeof message !== "object" || Array.isArray(message)) throw new Error("JSON-RPC object required");
    } catch {
      this.emit('diagnostic', this.launch?.apiKeyProof ? 'Invalid app-server JSON.' : `invalid app-server JSON: ${sanitizeDiagnostic(line).slice(-512)}`);
      if (this.startupPhase) {
        const error = new Error("Codex App Server wrote malformed JSON to protocol stdout during startup.");
        error.code = "CODEX_APP_SERVER_PROTOCOL_INVALID";
        this.failAll(this.rememberFailure(error));
      }
      return;
    }

    if (message.id != null && ("result" in message || "error" in message)) {
      const pending = this.pending.get(message.id);
      if (pending) {
        clearTimeout(pending.timer);
        this.pending.delete(message.id);
        if (message.error) {
          const error = new Error(message.error.message ?? `${pending.method} failed`);
          error.code = message.error.code;
          error.data = message.error.data;
          if (this.startupPhase && [-32601, -32602].includes(error.code)) {
            error.rpcCode = error.code;
            error.code = "CODEX_APP_SERVER_PROTOCOL_INCOMPATIBLE";
            error.method = pending.method;
            this.rememberFailure(error);
          }
          pending.reject(error);
        } else {
          pending.resolve(message.result);
        }
      }
      return;
    }

    if (message.id != null && message.method) {
      this.emit("serverRequest", message);
      return;
    }
    if (message.method) {
      this.emit("notification", message);
    }
  }

  write(message) {
    if (this.lastFailure) throw this.lastFailure;
    if (!this.process?.stdin?.writable) {
      throw this.lastFailure ?? appServerNotRunningError();
    }
    this.process.stdin.write(`${JSON.stringify(message)}\n`);
  }

  handleStdinError(error) {
    this.emit("diagnostic", `codex app-server stdin failed: ${sanitizeDiagnostic(error.message)}`);
    if (this.startupPhase && !this.lastFailure) {
      const failure = new Error(`Codex App Server input failed during startup: ${sanitizeDiagnostic(error.message)}`, { cause: error });
      failure.code = "CODEX_APP_SERVER_STDIN_FAILED";
      failure.spawnCode = error.code;
      this.rememberFailure(failure);
    }
    this.failAll(this.lastFailure ?? error);
  }

  spawnFailure(cause) {
    if (!this.isWsl) {
      const error = codexSpawnError(cause, this.command, this.commandSource);
      error.spawnCode = cause.code;
      return error;
    }
    const error = new Error(cause.code === "ENOENT"
      ? "wsl.exe could not be started. Verify WSL is installed and reachable on the Windows PATH."
      : `WSL relay could not be started: ${sanitizeDiagnostic(cause.message)}`, { cause });
    error.code = cause.code === "ENOENT" ? "WSL_NOT_FOUND" : "CODEX_APP_SERVER_SPAWN_FAILED";
    error.spawnCode = cause.code;
    return error;
  }

  rememberFailure(error) {
    const details = { ...(error.details ?? {}), phase: error.details?.phase ?? this.startupPhase ?? "running",
      stderrTail: this.stderrTail, stdoutReceived: this.stdoutReceived,
      ...(error.exitCode !== undefined ? { exitCode: error.exitCode } : {}),
      ...(error.signal !== undefined ? { signal: error.signal } : {}),
      ...(error.spawnCode !== undefined ? { spawnCode: error.spawnCode } : {}),
      ...(error.rpcCode !== undefined ? { rpcCode: error.rpcCode } : {}),
      ...(error.method !== undefined ? { method: error.method } : {}) };
    error.details = details;
    error.stderrTail = this.stderrTail;
    error.message = sanitizeDiagnostic(error.message);
    this.lastFailure = error;
    return error;
  }

  failAll(error) {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.pending.clear();
  }
}

// Diagnostics are bounded and redact common credential forms; never copy raw RPC params.
function sanitizeDiagnostic(value) {
  return String(value ?? "")
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "")
    .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "")
    .replace(/(authorization\s*[:=]\s*)(?:bearer\s+)?[^\r\n]+/gi, "$1[REDACTED]")
    .replace(/((?:api[_-]?key|access[_-]?token|refresh[_-]?token|id[_-]?token|password|secret)\s*["']?\s*[:=]\s*["']?)[^\s,;"'}]+/gi, "$1[REDACTED]")
    .replace(/\bsk-[A-Za-z0-9_-]+/g, "[REDACTED]")
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, "[REDACTED]");
}

function startupCancelledError() {
  const error = new Error("Codex App Server startup was canceled while its owning plugin was shutting down.");
  error.code = "CODEX_APP_SERVER_START_CANCELLED";
  return error;
}

function appServerNotRunningError() {
  const error = new Error("Codex App Server is not running. Restart DSH and inspect the Codex status in Settings.");
  error.code = "CODEX_APP_SERVER_NOT_RUNNING";
  return error;
}

function assertUsableModelList(result) {
  if (!Array.isArray(result?.data)) {
    const error = new Error("Codex App Server returned an invalid model/list response.");
    error.code = "CODEX_MODEL_LIST_INVALID";
    throw error;
  }
  if (!result.data.some((model) => typeof model?.id === "string" && model.id.trim())) {
    const error = new Error("Codex App Server returned no usable models.");
    error.code = "CODEX_MODEL_LIST_EMPTY";
    throw error;
  }
}
