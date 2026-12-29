import { createHash, randomUUID } from 'node:crypto';
import { runWslCommand, decodeWslOutput, WSL_CLEANUP_SCRIPT } from './wsl-runtime.mjs';
import { wslProxyEnvironmentArgs } from './codex-network-config.mjs';
import { standalonePath, releasePin, STANDALONE_ORIGIN, STANDALONE_PROBE, STANDALONE_UPGRADE, STANDALONE_SETTLE } from './codex-standalone.mjs';
// Disk selection, NOT a mutation of a running app-server's launch descriptor.
// Only a proved transaction for this exact retained launch can advance it.
const diskSelections = new WeakMap();
const MAINTENANCE_CLEANUP_SCRIPT = WSL_CLEANUP_SCRIPT.replace('DSH_CODEX_WSL_INSTANCE=', 'DSH_CODEX_MAINTENANCE_INSTANCE=');
const MAINTENANCE_VERIFY_STOP_SCRIPT = String.raw`
set -eu
[ -r /proc/self/environ ] || exit 1
printf 'probe\000' | grep -zFxq probe || exit 1
needle="DSH_CODEX_MAINTENANCE_INSTANCE=$1"
for attempt in 1 2 3 4 5 6 7 8 9 10; do
  found=0
  for entry in /proc/[0-9]*/environ; do
    [ -r "$entry" ] || continue
    if grep -zFxq -- "$needle" "$entry" 2>/dev/null; then found=1; break; fi
  done
  [ "$found" = 1 ] || exit 0
  sleep 0.1
done
exit 1
`;

// Read-only fallback if strict standalone metadata, ownership or Python is
// unavailable. It may probe only the already-known executable when it is STILL
// the path the existing launch selection resolves to, never a guessed install.
export const SELECTED_VERSION_SCRIPT = String.raw`
set -eu
exe="$1"; selected="$2"
[ -n "$selected" ] || selected=$(command -v codex || :)
[ -n "$selected" ] || selected="$HOME/.local/bin/codex"
[ "$(readlink -f -- "$selected")" = "$exe" ] || exit 1
exec "$exe" --version
`;
export const CODEX_REGISTRY_URL = 'https://registry.npmjs.org/@openai%2Fcodex/latest';
export const CODEX_OFFICIAL_REGISTRY = 'https://registry.npmjs.org';
export const CLI_INTENT_TTL_MS = 120_000;
const SEMVER = /^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/;
export function stableCodexVersion(value) { return typeof value === 'string' && SEMVER.test(value) ? value : null; }
export function parseCodexVersion(value) {
  if (typeof value !== 'string' || value.length > 256) return null;
  const match = /^codex(?:-cli)? (\S+)\s*$/.exec(value);
  return match ? stableCodexVersion(match[1]) : null;
}
export function compareCodexVersions(a, b) {
  if (!stableCodexVersion(a) || !stableCodexVersion(b)) return null;
  const left = a.split('.').map(Number), right = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (left[i] !== right[i]) return left[i] < right[i] ? -1 : 1;
  return 0;
}
export function maintenanceError(code, statusCode = 409) {
  return Object.assign(new Error(code), { code, statusCode });
}
export function validUpgradeInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || !Object.hasOwn(input, 'intent')
    || !Object.hasOwn(input, 'confirmed') || input.confirmed !== true || typeof input.intent !== 'string'
    || !/^[A-Za-z0-9_-]{1,128}$/.test(input.intent)) return false;
  return Object.hasOwn(input, 'background') ? input.background === true && Object.keys(input).length === 3
    : input.background === undefined && Object.keys(input).length === 2;
}
function cancelled(signal) { if (signal?.aborted) throw maintenanceError('CODEX_MAINTENANCE_CANCELLED'); }
function hash(value) { return createHash('sha256').update(JSON.stringify(value)).digest('hex'); }

// No local auth/config/session files are read. These are filesystem ownership and
// package/bin metadata checks, not a claim that a locally tampered npm is trusted.
export const NPM_PROVENANCE_NODE = String.raw`
const fs = require('node:fs'), path = require('node:path');
const [exe, alias, npm, prefix, root, version, expected] = process.argv.slice(1);
const real = p => fs.realpathSync(p);
const linux = p => typeof p === 'string' && p.startsWith('/') && !/[\x00-\x1f\x7f]/.test(p) && !/^\/mnt\/[a-z](\/|$)/i.test(p);
let result = { supported: false, reason: 'manual' };
try {
  if (process.getuid() === 0 || process.env.SUDO_UID || process.env.SUDO_USER) throw Error('root');
  if (![exe, alias, npm, prefix, root].every(linux)) throw Error('manual');
  const uid = process.getuid(), pkgDir = path.join(root, '@openai/codex');
  const pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'));
  const npmReal = real(npm), npmDir = path.dirname(path.dirname(npmReal));
  const manager = JSON.parse(fs.readFileSync(path.join(npmDir, 'package.json'), 'utf8'));
  const expectedBin = path.join(pkgDir, 'bin/codex.js'), prefixBin = path.join(prefix, 'bin/codex');
  if (manager.name !== 'npm' || path.basename(npmReal) !== 'npm-cli.js' || manager.bin?.npm !== 'bin/npm-cli.js') throw Error('manager');
  if (root !== path.join(prefix, 'lib/node_modules') || pkg.name !== '@openai/codex' || pkg.version !== version
    || (typeof pkg.bin === 'string' ? pkg.bin : pkg.bin?.codex) !== 'bin/codex.js'
    || !fs.lstatSync(prefixBin).isSymbolicLink() || real(prefixBin) !== real(expectedBin)
    || real(alias) !== real(expectedBin) || real(exe) !== real(expectedBin)) throw Error('manual');
  for (const p of [prefix, path.join(prefix, 'bin'), root, pkgDir, expectedBin, prefixBin]) {
    if (fs.statSync(p).uid !== uid) throw Error('permissions');
    fs.accessSync(p, fs.constants.W_OK);
  }
  // Include inode/mtime and manager identity: replacement between check and
  // install is rejected even if package/version strings were left unchanged.
  const identity = [prefix, root, real(alias), npmReal, uid,
    ...[expectedBin, path.join(pkgDir, 'package.json'), npmReal].map(p => {
      const s = fs.statSync(p); return [s.dev, s.ino, s.size, s.mtimeMs, s.uid];
    })];
  result = { supported: true, reason: 'supported', prefix, npm: npmReal, alias, identity };
} catch (error) {
  const reason = ['root', 'manager', 'permissions'].includes(error.message) ? error.message
    : ['EACCES', 'EPERM', 'EROFS'].includes(error.code) ? 'permissions' : 'manual';
  result = { supported: false, reason };
}
process.stdout.write(JSON.stringify(result));
if (expected && JSON.stringify(result) !== expected) process.exitCode = 42;
`;

// Caller-controlled data is positional argv, never expanded into script source.
export const NPM_PROVENANCE_SCRIPT = String.raw`
set -eu
exe="$1"; selected="$2"; version="$3"; node_script="$4"
[ -n "$selected" ] || selected=$(command -v codex || :)
npm=$(command -v npm || :)
node=$(command -v node || :)
case "$npm:$node" in /*:/*) ;; *) printf '{"supported":false,"reason":"manager"}'; exit 0;; esac
prefix=$("$npm" prefix --global 2>/dev/null) || { printf '{"supported":false,"reason":"manager"}'; exit 0; }
root=$("$npm" root --global 2>/dev/null) || { printf '{"supported":false,"reason":"manager"}'; exit 0; }
"$node" -e "$node_script" -- "$exe" "$selected" "$npm" "$prefix" "$root" "$version"
`;
export const NPM_UPGRADE_SCRIPT = String.raw`
set -eu
exe="$1"; selected="$2"; version="$3"; node_script="$4"; expected="$5"; target="$6"
npm=$(command -v npm); node=$(command -v node)
prefix=$("$npm" prefix --global); root=$("$npm" root --global)
"$node" -e "$node_script" -- "$exe" "$selected" "$npm" "$prefix" "$root" "$version" "$expected" >/dev/null
actual=$("$exe" --version)
case "$actual" in "codex-cli $version"|"codex $version") ;; *) exit 43;; esac
# Package, registry and flags are fixed by the Host. No sudo, arbitrary package,
# unpinned tag, lifecycle scripts, config/credential writes or prefix rerouting.
exec "$npm" install --global --prefix "$prefix" --registry=https://registry.npmjs.org --@openai:registry=https://registry.npmjs.org --strict-ssl=true --ignore-scripts --no-audit --no-fund -- "@openai/codex@$target"
`;

async function boundedJson(url, { fetchImpl = globalThis.fetch, signal, timeoutMs = 8_000, maxBytes = 64 * 1024 } = {}) {
  const abort = new AbortController();
  const onAbort = () => abort.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(onAbort, timeoutMs);
  let reader;
  try {
    cancelled(signal);
    const response = await fetchImpl(url, { signal: abort.signal, redirect: 'error',
      headers: { accept: 'application/json', 'user-agent': 'dsh-codex-relay/1' }, credentials: 'omit' });
    if (!response.ok || !response.body?.getReader) throw maintenanceError('CODEX_MAINTENANCE_REGISTRY', 502);
    const length = response.headers?.get('content-length');
    if (length !== null && length !== undefined && (!/^\d+$/.test(length) || Number(length) > maxBytes)) {
      throw maintenanceError('CODEX_MAINTENANCE_REGISTRY', 502);
    }
    reader = response.body.getReader();
    const chunks = []; let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      cancelled(signal);
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw maintenanceError('CODEX_MAINTENANCE_REGISTRY', 502);
      chunks.push(Buffer.from(value));
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    cancelled(signal);
    throw maintenanceError('CODEX_MAINTENANCE_REGISTRY', 502);
  } finally {
    clearTimeout(timer); signal?.removeEventListener('abort', onAbort);
    if (reader) { try { await reader.cancel(); } catch {} try { reader.releaseLock(); } catch {} }
  }
}

export async function fetchLatestCodex(options) {
  const pkg = await boundedJson(CODEX_REGISTRY_URL, options);
  if (pkg?.name !== '@openai/codex' || !stableCodexVersion(pkg.version)) throw maintenanceError('CODEX_MAINTENANCE_REGISTRY', 502);
  return pkg.version;
}

async function fetchReleasePin(version, arch, options) {
  let pin;
  try {
    const manifest = await boundedJson(`${STANDALONE_ORIGIN}/${version}/release.json`, { ...options, maxBytes: 512 * 1024 });
    pin = releasePin(manifest, version, arch);
  } catch { cancelled(options.signal); }
  if (!pin) throw maintenanceError('CODEX_MAINTENANCE_MANIFEST', 502);
  return pin;
}

// Closed protocol: only a numeric exit from the fixed Python installer is
// interpreted. Do not pass through raw WSL errors, stderr or package data.
const INSTALL_EXIT = new Map([
  [71, 'DOWNLOAD'], [72, 'INTEGRITY'], [73, 'PACKAGE'], [74, 'CONFLICT'],
  [75, 'STORAGE'], [76, 'TIMEOUT'], [77, 'VERIFY'], [78, 'STALE'], [79, 'INSTALL'],
]);
function installerFailure(error, standalone) {
  if (error?.killed === true || error?.code === 'ETIMEDOUT') return maintenanceError('CODEX_MAINTENANCE_TIMEOUT', 504);
  const code = standalone && INSTALL_EXIT.get(error?.exitCode ?? error?.code);
  if (code) return maintenanceError('CODEX_MAINTENANCE_' + code, code === 'TIMEOUT' ? 504 : ['CONFLICT','STALE'].includes(code) ? 409 : 502);
  return maintenanceError('CODEX_MAINTENANCE_INSTALL', 502);
}

export class CodexCliMaintenance {
  constructor({ runtime, run = runWslCommand, fetchImpl, now = Date.now, uuid = randomUUID } = {}) {
    if (typeof runtime?.maintenanceContext !== 'function') throw new TypeError('Selected Codex maintenance context required');
    Object.assign(this, { runtime, run, fetchImpl, now, uuid });
    this.pending = false; this.disposed = false; this.intents = new Map(); this.abort = new AbortController();
  }
  dispose() {
    this.disposed = true; this.abort.abort(); this.intents.clear();
    this.forgetJob();
  }
  forgetJob() {
    clearTimeout(this.job?.timer);
    this.job = null;
  }
  finishJob(job, outcome) {
    if (this.disposed || this.job !== job) return;
    job.outcome = outcome;
    job.expires = this.now() + 300_000;
    job.timer = setTimeout(() => { if (this.job === job) this.forgetJob(); }, 300_000);
    job.timer.unref?.();
  }
  // Only a new, admitted local browser request with the opaque receipt can
  // poll an accepted upgrade. No route or tool lists active receipts.
  async status(input, { signal, browser = false } = {}) {
    if (!browser) throw maintenanceError('CODEX_MAINTENANCE_FORBIDDEN', 403);
    cancelled(signal); cancelled(this.abort.signal);
    const job = this.job;
    if (!job || input?.jobId !== job.id) throw maintenanceError('CODEX_MAINTENANCE_STALE');
    if (!job.outcome) return { pending: true, jobId: job.id };
    if (job.expires <= this.now()) {
      this.forgetJob(); throw maintenanceError('CODEX_MAINTENANCE_STALE');
    }
    if (job.outcome.failure) throw maintenanceError(job.outcome.failure, 502);
    if (this.context().fingerprint !== job.fingerprint) throw maintenanceError('CODEX_MAINTENANCE_STALE');
    return job.outcome.value;
  }
  context() {
    if (this.disposed) throw maintenanceError('CODEX_MAINTENANCE_CANCELLED');
    if (this.cleanupUncertain) throw maintenanceError('CODEX_MAINTENANCE_CLEANUP', 503);
    return this.runtime.maintenanceContext();
  }
  async execute(context, args, { signal, timeout = 15_000, settling = false } = {}) {
    // A cancelled browser or superseded selection must not prevent recovery of
    // this operation's private receipt in its ORIGINAL distro/user/store.
    if (settling && !args.includes(STANDALONE_SETTLE)) throw maintenanceError('CODEX_MAINTENANCE_FORBIDDEN');
    cancelled(signal); if (!settling) context.fence();
    const abort = new AbortController();
    const stop = () => abort.abort();
    const signals = settling ? [] : [signal, this.abort.signal];
    for (const s of signals) { if (s?.aborted) stop(); else s?.addEventListener('abort', stop, { once: true }); }
    const token = randomUUID();
    const scopedArgs = args.filter(arg => !String(arg).startsWith('DSH_CODEX_WSL_INSTANCE='));
    const envIndex = scopedArgs.indexOf('/usr/bin/env');
    if (envIndex < 0) throw maintenanceError('CODEX_MAINTENANCE_PROBE', 502);
    let assignment = envIndex + 1;
    while (scopedArgs[assignment]?.startsWith('--unset=')) assignment++;
    scopedArgs.splice(assignment, 0, `DSH_CODEX_MAINTENANCE_INSTANCE=${token}`);
    let completed = false;
    try {
      const result = await this.run('wsl.exe', scopedArgs, { env: context.launch.env, shell: false, windowsHide: true,
        encoding: 'buffer', timeout, maxBuffer: 64 * 1024, signal: abort.signal });
      if (!settling) { cancelled(signal); cancelled(this.abort.signal); context.fence(); }
      if (result.code != null && result.code !== 0 || result.signal) {
        throw Object.assign(maintenanceError('CODEX_MAINTENANCE_PROBE', 502), { exitCode: result.code });
      }
      completed = true;
      return Buffer.isBuffer(result.stdout) ? result.stdout.toString('utf8') : decodeWslOutput(result.stdout);
    } finally {
      for (const s of signals) s?.removeEventListener('abort', stop);
      // Killing wsl.exe alone need not stop its Linux descendants. Clean up only
      // this operation's unique token, never the live app-server's launch token.
      if (!completed) {
        let verifiedStopped = false;
        for (const action of ['TERM', 'KILL', 'CHECK']) {
          try {
            const cleanup = await this.run('wsl.exe', ['--distribution', context.launch.distribution, '--cd', '/', '--exec', '/bin/sh', '-c',
              action === 'CHECK' ? MAINTENANCE_VERIFY_STOP_SCRIPT : MAINTENANCE_CLEANUP_SCRIPT,
              'dsh-codex-maintenance-cleanup', token, action],
              { env: context.launch.env, shell: false, windowsHide: true, encoding: 'buffer', timeout: 3000, maxBuffer: 4096 });
            if (action === 'CHECK' && (cleanup.code == null || cleanup.code === 0) && !cleanup.signal) verifiedStopped = true;
          } catch {}
        }
        // If npm's descendants could still mutate files, retain the process-wide
        // lease until Harness restarts. A broken cleanup must not admit a second
        // installer/turn into an installation with unknown mutation state.
        if (!verifiedStopped && [NPM_UPGRADE_SCRIPT, STANDALONE_UPGRADE, STANDALONE_SETTLE].some(s => args.includes(s))) this.cleanupUncertain = true;
      }
    }
  }
  scriptArgs(context, script, args) {
    return ['--distribution', context.launch.distribution, '--cd', '/', '--exec', '/usr/bin/env',
      ...wslProxyEnvironmentArgs(context.launch), `HOME=${context.launch.homeDirectory}`, 'NO_UPDATE_NOTIFIER=1', 'NPM_CONFIG_UPDATE_NOTIFIER=false',
      '/bin/sh', '-c', script, 'dsh-codex-maintenance', ...args];
  }
  pythonArgs(context, program, args) {
    return ['--distribution', context.launch.distribution, '--cd', '/', '--exec', '/usr/bin/env',
      ...wslProxyEnvironmentArgs(context.launch), `HOME=${context.launch.homeDirectory}`, '/usr/bin/python3', '-I', '-c', program, ...args];
  }
  async probe(context, signal, disk = diskSelections.get(context.launch) || context.launch.executable) {
    let current = null, probe = 'unavailable', provenance = { supported: false, reason: 'manual' };
    if (standalonePath(context.launch.executable)) {
      try {
        const selected = context.selectedExecutable || '';
        const raw = await this.execute(context, this.pythonArgs(context, STANDALONE_PROBE, [disk, selected]), { signal });
        const p = JSON.parse(raw);
        const safe = p?.method === 'standalone' && p.supported === true && p.reason === 'supported'
          && stableCodexVersion(p.version) && /^(?:x86_64|aarch64)-unknown-linux-musl$/.test(p.arch)
          && p.executable === disk && disk === `${p.prefix}/releases/${p.version}-${p.arch}/bin/codex`
          && typeof p.alias === 'string' && p.alias.startsWith('/') && !/[\x00-\x1f\x7f]/.test(p.alias) && Array.isArray(p.identity);
        if (safe || selected === disk) {
          // A pinned config may report its actual version, but is never mutated.
          const output = await this.execute(context, [...context.launch.argsPrefix.slice(0,-1), disk, '--version'], { signal });
          current = parseCodexVersion(output.trim()); probe = current ? 'ready' : 'unparseable';
          if (safe && current === p.version) provenance = p;
        }
        if (p?.supported === false && ['root','permissions'].includes(p.reason)) provenance.reason = p.reason;
      } catch { cancelled(signal); cancelled(this.abort.signal); context.fence(); }
      if (!current && probe === 'unavailable') {
        try {
          const out = await this.execute(context, this.scriptArgs(context, SELECTED_VERSION_SCRIPT, [disk, context.selectedExecutable || '']), { signal });
          current = parseCodexVersion(out.trim()); probe = current ? 'ready' : 'unparseable';
        } catch { cancelled(signal); cancelled(this.abort.signal); context.fence(); }
      }
      return { current, probe, provenance, executable: disk };
    }
    try {
      const output = await this.execute(context, [...context.launch.argsPrefix, '--version'], { signal });
      current = parseCodexVersion(output.trim()); probe = current ? 'ready' : 'unparseable';
      if (current) {
        const raw = await this.execute(context, this.scriptArgs(context, NPM_PROVENANCE_SCRIPT,
          [context.launch.executable, context.selectedExecutable || '', current, NPM_PROVENANCE_NODE]), { signal });
        const parsed = JSON.parse(raw);
        if (parsed?.supported === true && parsed.reason === 'supported' && Array.isArray(parsed.identity)
          && [parsed.prefix, parsed.npm, parsed.alias].every(value => typeof value === 'string' && value.startsWith('/') && !/[\0\r\n]/.test(value))) provenance = parsed;
        else if (parsed?.supported === false && ['root', 'manager', 'permissions', 'manual'].includes(parsed.reason)) provenance = { supported: false, reason: parsed.reason };
      }
    } catch (error) {
      cancelled(signal); cancelled(this.abort.signal); context.fence();
      // Version and provenance have different meanings. A failed manager probe
      // must not hide a successfully parsed actual CLI version.
      if (!current) probe = 'unavailable';
    }
    context.fence();
    return { current, probe, provenance };
  }
  dto(context, result) {
    return { runtime: { distribution: context.launch.distribution, executable: result.executable || context.launch.executable,
      fingerprint: context.fingerprint }, current: result.current, probe: result.probe,
      upgrade: { supported: result.provenance.supported, reason: result.provenance.reason,
        method: result.provenance.supported ? (result.provenance.method === 'standalone' ? 'standalone' : 'npm') : null,
        prefix: result.provenance.supported ? result.provenance.prefix : null }, registry: CODEX_OFFICIAL_REGISTRY };
  }
  async read(_input = {}, { signal } = {}) {
    // A version sampled between the alias switch and settlement is provisional.
    if (this.pending) throw maintenanceError('CODEX_MAINTENANCE_BUSY');
    const context = this.context(), result = await this.probe(context, signal);
    if (this.pending) throw maintenanceError('CODEX_MAINTENANCE_BUSY');
    return { ...this.dto(context, result), latest: null, comparison: 'unchecked', intent: null };
  }
  async check(_input = {}, { signal, browser = false } = {}) {
    if (this.pending) throw maintenanceError('CODEX_MAINTENANCE_BUSY');
    this.pending = true;
    if (browser) this.intents.clear();
    try {
      const context = this.context(), result = await this.probe(context, signal);
      let latest = null, pin = null, comparison = 'unknown';
      const network = { fetchImpl: this.fetchImpl, signal: AbortSignal.any([this.abort.signal, ...(signal ? [signal] : [])]) };
      try {
        latest = await fetchLatestCodex(network);
        if (result.provenance.method === 'standalone' && compareCodexVersions(result.current, latest) < 0) {
          pin = await fetchReleasePin(latest, result.provenance.arch, network);
        }
      } catch (error) {
        latest = null; cancelled(signal); cancelled(this.abort.signal);
        if (browser && error?.code === 'CODEX_MAINTENANCE_MANIFEST') throw error;
      }
      cancelled(this.abort.signal); context.fence();
      if (latest && result.current) {
        const cmp = compareCodexVersions(result.current, latest);
        comparison = cmp < 0 ? 'update' : cmp === 0 ? 'current' : 'newer';
      } else if (!latest) comparison = 'registry-unavailable';
      let intent = null;
      for (const [key, entry] of this.intents) if (entry.expires <= this.now()) this.intents.delete(key);
      if (browser && comparison === 'update' && result.provenance.supported) {
        const token = this.uuid();
        this.intents.clear(); // Only the most recent browser check can authorize.
        this.intents.set(token, { target: latest, pin, current: result.current, fingerprint: context.fingerprint,
          executable: context.launch.executable, provenance: JSON.stringify(result.provenance), expires: this.now() + CLI_INTENT_TTL_MS });
        intent = { token, target: latest, expiresAt: this.now() + CLI_INTENT_TTL_MS };
      }
      return { ...this.dto(context, result), latest, comparison, intent, ...(browser ? { backgroundSupported: true } : {}) };
    } finally { this.pending = false; }
  }
  async installStandalone(context, before, intent, signal) {
    const { executable, alias, prefix, arch } = before.provenance;
    if (!/^[a-f0-9]{64}$/.test(intent.pin) || compareCodexVersions(before.current, intent.target) !== -1) throw maintenanceError('CODEX_MAINTENANCE_STALE');
    // A tag or asset can change while the human is reading confirmation. Never
    // silently substitute a newer target or accept newly published bytes.
    const network = { fetchImpl: this.fetchImpl, signal: AbortSignal.any([this.abort.signal, ...(signal ? [signal] : [])]) };
    const latest = await fetchLatestCodex(network);
    if (latest !== intent.target) throw maintenanceError('CODEX_MAINTENANCE_STALE');
    if (await fetchReleasePin(latest, arch, network) !== intent.pin) throw maintenanceError('CODEX_MAINTENANCE_STALE');
    context.fence(); cancelled(signal); cancelled(this.abort.signal);
    const token = randomUUID().replaceAll('-', ''), selected = context.selectedExecutable || '';
    const next = `${prefix}/releases/${intent.target}-${arch}/bin/codex`;
    const settle = action => this.execute(context, this.pythonArgs(context, STANDALONE_SETTLE,
      [executable, selected, intent.target, token, intent.provenance, action]), { settling: true, timeout: 45_000 });
    const siblings = (context.relatedLaunches?.(alias) || []).filter(l => (diskSelections.get(l) || l.executable) === executable);
    let verifying = false;
    try {
      await this.execute(context, this.pythonArgs(context, STANDALONE_UPGRADE,
        [executable, selected, intent.target, intent.pin, token, intent.provenance]), { signal, timeout: 2_700_000 });
      verifying = true;
      const after = await this.probe(context, signal, next);
      if (after.current !== intent.target || after.provenance.method !== 'standalone' || after.provenance.prefix !== prefix
        || after.provenance.alias !== alias) throw maintenanceError('CODEX_MAINTENANCE_VERIFY', 502);
      context.fence(); cancelled(signal); cancelled(this.abort.signal);
      await settle('finish');
      for (const l of [context.launch, ...siblings]) diskSelections.set(l, next);
      return { ...this.dto(context, after), latest: intent.target, comparison: 'current', intent: null, upgraded: true, runningRuntimeUnchanged: true };
    } catch (error) {
      if (!this.cleanupUncertain) {
        try { await settle('rollback'); } catch { this.cleanupUncertain = true; }
      }
      if (this.cleanupUncertain) throw maintenanceError('CODEX_MAINTENANCE_CLEANUP', 503);
      cancelled(signal); cancelled(this.abort.signal); context.fence();
      throw verifying ? maintenanceError('CODEX_MAINTENANCE_VERIFY', 502) : installerFailure(error, true);
    }
  }
  // Not a Tool action. Only the admitted browser route passes browser:true.
  async upgrade(input, { signal, browser = false } = {}) {
    if (!browser) throw maintenanceError('CODEX_MAINTENANCE_FORBIDDEN', 403);
    if (!validUpgradeInput(input)) throw maintenanceError('CODEX_MAINTENANCE_INPUT', 400);
    const intent = this.intents.get(input.intent);
    this.intents.delete(input.intent); // single use, including failed/stale attempts
    if (!intent || intent.expires <= this.now()) throw maintenanceError('CODEX_MAINTENANCE_STALE');
    if (this.pending || this.job && !this.job.outcome) throw maintenanceError('CODEX_MAINTENANCE_BUSY');
    cancelled(signal); cancelled(this.abort.signal);
    this.forgetJob();
    if (!input.background) return this.#runConfirmedUpgrade(intent, signal);
    // Explicit consent transfers ownership from one HTTP response to the Host.
    // Keep only the latest bounded, random receipt; never replay a poll or an
    // interrupted browser request as a second install. Host disposal still aborts.
    const job = this.job = { id: randomUUID(), fingerprint: intent.fingerprint };
    void this.#runConfirmedUpgrade(intent, this.abort.signal).then(
      value => this.finishJob(job, { value }),
      error => this.finishJob(job, { failure: typeof error?.code === 'string' && /^CODEX_MAINTENANCE_[A-Z]{1,24}$/.test(error.code)
        ? error.code : 'CODEX_MAINTENANCE_INTERNAL' }),
    );
    return { pending: true, jobId: job.id };
  }
  async #runConfirmedUpgrade(intent, signal) {
    this.pending = true;
    let release;
    try {
      cancelled(signal);
      const context = this.context();
      if (context.fingerprint !== intent.fingerprint || context.launch.executable !== intent.executable) throw maintenanceError('CODEX_MAINTENANCE_STALE');
      release = this.runtime.acquireMaintenance();
      const before = await this.probe(context, signal);
      if (before.current !== intent.current || !before.provenance.supported
        || JSON.stringify(before.provenance) !== intent.provenance) throw maintenanceError('CODEX_MAINTENANCE_STALE');
      context.fence(); cancelled(signal);
      if (before.provenance.method === 'standalone') return await this.installStandalone(context, before, intent, signal);
      try {
        await this.execute(context, this.scriptArgs(context, NPM_UPGRADE_SCRIPT,
          [context.launch.executable, before.provenance.alias, intent.current, NPM_PROVENANCE_NODE, intent.provenance, intent.target]),
          { signal, timeout: 120_000 });
      } catch (error) {
        if (this.cleanupUncertain) throw maintenanceError('CODEX_MAINTENANCE_CLEANUP', 503);
        cancelled(signal); cancelled(this.abort.signal); context.fence(); throw installerFailure(error, false);
      }
      // Discovery and --version are repeated. Never claim success solely because
      // npm exited zero; the original selected executable must still be official.
      const after = await this.probe(context, signal);
      if (after.current !== intent.target || !after.provenance.supported || after.provenance.prefix !== before.provenance.prefix
        || after.provenance.alias !== before.provenance.alias) throw maintenanceError('CODEX_MAINTENANCE_VERIFY', 502);
      return { ...this.dto(context, after), latest: intent.target, comparison: 'current', intent: null, upgraded: true,
        runningRuntimeUnchanged: true };
    } finally {
      if (this.cleanupUncertain) release?.quarantine?.();
      else release?.();
      this.pending = false;
    }
  }
}

export function maintenanceFingerprint(value) { return hash(value); }
