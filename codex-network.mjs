import { execFile } from "node:child_process";
import { isVerifiedWslNetworkRuntime } from "./wsl-runtime.mjs";
import { WSL_PROXY_MODES, normalizeWslProxyUrl, wslProxyEnvironmentArgs, listWslProxyCandidates } from "./codex-network-config.mjs";

export const CODEX_NETWORK_ENDPOINT = "https://chatgpt.com/";
export const CODEX_NETWORK_PROBE_TIMEOUT_MS = 6_000;
export const CODEX_NETWORK_TOTAL_TIMEOUT_MS = 31_000;
// No .curlrc, netrc, credential, response body, redirect, model or account call.
// Reject credential-bearing inherited proxy env without printing the value.
// All caller data travels in env/positional argv, never in this fixed trusted
// stdin script. Do not put multiline shell code in wsl.exe's Windows command line.
export const WSL_NETWORK_PROBE_SCRIPT = String.raw`
set -eu
# The fixed helper must itself be native ELF, not a Windows-mounted wrapper.
[ -x /usr/bin/curl ] || exit 96
native=$(readlink -f -- /usr/bin/curl 2>/dev/null) || exit 96
case "$native" in /mnt/[a-z]/*|*.exe|*.cmd|*.bat) exit 96;; esac
fs=$(findmnt -n -o FSTYPE --target "$native" 2>/dev/null) || exit 96
case "$fs" in 9p|drvfs|ntfs|ntfs3|fuseblk) exit 96;; esac
magic=$(od -An -tx1 -N4 -- "$native" 2>/dev/null | tr -d ' \n')
[ "$magic" = 7f454c46 ] || exit 96
for name in HTTP_PROXY HTTPS_PROXY http_proxy https_proxy ALL_PROXY all_proxy; do
  value=$(printenv "$name" 2>/dev/null || :)
  case "$value" in *'@'*) exit 97;; esac
done
case "$1" in
  inherit) set -- ;;
  direct) set -- --noproxy '*' ;;
  proxy) set -- --proxy "$2" --noproxy 'localhost,127.0.0.1,::1' ;;
  *) exit 97 ;;
esac
exec /usr/bin/curl --disable --silent --head --output /dev/null \
  --write-out '%{http_code}\n%{http_connect}\n' --connect-timeout 3 --max-time 5 \
  --proto '=https' --proto-redir '=https' --max-redirs 0 --no-location --no-netrc \
  "$@" https://chatgpt.com/ 2>/dev/null
`;

export function networkError(code, statusCode = 503) {
  return Object.assign(new Error("WSL network diagnostic is unavailable."), { code, statusCode });
}

export function parseNetworkProbeInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)
    || Object.keys(input).some(key => !["mode", "proxyUrl"].includes(key))
    || !WSL_PROXY_MODES.includes(input.mode)
    || input.mode !== "proxy" && Object.hasOwn(input, "proxyUrl")) throw networkError("CODEX_NETWORK_INPUT_INVALID", 400);
  if (input.mode !== "proxy") return { mode: input.mode };
  const proxyUrl = normalizeWslProxyUrl(input.proxyUrl);
  if (proxyUrl === undefined) throw networkError("CODEX_NETWORK_INPUT_INVALID", 400);
  return { mode: input.mode, proxyUrl };
}

export function classifyCurlNetworkResult(output = {}) {
  if (!output || typeof output !== "object") output = {};
  const raw = Buffer.isBuffer(output.stdout) ? output.stdout.toString("utf8") : String(output.stdout ?? "");
  const match = /^([0-9]{3})\r?\n([0-9]{3})\r?\n?$/.exec(raw);
  const status = match ? Number(match[1]) : 0;
  const tunnel = match ? Number(match[2]) : 0;
  if (status === 407 || tunnel === 407) return { reachable: false, classification: "proxy-authentication-required", status: 407 };
  if (output.code === 0 && status >= 100 && status <= 599 && (tunnel === 0 || tunnel === 200)) {
    return { reachable: true, classification: status === 401 || status === 403 ? "upstream-authentication-required" : "reachable", status };
  }
  const code = output.code;
  const classification = code === 5 || code === 6 ? "dns-failure" : code === 7 ? "connection-refused"
    : code === 28 || output.timedOut ? "timeout"
    : [35, 51, 58, 60, 64, 66, 77, 80, 82, 83, 90, 91].includes(code) ? "tls-failure"
    : code === 97 ? "invalid" : "connect-failure";
  return { reachable: false, classification };
}

export async function probeWslNetwork(verified, candidate, { run = runAnonymousCurl, signal } = {}) {
  if (!isVerifiedWslNetworkRuntime(verified)) throw networkError("CODEX_NETWORK_WSL_REQUIRED");
  const { mode, proxyUrl = null } = parseNetworkProbeInput(candidate);
  const settings = { wslProxyMode: mode, ...(proxyUrl ? { wslProxyUrl: proxyUrl } : {}) };
  const args = ["--distribution", verified.distribution, "--cd", verified.homeDirectory, "--exec", "/usr/bin/env",
    ...wslProxyEnvironmentArgs(settings), `HOME=${verified.homeDirectory}`, "/bin/sh", "-s", "--", mode, proxyUrl ?? ""];
  let output;
  try {
    output = await boundedNetworkRun(run, "wsl.exe", args, { shell: false, windowsHide: true, env: { ...verified.env },
      encoding: "buffer", timeout: CODEX_NETWORK_PROBE_TIMEOUT_MS, maxBuffer: 1024, signal, input: WSL_NETWORK_PROBE_SCRIPT });
  } catch (error) {
    // Errors may contain raw argv/env/credentials: consume only fixed codes and
    // the bounded numeric protocol, never copy error text or stderr anywhere.
    output = { code: Number.isInteger(error?.code) ? error.code : null, stdout: error?.stdout,
      timedOut: curlProcessTimedOut(error, signal) };
  }
  if (signal?.aborted) throw networkError("CODEX_NETWORK_CANCELLED", 409);
  return { proxyUrl, mode, ...classifyCurlNetworkResult(output) };
}

function boundedNetworkRun(run, command, args, options) {
  return new Promise((resolve, reject) => {
    let finished = false;
    let timer;
    const settle = (fn, value) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", abort);
      fn(value);
    };
    const abort = () => settle(reject, { code: "ABORT_ERR" });
    if (options.signal?.aborted) { abort(); return; }
    options.signal?.addEventListener("abort", abort, { once: true });
    timer = setTimeout(() => settle(resolve, { timedOut: true }), CODEX_NETWORK_PROBE_TIMEOUT_MS);
    Promise.resolve().then(() => run(command, args, options)).then(
      value => settle(resolve, value), error => settle(reject, error));
  });
}

function curlProcessTimedOut(error, signal) {
  // execFile also kills children when maxBuffer is exceeded; that is not a
  // network timeout and must not obscure an unknown/helper protocol failure.
  return error?.killed === true && error?.code == null && error?.signal === "SIGTERM" && !signal?.aborted;
}

export function runAnonymousCurl(command, args, options, execute = execFile) {
  const { input, ...processOptions } = options;
  return new Promise(resolve => {
    const child = execute(command, args, processOptions, (error, stdout) => resolve({
      code: error ? Number.isInteger(error.code) ? error.code : null : 0,
      timedOut: curlProcessTimedOut(error, options.signal), stdout,
    }));
    // sh -s receives ONLY the fixed trusted script. Closing stdin is required:
    // no user code/URL is interpolated, no model payload or credential is sent.
    // Cancellation or an early helper exit can produce EPIPE; its fixed exit
    // result remains authoritative rather than an unhandled stream error.
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}

/** One controller owns one bounded, coalesced anonymous diagnostic operation. */
export class CodexNetworkDiagnostics {
  constructor({ context, run } = {}) {
    if (typeof context !== "function") throw new TypeError("A selected-runtime context is required");
    this.context = context;
    this.run = run;
    this.operation = null;
    this.disposed = false;
  }
  probe(input, options) { return this.perform("probe", parseNetworkProbeInput(input), options); }
  detect(input = {}, options) {
    if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).length) {
      throw networkError("CODEX_NETWORK_INPUT_INVALID", 400);
    }
    return this.perform("detect", {}, options);
  }
  perform(method, input, { signal } = {}) {
    if (this.disposed) throw networkError("CODEX_NETWORK_CANCELLED", 409);
    if (signal?.aborted) throw networkError("CODEX_NETWORK_CANCELLED", 409);
    const context = this.context(); // refuses queued or unverified runtimes
    context.fence();
    const key = JSON.stringify([method, input, context.fingerprint]);
    if (this.operation) {
      if (this.operation.key === key) return this.operation.promise.then(value => {
        context.fence();
        if (signal?.aborted) throw networkError("CODEX_NETWORK_CANCELLED", 409);
        return structuredClone(value);
      });
      throw networkError("CODEX_NETWORK_BUSY", 409);
    }
    const cancel = new AbortController();
    const abort = () => cancel.abort();
    signal?.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(abort, CODEX_NETWORK_TOTAL_TIMEOUT_MS);
    const operation = { key, cancel };
    operation.promise = (async () => {
      const candidates = method === "probe" ? [input] : listWslProxyCandidates(context.savedUrl).map(proxyUrl => ({ mode: "proxy", proxyUrl }));
      const results = [];
      for (const candidate of candidates) {
        context.fence();
        if (cancel.signal.aborted) throw networkError("CODEX_NETWORK_CANCELLED", 409);
        results.push(await probeWslNetwork(context.verified, candidate, { run: this.run, signal: cancel.signal }));
      }
      context.fence(); // generation/runtime/account changes cannot publish late values
      if (this.disposed || cancel.signal.aborted) throw networkError("CODEX_NETWORK_CANCELLED", 409);
      return { runtime: { ...context.runtime }, results, applied: { ...context.applied }, pending: context.pending };
    })().finally(() => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      if (this.operation === operation) this.operation = null;
    });
    this.operation = operation;
    return operation.promise.then(value => structuredClone(value));
  }
  async dispose() {
    this.disposed = true;
    this.operation?.cancel.abort();
    await this.operation?.promise.catch(() => {});
  }
}
