import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync, watch } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, normalize, parse, sep } from 'node:path';

const win = process.platform === 'win32';
const MAX_FILE = 256 * 1024;
const check = ok => { if (!ok) throw new Error('REVIEW_UNAVAILABLE'); };
const safePart = name => name && name.length <= 255 && !/[<>:"|?*\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]|[. ~]$|~\d+(?:\.|$)/i.test(name)
  && !/^(?:con|prn|aux|nul|conin\$|conout\$|clock\$|(?:com|lpt)[0-9¹²³]) *(?:\.|$)/i.test(name)
  && !/^\.(?:git|hg|svn|ssh|gnupg|aws|azure|kube|docker|config|codex(?:-relay-api)?|dsh|npmrc|pypirc|netrc|git-credentials|env(?:\..*)?|(?:bash|zsh)_history)$/i.test(name)
  && !/^\.?(?:id_(?:rsa|dsa|ecdsa|ed25519)|auth\.json|credentials?(?:\..*)?|secrets?(?:\..*)?|(?:access[_-]?|refresh[_-]?)?tokens?(?:\..*)?|api[_-]?keys?(?:\..*)?|passwd|shadow|ntuser\.dat)$/i.test(name)
  && !/\.(?:pem|key|pfx|p12|kdbx|jks|asar|tmp|temp|swp|swo|bak|lock)$|^~|^\.?#|^\.?(?:dsh|relay)[-_.](?:stage|tmp|undo|backup)/i.test(name);

function local(value) {
  check(typeof value === 'string' && value.length > 0 && value.length <= 2048 && value.isWellFormed() && !value.startsWith('\\'));
  check(win || !value.includes('\\'));
  const slash = value.replaceAll('\\', '/');
  check(!slash.startsWith('//'));
  if (win) return slash.replace(/^\/mnt\/([a-z])\//, '$1:/').replace(/^[a-z]:\//, v => v.toUpperCase());
  return slash;
}

// Lexical admission precedes *all* path probes. Never follow a WSL UNC, network,
// device, ADS, relative drive, short-name or .. alias (even to test existence).
export function fileName(cwd, value) {
  const root = local(cwd).replace(/\/$/, '');
  const prefix = win ? /^[A-Z]:\// : /^\//;
  check(prefix.test(root) && root.replace(prefix, '').split('/').every(safePart));
  check(normalize(root) !== normalize(tmpdir()) && !/^\/(?:proc|dev|sys|run)(?:\/|$)/.test(root));
  const raw = local(value);
  const name = raw.startsWith(root + '/') ? raw.slice(root.length + 1) : raw.replace(/^\.\//, '');
  check(name.length <= 768 && name.split('/').length <= 48 && name.split('/').every(safePart));
  return name;
}

const stamp = st => [st.dev, st.ino, st.mode, st.size, st.mtimeNs, st.ctimeNs, st.nlink].join(':');
function inspect(cwd, name) {
  const path = join(local(cwd), fileName(cwd, name));
  let cursor = parse(path).root;
  const parts = path.slice(cursor.length).split(sep), dirs = [];
  for (const part of parts) {
    cursor = join(cursor, part);
    const st = lstatSync(cursor, { bigint: true, throwIfNoEntry: false });
    if (cursor === path) {
      if (!st) return { path, parents: dirs.join('/'), version: null, text: null };
      check(st.isFile() && st.nlink === 1n && st.ino && realpathSync.native(path) === path);
      return { path, parents: dirs.join('/'), version: stamp(st), size: Number(st.size), mode: Number(st.mode) };
    }
    check(st?.isDirectory() && !st.isSymbolicLink() && st.ino);
    dirs.push(`${st.dev}:${st.ino}`);
  }
  check(false);
}

export function openPath(cwd, name) {
  const snap = inspect(cwd, name);
  check(snap.version);
  return snap.path;
}

// Synchronous by design: a delayed item/started read can already be post-edit.
// Only the bounded set of named live changes is touched, never a directory scan.
export function capture(cwd, name) {
  const snap = inspect(cwd, name);
  if (snap.version === null) return snap;
  check(snap.size <= MAX_FILE);
  const fd = openSync(snap.path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const same = () => check(stamp(fstatSync(fd, { bigint: true })) === snap.version);
    same();
    const bytes = Buffer.alloc(snap.size + 1);
    check(readSync(fd, bytes, 0, bytes.length, 0) === snap.size);
    same();
    const now = inspect(cwd, name);
    check(snap.parents === now.parents && snap.version === now.version);
    const text = bytes.toString('utf8', 0, snap.size);
    check(!text.includes('\0') && Buffer.from(text).equals(bytes.subarray(0, snap.size)));
    return { ...snap, text };
  } finally { closeSync(fd); }
}

export function writable(ctx, scope) {
  try {
    if (scope.writable !== true || !scope.agent?.session) return false;
    const policy = ctx.get('sandboxPolicy')?.resolve({ session: scope.agent.session });
    return !!ctx.get('fs') && [policy, scope.sandbox].every(p => p && ['workspace-write', 'danger-full-access'].includes(p.mode)
      && (!p.sessionId || p.sessionId === scope.sessionId) && normalize(p.workspaceRoot) === normalize(scope.cwd));
  } catch { return false; }
}

export function stillSame(cwd, name, expected) {
  const now = capture(cwd, name);
  check(now.parents === expected.parents && now.path === expected.path && now.version === expected.version && now.text === expected.text);
}

// Public DSH mutation guards are mandatory. Never synthesize an FsVersion, supply
// an unguarded write, or retry a failure. An OS watcher also cancels a pending
// write on external changes; DSH's lock itself only serializes provider clients.
export async function guarded(ctx, scope, file, guard, commit, previous) {
  const { before, after } = file.proof;
  const fs = ctx.get('fs');
  const canceled = new AbortController();
  const signal = AbortSignal.any([canceled.signal, AbortSignal.timeout(15000), ...[scope.signal, file.signal].filter(Boolean)]);
  const validate = () => { guard(); signal.throwIfAborted(); check(writable(ctx, scope)); };
  validate();
  stillSame(scope.cwd, file.path, after);
  const watcher = commit && after.version ? watch(after.path, { persistent: false }, () => canceled.abort()) : null;
  watcher?.on('error', () => canceled.abort());
  try {
    const root = await fs.resolve(scope.cwd, { signal });
    const target = await fs.resolve(after.path, { signal });
    check(fs.contains(root, target) && fs.processPath(target) === after.path && fs.processPath(root) === normalize(scope.cwd));
    const stat = await fs.stat(target, signal);
    if (after.version) {
      check(stat?.type === 'file' && stat.size === after.size && typeof stat.version === 'string' && stat.version);
      const bytes = await fs.readBytes(target, signal, MAX_FILE);
      check(Buffer.from(after.text).equals(bytes) && (await fs.stat(target, signal))?.version === stat.version);
    } else check(stat === undefined);
    validate();
    stillSame(scope.cwd, file.path, after);
    const version = stat?.version ?? null;
    // Cordis may return a fresh tracing proxy from every ctx.get(). Compare
    // provider identities (target key + version), not JavaScript object identity.
    check(typeof target.targetKey === 'string' && target.targetKey);
    if (!commit) return { version, key: target.targetKey };
    check(previous.version === version && target.targetKey === previous.key);
    const policy = { mode: 'workspace-write', workspaceRoot: scope.cwd, sessionId: scope.sessionId };
    if (before.text === null) {
      check(version);
      await fs.deleteFile(target, { version }, signal, policy);
    } else {
      const intent = version ? { kind: 'replaceIfVersion', version } : { kind: 'createIfAbsent' };
      await fs.writeText(target, before.text, intent, signal, policy);
    }
    // A conflict after publication is never "fixed" by a second overwrite.
    const restored = capture(scope.cwd, file.path);
    check(restored.parents === before.parents && restored.text === before.text);
  } finally { watcher?.close(); }
}
