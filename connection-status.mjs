export const CODEX_CONNECTION_STATES = Object.freeze([
  "not-started",
  "starting",
  "connected",
  "connection-failed",
  "unavailable",
  "rebind-required",
]);

export function initialCodexConnectionStatus(now = Date.now()) {
  return Object.freeze({
    state: "not-started",
    code: "CODEX_APP_SERVER_NOT_STARTED",
    message: "Codex App Server has not started yet.",
    action: "Wait for DSH to finish starting the Codex plugin.",
    changedAt: now,
  });
}

export function startingCodexConnectionStatus(now = Date.now()) {
  return Object.freeze({
    state: "starting",
    code: "CODEX_APP_SERVER_STARTING",
    message: "Codex App Server is starting.",
    action: "Wait for the connection to finish.",
    changedAt: now,
  });
}

export function connectedCodexConnectionStatus(now = Date.now(), details = {}) {
  return Object.freeze({
    state: "connected",
    code: "CODEX_APP_SERVER_CONNECTED",
    message: "Codex App Server is connected.",
    action: null,
    changedAt: now,
    ...details,
  });
}

export function codexConnectionFailure(error, now = Date.now()) {
  const code = typeof error?.code === "string" ? error.code : "CODEX_APP_SERVER_CONNECTION_FAILED";
  const details = error?.details;
  const startupFailures = {
    CODEX_APP_SERVER_START_CANCELLED: ["Codex startup was canceled because its owning plugin was shutting down.", "Inspect the earlier plugin activation or disposal error, fix it, then restart DSH. No authentication change is required for this cancellation."],
    CODEX_APP_SERVER_INITIALIZE_TIMEOUT: ["Codex App Server did not answer initialize before the startup deadline.", "Inspect stderr diagnostics and verify the selected executable supports the app-server JSON-RPC stdio protocol. Do not add --stdio; upstream uses stdio by default."],
    CODEX_APP_SERVER_STARTUP_TIMEOUT: ["Codex App Server stopped responding during startup preflight.", "Inspect the startup phase and stderr diagnostics; verify the selected runtime is compatible and can respond to model/list."],
    CODEX_APP_SERVER_PROTOCOL_INCOMPATIBLE: ["The selected Codex App Server rejected the startup protocol or parameters.", "Update the selected Codex CLI or use a compatible plugin version. Inspect the RPC error code and startup method."],
    CODEX_APP_SERVER_PROTOCOL_INVALID: ["The selected executable wrote malformed JSON to protocol stdout.", "Launch Codex app-server directly without a shell banner or wrapper. Keep diagnostics on stderr and JSON-RPC on stdout."],
    CODEX_APP_SERVER_SPAWN_FAILED: ["The Codex App Server child process could not be created.", "Inspect the spawn error and verify executable permissions and runtime settings."],
    CODEX_APP_SERVER_STDIN_FAILED: ["The Codex App Server protocol input pipe failed.", "Inspect the child exit and stderr diagnostics; verify the selected runtime starts and accepts JSON-RPC input."],
    CODEX_APP_SERVER_EXITED: [`Codex App Server exited${details?.exitCode != null ? ` with code ${details.exitCode}` : details?.signal ? ` with signal ${details.signal}` : ""} before the connection was closed.`, "Inspect the child stderr and exit details; verify the selected executable and app-server arguments. Restart DSH after correcting the reported failure."],
  };
  if (startupFailures[code]) {
    const [message, action] = startupFailures[code];
    return failure("connection-failed", code, message, action, now, details);
  }
  const wslActions = {
    WSL_NOT_FOUND: "Install or enable WSL, and verify wsl.exe is reachable from the Windows PATH used to start DSH.",
    WSL_PLATFORM_UNSUPPORTED: "Select WSL mode only from a Windows DSH host; use a native runtime on Linux or macOS.",
    WSL_LIST_FAILED: "Verify wsl.exe --list --quiet works from the Windows DSH host and WSL is available.",
    WSL_DISTRIBUTION_UNRESOLVED: "Select an installed WSL distribution explicitly. Blank discovery requires exactly one installed distribution.",
    WSL_DISCOVERY_FAILED: "Inspect Linux discovery stderr and required utilities without changing Codex authentication.",
    WSL_DISTRIBUTION_INACCESSIBLE: "Confirm the selected distro launches /bin/sh from Windows using wsl.exe -d <distribution> --cd / --exec /bin/sh; do not terminate the distro.",
    WSL_LINUX_HOME_NOT_FOUND: "Verify the selected WSL user's passwd HOME is an existing absolute Linux directory.",
    WSL_CODEX_EXECUTABLE_NOT_FOUND: "Install the Linux-native Codex CLI in this distro or set wslCodexExecutable to its existing executable path.",
    WSL_CODEX_NOT_LINUX_NATIVE: "Select a Linux-native executable inside the distro, not Windows-mounted Codex or a PE file.",
    WSL_DEFAULT_CWD_INVALID: "Clear wslDefaultCwd to use the Linux HOME or enter an existing Linux directory.",
    WSL_CODEX_HOME_INVALID: "Clear wslCodexHome to use the Linux user's native state or enter an existing Linux directory.",
    WSL_DISCOVERY_PREREQUISITE_MISSING: "Install the Linux findmnt utility; the plugin refuses to guess whether Codex is Windows-native.",
    WSL_DISCOVERY_INVALID: "Inspect the selected distribution's discovery output; unexpected shell output or invalid Linux paths prevented safe launch.",
    WSL_CODEX_VERSION_FAILED: "Verify the configured Linux executable is Codex and codex --version succeeds inside the selected distribution.",
    WSL_APP_SERVER_UNSUPPORTED: "Update the Linux Codex CLI in the selected distribution so codex app-server --help succeeds.",
  };
  if (wslActions[code]) return failure("unavailable", code, error.message, wslActions[code], now, details);
  if (code.startsWith("WSL_") || code === "CODEX_WSL_PATH_INVALID") {
    return failure("unavailable", code,
      error.message ?? "The selected Linux Codex runtime is unavailable.",
      "Check Codex runtime settings: WSL distribution, Linux executable, home and workspace path. Explicit WSL mode never falls back to Windows Codex.",
      now);
  }
  if (code === "CODEX_EXECUTABLE_INVALID") {
    return failure("unavailable", code,
      "Codex could not start because the configured executable path is invalid.",
      "Set codexCommand or RELAY_CODEX_COMMAND to an absolute executable file, or use auto/bundled.",
      now);
  }
  if (code === "CODEX_EXECUTABLE_NOT_FOUND") {
    return failure("unavailable", code,
      "Codex could not start because the configured executable was not found.",
      "Remove the invalid codexCommand or RELAY_CODEX_COMMAND override, or set it to an absolute Codex executable path.",
      now);
  }
  if (code === "CODEX_RUNTIME_MISSING") {
    return failure("unavailable", code,
      "The Codex App Server runtime for this computer is unavailable.",
      "Reinstall dsh-codex-native-wsl so the platform runtime is restored, or set RELAY_CODEX_COMMAND to an absolute compatible executable.",
      now);
  }
  if (code === "CODEX_PLATFORM_UNSUPPORTED") {
    return failure("unavailable", code,
      "The bundled Codex App Server does not support this operating system or CPU architecture.",
      "Set RELAY_CODEX_COMMAND to an absolute path for a compatible Codex executable.",
      now);
  }
  if (code === "CODEX_APP_SERVER_NOT_RUNNING") {
    return failure("connection-failed", code,
      "Codex App Server is not running.",
      "Inspect earlier startup or plugin activation diagnostics, then restart DSH after fixing the reported process failure.",
      now);
  }
  if (["CODEX_MODEL_LIST_INVALID", "CODEX_MODEL_LIST_EMPTY"].includes(code)) {
    return failure("connection-failed", code,
      "Codex App Server did not return a usable model list.",
      "Inspect model/list, stderr and the selected Codex CLI version; check authentication only if Codex explicitly reports an auth failure. Restart DSH after fixing the selected runtime.",
      now);
  }
  return failure("connection-failed", code,
    "DSH could not connect to Codex App Server.",
    "Inspect the Codex status diagnostics for the startup phase and underlying process or protocol error, then restart DSH after correcting it.",
    now);
}

export function codexOperationalError(error) {
  const status = codexConnectionFailure(error);
  const wrapped = new Error(`${status.message} ${status.action ?? ""}`.trim(), { cause: error });
  wrapped.code = status.code;
  if (error?.details) wrapped.details = { ...error.details };
  return wrapped;
}

export function rebindRequiredStatus({ threadId, turnId = null, itemId = null }, now = Date.now()) {
  const provenance = [
    `original thread ${threadId}`,
    ...(turnId ? [`turn ${turnId}`] : []),
    ...(itemId ? [`item ${itemId}`] : []),
  ].join(", ");
  return failure("rebind-required", "CODEX_REBIND_REQUIRED",
    `This forked DSH Session could not establish a safe Codex child binding from ${provenance}.`,
    "Return to the original DSH Session and retry Fork after fixing the reported condition. Relay did not create a replacement Codex Thread.",
    now, { threadId, turnId, itemId });
}

function failure(state, code, message, action, changedAt, details) {
  return Object.freeze({
    state,
    code,
    message,
    action,
    changedAt,
    ...(details === undefined ? {} : { details: Object.freeze({ ...details }) }),
  });
}
