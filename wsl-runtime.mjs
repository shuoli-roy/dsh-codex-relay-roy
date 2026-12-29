import { execFile } from "node:child_process";
import { API_PROFILE_PROBE, API_KEY_REVEAL } from './codex-api-profile.mjs';

// Never expose a reader on the launch descriptor, in diagnostics or via a path.
const keyReaders = new WeakMap();
export const wslApiKeyStamp = launch => keyReaders.get(launch)?.stamp();
export async function revealWslApiKey(launch, stamp, fence) {
  try {
    const reader = keyReaders.get(launch);
    if (reader && stamp && stamp === await reader.stamp()) {
      fence();
      const result = await reader.reveal(stamp);
      try {
        fence();
        if (result.code === 0 && !result.signal && !result.stderr?.length && stamp === await reader.stamp()) {
          fence();
          const value = String(result.stdout);
          if (/^sk-[A-Za-z0-9_-]{20,500}$/.test(value)) return value;
        }
      } finally { if (Buffer.isBuffer(result.stdout)) result.stdout.fill(0); }
    }
  } catch { /* Never forward a child error, stderr, output or input. */ }
  throw new Error('Private API login unavailable.');
}
import { API_CATALOG_SCRIPT, apiCatalogError, fetchApiIntersection } from './codex-api-catalog.mjs';

// A status record, cloned launch or verified network probe cannot authorize a
// credential-bearing request. Bind the operation to this exact private launch.
const catalogReaders = new WeakMap();
export async function readWslApiCatalog(launch, models, fence) {
  const reader = catalogReaders.get(launch);
  if (!reader) throw apiCatalogError();
  return reader(models, fence);
}
import { randomUUID } from "node:crypto";
import { toWslPath } from "./wsl-path.mjs";
import { normalizeWslNetworkSettings, wslProxyEnvironmentArgs } from "./codex-network-config.mjs";

const verifiedNetworkRuntimes = new WeakSet();
export function isVerifiedWslNetworkRuntime(value) { return verifiedNetworkRuntimes.has(value); }

// Fixed scripts only: all caller-controlled strings travel as positional arguments.
export const WSL_DISCOVERY_SCRIPT = String.raw`
set -eu
# Fixed marker distinguishes a Linux discovery failure from wsl.exe failing
# to enter the selected distribution; never emitted on protocol stdout.
printf 'DSH_WSL_DISCOVERY_READY\n' >&2
fail() { status="$1"; shift; printf '%s\n' "$*" >&2; exit "$status"; }
linux_path() { case "$1" in /*) ;; *) return 1;; esac; }
reject_windows() {
  lower=$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]')
  case "$lower" in /mnt/[a-z]/*|*.exe|*.cmd|*.bat) return 1;; esac
  if command -v findmnt >/dev/null 2>&1; then
    fs=$(findmnt -n -o FSTYPE --target "$1" 2>/dev/null || :)
    case "$fs" in 9p|drvfs|ntfs|ntfs3|fuseblk) return 1;; esac
  else
    fail 36 'findmnt is required to rule out Windows-mounted executables'
  fi
}
home=
if command -v getent >/dev/null 2>&1; then
  record=$(getent passwd "$(id -u)" || :)
  if [ -n "$record" ]; then home=$(printf '%s\n' "$record" | cut -d: -f6); fi
fi
[ -n "$home" ] || home=$(printenv HOME || :)
linux_path "$home" || fail 31 'Unable to discover a Linux HOME for the WSL user'
[ -d "$home" ] || fail 31 'Discovered Linux HOME is not a directory'
export HOME="$home"
exe="$1"
if [ -z "$exe" ]; then
  exe=$(command -v codex || :)
  if [ -z "$exe" ]; then exe="$home/.local/bin/codex"; fi
fi
linux_path "$exe" || fail 33 'Codex must be an absolute Linux executable path'
reject_windows "$exe" || fail 33 'Refusing a Windows-mounted or Windows Codex executable'
canonical=$(readlink -f -- "$exe") || fail 32 'Unable to resolve Codex executable'
reject_windows "$canonical" || fail 33 'Codex symlink resolves to a Windows executable or mount'
[ -f "$canonical" ] && [ -x "$canonical" ] || fail 32 'Linux Codex executable is missing or not executable'
magic=$(od -An -tx1 -N2 -- "$canonical" | tr -d ' \n')
[ "$magic" != 4d5a ] || fail 33 'Refusing a Windows PE executable'
cwd="$2"
[ -n "$cwd" ] || cwd="$home"
linux_path "$cwd" && [ -d "$cwd" ] || fail 34 'WSL default cwd must be an existing Linux directory'
if [ -n "$3" ]; then
  linux_path "$3" && [ -d "$3" ] || fail 35 'Explicit CODEX_HOME must be an existing Linux directory'
fi
codex_home="$3"
if [ -z "$codex_home" ]; then codex_home=$(printenv CODEX_HOME || :); fi
[ -n "$codex_home" ] || codex_home="$home/.codex"
linux_path "$codex_home" || fail 35 'Linux CODEX_HOME must be an absolute Linux path'
# An alternate spelling, symlink or bind mount must not reopen the protected
# state with a legacy (unpinned) provider or arbitrary startup arguments.
api_root="$home/.codex-relay-api"
if [ "$codex_home" != "$api_root" ] && [ -d "$api_root" ] && [ "$codex_home" -ef "$api_root" ]; then
  fail 35 'Use the dedicated API account profile instead of an alias'
fi
printf '%s\000%s\000%s\000%s\000' "$home" "$canonical" "$cwd" "$codex_home"
`;

// The unique token scopes cleanup to this launch and its inherited descendants.
// Re-read environ immediately before each signal; never use killall or terminate a distro.
export const WSL_CLEANUP_SCRIPT = String.raw`
set -eu
[ -r /proc/self/environ ] || { printf '%s\n' 'Scoped cleanup requires readable Linux /proc' >&2; exit 1; }
printf 'probe\000' | grep -zFxq probe || { printf '%s\n' 'Scoped cleanup requires grep with NUL record support' >&2; exit 1; }
needle="DSH_CODEX_WSL_INSTANCE=$1"
signal="$2"
for entry in /proc/[0-9]*/environ; do
  [ -r "$entry" ] || continue
  if grep -zFxq -- "$needle" "$entry" 2>/dev/null; then
    pid=$(basename "$(dirname "$entry")")
    if grep -zFxq -- "$needle" "$entry" 2>/dev/null; then kill "-$signal" "$pid" 2>/dev/null || :; fi
  fi
done
`;

// WSL probes may invoke a user-configured executable; even stderr from
// --version/--help must never copy common credential shapes to DSH logs.
function safeProbeMessage(value) {
  return String(value ?? "").slice(-2048)
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "")
    .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "")
    .replace(/(authorization\s*[:=]\s*)(?:bearer\s+)?[^\r\n]+/gi, "$1[REDACTED]")
    .replace(/((?:api[_-]?key|access[_-]?token|refresh[_-]?token|id[_-]?token|password|secret)\s*["']?\s*[:=]\s*["']?)[^\s,;"'}]+/gi, "$1[REDACTED]")
    .replace(/\bsk-[A-Za-z0-9_-]+/g, "[REDACTED]");
}

export function sanitizeWslEnvironment(input = process.env) {
  const env = {};
  const blocked = new Set(["HOME", "CODEX_HOME", "USERPROFILE", "DSH_HOME"]);
  for (const [key, value] of Object.entries(input)) {
    if (blocked.has(key.toUpperCase()) || key.toUpperCase().startsWith("DSH_")
      || key.toUpperCase() === "WSLENV") continue;
    env[key] = value;
  }
  const transfer = Object.entries(input).find(([key]) => key.toUpperCase() === "WSLENV")?.[1];
  if (typeof transfer === "string") {
    env.WSLENV = transfer.split(":").filter((entry) => {
      const name = entry.split("/")[0].toUpperCase();
      return name && !blocked.has(name) && !name.startsWith("DSH_")
        && name !== "PATH" && name !== "WSLENV";
    }).join(":");
  }
  return env;
}

const DISCOVERY_ERRORS = Object.freeze({
  31: ["WSL_LINUX_HOME_NOT_FOUND", "The selected Linux user has no usable HOME"],
  32: ["WSL_CODEX_EXECUTABLE_NOT_FOUND", "Linux Codex executable was not found or is not executable"],
  33: ["WSL_CODEX_NOT_LINUX_NATIVE", "Codex candidate is not a Linux-native executable"],
  34: ["WSL_DEFAULT_CWD_INVALID", "WSL startup cwd is not an existing Linux directory"],
  35: ["WSL_CODEX_HOME_INVALID", "Linux CODEX_HOME is invalid"],
  36: ["WSL_DISCOVERY_PREREQUISITE_MISSING", "Linux executable validation requires findmnt"],
});

export function decodeWslOutput(value) {
  if (!Buffer.isBuffer(value)) return String(value ?? "").replace(/^\uFEFF/, "");
  const utf16 = value[0] === 0xff && value[1] === 0xfe
    || value.subarray(0, 128).includes(0);
  return value.toString(utf16 ? "utf16le" : "utf8").replace(/^\uFEFF/, "");
}

export async function resolveWslLaunch(config = {}, dependencies = {}) {
  const { platform = process.platform, env: hostEnv = process.env,
    run = runWslCommand, mapPath: mapper = toWslPath } = dependencies;
  if (platform !== "win32") throw failure("WSL_PLATFORM_UNSUPPORTED", "WSL runtime mode requires a Windows host.");
  const network = normalizeWslNetworkSettings(config);
  const env = sanitizeWslEnvironment(hostEnv);
  const options = { env, shell: false, windowsHide: true, encoding: "buffer", timeout: 15_000, maxBuffer: 1024 * 1024 };
  async function probe(args, code, label) {
    try {
      const result = await run("wsl.exe", args, options);
      if (result.code != null && result.code !== 0 || result.signal) {
        const error = new Error(safeProbeMessage(decodeWslOutput(result.stderr).trim()) || `exit ${result.code ?? result.signal}`);
        error.exitCode = result.code;
        error.stderr = safeProbeMessage(decodeWslOutput(result.stderr));
        throw error;
      }
      return result;
    } catch (cause) {
      if (cause.code === "ENOENT") throw failure("WSL_NOT_FOUND", "wsl.exe was not found. Install WSL and ensure it is available on the Windows PATH.", cause);
      if (code === "WSL_DISCOVERY_FAILED") {
        const stderr = decodeWslOutput(cause.stderr);
        if (!stderr.includes("DSH_WSL_DISCOVERY_READY")) {
          throw failure("WSL_DISTRIBUTION_INACCESSIBLE", `WSL could not run Linux discovery in the selected distribution: ${safeProbeMessage(cause.message)}`, cause);
        }
        const exitCode = cause.exitCode ?? (typeof cause.code === "number" ? cause.code : null);
        const identified = DISCOVERY_ERRORS[exitCode];
        if (identified) {
          const reason = safeProbeMessage(stderr.replace("DSH_WSL_DISCOVERY_READY", "").trim()).slice(-500);
          throw failure(identified[0], `${identified[1]}${reason ? `: ${reason}` : ""}.`, cause);
        }
      }
      throw failure(code, `${label}: ${safeProbeMessage(cause.message)}. Check the selected WSL distribution and Linux Codex installation.`, cause);
    }
  }
  const listed = await probe(["--list", "--quiet"], "WSL_LIST_FAILED", "Unable to list WSL distributions");
  const distributions = [...new Set(decodeWslOutput(listed.stdout).split(/\r?\n/).map((name) => name.trim()).filter(Boolean))];
  const requested = setting(config.wslDistribution);
  const matches = requested ? distributions.filter((name) => name.toLowerCase() === requested.toLowerCase()) : distributions;
  if (matches.length !== 1) throw failure("WSL_DISTRIBUTION_UNRESOLVED", requested
    ? `WSL distribution ${JSON.stringify(requested)} was not uniquely found. Select an installed distribution.`
    : `Found ${distributions.length} WSL distributions. Set wslDistribution explicitly unless exactly one is installed.`);
  const distribution = matches[0];
  const mapPath = (value) => mapper(value, distribution);
  const explicitExecutable = setting(config.wslCodexExecutable);
  const codexHome = setting(config.wslCodexHome);
  const configuredCwd = setting(config.wslDefaultCwd);
  for (const [label, value] of [["wslCodexExecutable", explicitExecutable], ["wslCodexHome", codexHome], ["wslDefaultCwd", configuredCwd]]) {
    if (value && (!value.startsWith("/") || /[\0\r\n]/.test(value))) {
      throw failure("WSL_CONFIG_INVALID", `${label} must be an absolute Linux path.`);
    }
  }
  const cwd = configuredCwd ? mapPath(configuredCwd) : "";
  const base = ["--distribution", distribution];
  const discovered = await probe([...base, "--cd", "/", "--exec", "/bin/sh", "-c", WSL_DISCOVERY_SCRIPT,
    "dsh-wsl-discovery", explicitExecutable, cwd, codexHome], "WSL_DISCOVERY_FAILED", "Linux Codex discovery failed (or distribution is inaccessible)");
  const fields = Buffer.isBuffer(discovered.stdout) ? discovered.stdout.toString("utf8").split("\0") : String(discovered.stdout).split("\0");
  if (fields.length !== 5 || fields[4] !== "" || fields.slice(0, 4).some((field) => !field.startsWith("/") || /[\r\n]/.test(field))) {
    throw failure("WSL_DISCOVERY_INVALID", "WSL discovery returned invalid paths.");
  }
  const [homeDirectory, executable, defaultCwd, effectiveCodexHome] = fields;
  // This descriptor can only be minted after the actual selected distro/user
  // returned validated Linux discovery paths. Status text alone is not proof.
  const verifiedNetworkRuntime = Object.freeze({ distribution, homeDirectory, env: Object.freeze({ ...env }) });
  verifiedNetworkRuntimes.add(verifiedNetworkRuntime);
  const instanceToken = randomUUID();
  const apiHome = `${homeDirectory}/.codex-relay-api`;
  const reserved = effectiveCodexHome === apiHome;
  let apiKeyProof, readCatalog, keyReader;
  if (config.apiKeyProfileId && !reserved) throw failure('WSL_CODEX_HOME_INVALID', 'The API profile must belong to the selected Linux user.');
  if (reserved) {
    if (codexHome !== apiHome || !config.apiKeyProfileId) throw failure('WSL_CODEX_HOME_INVALID', 'Select a dedicated named account profile.');
    const systemRoot = hostEnv.SystemRoot ?? hostEnv.SYSTEMROOT ?? 'C:\\Windows';
    const isolated = (script, mode, ...args) => run(`${systemRoot}\\System32\\wsl.exe`,
      [...base, '--cd', '/', '--exec', '/usr/bin/python3', '-I', '-S', '-B', '-c',
        script, homeDirectory, codexHome, executable, mode, ...args],
      { ...options, env: { SystemRoot: systemRoot, WSLENV: '' }, timeout: args.length ? 12_000 : 4000, maxBuffer: 4096 });
    async function prove(mode) {
      const result = await isolated(API_PROFILE_PROBE, mode);
      const stamp = String(result.stdout).trim();
      const format = mode === 'catalog' ? /^\d+(:\d+){6}$/ : /^\d+:\d+:\d+$/;
      return result.code === 0 && !result.signal && format.test(stamp) ? stamp : null;
    }
    const initial = await prove('launch').catch(() => null);
    if (!initial) throw failure('WSL_CODEX_HOME_INVALID', 'Use the official Codex package and a private Linux API profile directory (mode 700).');
    apiKeyProof = async mode => (await prove(mode)) === initial;
    keyReader = {
      async stamp() {
        const stamp = await prove('catalog').catch(() => null); // metadata only
        return stamp?.startsWith(initial + ':') ? stamp : null;
      },
      reveal: stamp => isolated(API_KEY_REVEAL, 'reveal', stamp),
    };
    readCatalog = async (models, fence) => {
      const stamp = await prove('catalog').catch(() => null);
      fence();
      if (!stamp?.startsWith(initial + ':')) throw apiCatalogError();
      const result = await fetchApiIntersection(models, hashes => isolated(API_CATALOG_SCRIPT, 'catalog', stamp,
        hashes, network.wslProxyMode, network.wslProxyMode === 'proxy' ? network.wslProxyUrl : ''));
      fence();
      if (stamp !== await prove('catalog').catch(() => null)) throw apiCatalogError();
      fence();
      return result;
    };
  }
  const clean = reserved ? ['OPENAI_BASE_URL','OPENAI_API_BASE','OPENAI_API_KEY','CODEX_API_KEY','CODEX_BASE_URL',
    'CODEX_LOG','RUST_LOG','RUST_LOG_STYLE','RUST_BACKTRACE','CODEX_LOG_DIR','NODE_OPTIONS','NODE_DEBUG',
    'SSL_CERT_FILE','SSL_CERT_DIR','REQUESTS_CA_BUNDLE','CODEX_CA_CERTIFICATE'].map(name => `--unset=${name}`) : [];
  const argsPrefix = [...base, "--cd", defaultCwd, "--exec", "/usr/bin/env", ...clean, ...wslProxyEnvironmentArgs(network), `HOME=${homeDirectory}`, 
    ...(codexHome ? [`CODEX_HOME=${codexHome}`] : []), `DSH_CODEX_WSL_INSTANCE=${instanceToken}`, executable];
  let version;
  try {
    const versionResult = await probe([...argsPrefix, "--version"], "WSL_CODEX_VERSION_FAILED", "Linux Codex version check failed");
    version = decodeWslOutput(versionResult.stdout).trim();
    if (!/codex/i.test(version)) throw failure("WSL_CODEX_VERSION_FAILED", "The Linux executable did not identify itself as Codex.");
    const helpResult = await probe([...argsPrefix, "app-server", "--help"], "WSL_APP_SERVER_UNSUPPORTED", "Linux Codex lacks app-server support");
    const help = decodeWslOutput(helpResult.stdout) + decodeWslOutput(helpResult.stderr);
    if (!/app-server/i.test(help)) {
      throw failure("WSL_APP_SERVER_UNSUPPORTED", "Linux Codex app-server help does not identify app-server support. Update Linux Codex.");
    }
  } catch (error) {
    // No Codex process/auth RPC is needed to diagnose a verified Linux network.
    error.verifiedWslRuntime = verifiedNetworkRuntime;
    throw error;
  }
  const cleanup = async (signal = "TERM") => {
    if (!["TERM", "KILL"].includes(signal)) throw new TypeError("Unsupported cleanup signal");
    await probe([...base, "--cd", "/", "--exec", "/bin/sh", "-c", WSL_CLEANUP_SCRIPT,
      "dsh-wsl-cleanup", instanceToken, signal], "WSL_CLEANUP_FAILED", "Scoped Linux process cleanup failed");
  };
  const launch = Object.freeze({ command: "wsl.exe", argsPrefix, env, shell: false, stdio: ["pipe", "pipe", "pipe"],
    source: "wsl", mode: "wsl", distribution, executable, homeDirectory, version, codexHome: effectiveCodexHome,
    ...network, verifiedNetworkRuntime, ...(apiKeyProof ? { apiKeyProof } : {}),
    codexHomeOverride: codexHome || undefined, codexHomeStrategy: codexHome ? "explicit" : "linux-environment-or-default",
    defaultCwd, mapPath, cleanup, diagnostics: { distribution, executable, homeDirectory, defaultCwd, version,
      codexHome: effectiveCodexHome, codexHomeStrategy: codexHome ? "explicit" : "linux-environment-or-default",
      ...network, transport: "stdio (upstream default)" } });
  if (keyReader) keyReaders.set(launch, keyReader);
  if (readCatalog) catalogReaders.set(launch, readCatalog);
  return launch;
}

export function runWslCommand(command, args, options) {
  return new Promise((resolve, reject) => {
    execFile(command, args, options, (error, stdout, stderr) => {
      if (error) {
        error.stderr = safeProbeMessage(decodeWslOutput(stderr));
        error.exitCode = typeof error.code === "number" ? error.code : null;
        error.message += stderr?.length ? `: ${safeProbeMessage(decodeWslOutput(stderr).trim())}` : "";
        reject(error);
      } else resolve({ stdout, stderr, code: 0 });
    });
  });
}

export async function stopWslProcess(child, { graceMs = 1_000, terminateMs = 1_000, cleanup } = {}) {
  if (!child) return { exited: true, forced: false, errors: [] };
  let exited = child.exitCode != null || child.signalCode != null;
  let wake;
  const onExit = () => { exited = true; wake?.(); };
  child.once("exit", onExit);
  const errors = [];
  const attempt = async (fn) => { try { await fn(); } catch (error) { errors.push(error); } };
  const wait = (ms) => exited ? Promise.resolve() : new Promise((resolve) => {
    const timer = setTimeout(() => { wake = undefined; resolve(); }, ms);
    wake = () => { clearTimeout(timer); wake = undefined; resolve(); };
  });
  let forced = false;
  try {
    if (!exited) {
      await attempt(() => child.stdin?.end());
      await wait(graceMs);
    }
    // Cleanup inherited descendants even if the relay already exited.
    if (cleanup) await attempt(() => cleanup("TERM"));
    if (!exited) {
      forced = true;
      await wait(terminateMs);
    }
    if (cleanup) await attempt(() => cleanup("KILL"));
    if (!exited) {
      await attempt(() => child.kill("SIGKILL"));
      await wait(terminateMs);
    }
    return { exited, forced, errors };
  } finally { child.removeListener("exit", onExit); }
}

function setting(value) { return typeof value === "string" ? value.trim() : ""; }
function failure(code, message, cause) { return Object.assign(new Error(message, cause ? { cause } : undefined), { code }); }
