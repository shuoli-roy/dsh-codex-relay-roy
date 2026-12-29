import { execFile } from "node:child_process";
import { constants } from "node:fs";
import { lstat, open, realpath } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { basename, join, parse, sep } from "node:path";
import { promisify } from "node:util";
import { decodeInlineImage, detectImageMediaType, MediaError } from "./codex-image.js";

const WINDOWS = process.platform === "win32";
const IMAGE_BYTES = 25 * 1024 * 1024;
const exec = promisify(execFile);
const identifier = value => typeof value === "string" && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(value);
const fail = code => { throw new MediaError(code); };

function failure(error) {
  if (error instanceof MediaError) return error;
  if (["ENOENT", "ENOTDIR"].includes(error?.code)) return new MediaError("MISSING");
  if (["ELOOP", "EMLINK"].includes(error?.code)) return new MediaError("OUTSIDE");
  if (["EINVAL", "ENAMETOOLONG", "EISDIR"].includes(error?.code)) return new MediaError("INVALID_PATH");
  return new MediaError("ACCESS"); // No provider errors, raw path names or payloads in the log.
}

function checkSegment(part) {
  if (part === "..") fail("OUTSIDE");
  if (part.length > 255 || /[<>:"|?*\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]|[. ]$/.test(part)
    || /^(?:con|prn|aux|nul|conin\$|conout\$|clock\$|(?:com|lpt)[0-9¹²³]) *(?:\.|$)/i.test(part)
    || (WINDOWS && /~[0-9]+(?:\.|$)/.test(part))) fail("INVALID_PATH");
}

// Do not feed an untrusted path to resolve(), realpath() or stat() before lexical
// admission. Even a failed probe of an arbitrary UNC share can send credentials.
function hostPath(value, distribution, cwd) {
  if (typeof value !== "string" || !value.trim() || value.length > 4096 || !value.isWellFormed()) fail("INVALID_PATH");
  if (distribution != null) {
    if (typeof distribution !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._ -]{0,127}$/.test(distribution)) fail("INVALID_PATH");
    checkSegment(distribution);
  }
  let path = value.replaceAll("\\", "/");
  if (path.startsWith("//")) {
    const match = /^\/\/(?:wsl\$|wsl\.localhost)\/([^/]+)(\/.*)?$/is.exec(path);
    if (!match || !distribution || match[1].toLowerCase() !== distribution.toLowerCase()) fail("OUTSIDE");
    path = match[2] || "/";
    if (path.startsWith("//")) fail("INVALID_PATH");
  } else if (value.startsWith("\\")) fail("INVALID_PATH");

  // Keep DrvFS paths on the native drive. In particular, Electron can read D:\
  // even where the same file via \\wsl.localhost\...\mnt\d yields EPERM.
  const drive = /^([a-z]):\//i.exec(path);
  const mount = distribution && /^\/mnt\/([a-z])(?:\/|$)/.exec(path);
  let root;
  if (WINDOWS && (drive || mount)) {
    const match = drive || mount;
    root = `${match[1].toUpperCase()}:\\`;
    path = path.slice(match[0].length);
  } else if (path.startsWith("/")) {
    if (WINDOWS && !distribution) fail("INVALID_PATH");
    root = WINDOWS ? `\\\\wsl.localhost\\${distribution}\\` : "/";
  } else {
    if (!cwd || drive || path.startsWith("~")) fail("INVALID_PATH");
    root = cwd;
  }
  const parts = path.split("/").filter(part => part && part !== ".");
  if (parts.length > 128) fail("INVALID_PATH");
  for (const part of parts) checkSegment(part);
  const target = join(root, ...parts);
  if (target.length > 4096) fail("INVALID_PATH");
  return target;
}

function below(path, root) {
  if (!root || root === parse(root).root || !path.startsWith(root + sep)) return null;
  return path.slice(root.length + 1).split(sep);
}

function checkSensitive(parts) {
  for (const part of parts) {
    if (/^\.(?:git|hg|svn|ssh|gnupg|aws|azure|kube|docker|config|codex(?:-relay-api)?|dsh|npmrc|pypirc|netrc|git-credentials|env(?:\..*)?|(?:bash|zsh)_history)$/i.test(part)
      || /^\.?(?:id_(?:rsa|dsa|ecdsa|ed25519)|auth\.json|credentials?(?:\..*)?|secrets?(?:\..*)?|(?:access[_-]?|refresh[_-]?)?tokens?(?:\..*)?|api[_-]?keys?(?:\..*)?|passwd|shadow|ntuser\.dat)$/i.test(part)
      || /\.(?:pem|key|pfx|p12|kdbx|jks|asar)$/i.test(part)) fail("OUTSIDE");
  }
}

function codexArtifact(parts, threadId) {
  const generated = parts[0] === "generated_images";
  if (!generated && parts[0] !== "visualizations") return false;
  if (generated && parts.length === 2) return true; // Older Codex versions used a flat directory.
  if (!identifier(threadId)) return false;
  if (generated && parts.length >= 3 && parts[1] === threadId) return true;
  const index = generated && parts.length >= 4 && parts[2] === threadId ? 2 : 4;
  if (parts.length < index + 2 || parts[index] !== threadId) return false;
  const date = parts.slice(1, index).join("-");
  return /^\d{4}-\d\d-\d\d$/.test(date) && Number.isFinite(Date.parse(date))
    && new Date(date).toISOString().slice(0, 10) === date;
}

function policy(value, context, image, fromLink) {
  const { distribution, threadId, turnId, historical, startedAt } = context;
  const cwd = hostPath(context.cwd, distribution);
  const path = hostPath(value, distribution, cwd);
  const root = parse(path).root;
  const parts = path.slice(root.length).split(sep);
  if (!parts[0] || cwd === parse(cwd).root) fail("OUTSIDE");
  if ((!WINDOWS || root.startsWith("\\\\")) && /^(?:proc|sys|dev)$/i.test(parts[0])) fail("OUTSIDE");
  const home = context.codexHome || (!distribution && (process.env.CODEX_HOME || join(homedir(), ".codex")));
  const codex = home && hostPath(home, distribution);
  const special = below(path, codex);
  if (special) {
    // A broad workspace (e.g. the user's home) must not grant access to the
    // credential store, logs, or visualizations from unrelated conversations.
    if (!image || !codexArtifact(special, threadId)) fail("OUTSIDE");
    checkSensitive(parts.filter((_, index) => index !== parts.length - special.length - 1));
    return { path };
  }
  checkSensitive(parts);
  const temporary = [];
  // An unmappable TEMP (common with Win32 short names) must not disable
  // otherwise valid workspace imports or turn into a broader grant.
  try { temporary.push(hostPath(tmpdir(), null)); } catch { /* no native temp grant */ }
  if (distribution || !WINDOWS) temporary.push(hostPath("/tmp", distribution));
  if (below(path, cwd) && !temporary.includes(cwd)) return { path };
  if (!image || historical || !Number.isSafeInteger(startedAt) || startedAt > Date.now()
    || startedAt < Date.now() - 24 * 60 * 60 * 1000) fail("OUTSIDE");
  for (const temp of temporary) {
    const relative = below(path, temp);
    if (!relative || !/^[^.].*\.(?:png|jpe?g|webp|gif)$/i.test(basename(path))) continue;
    const session = identifier(threadId) && identifier(turnId) && `dsh-${threadId}-${turnId}`;
    // Model-authored Markdown is not evidence that a bare /tmp file belongs
    // to this turn. Require a thread-and-turn prefix for such links.
    const ordinary = !fromLink && !/^(?:dsh|codex)[-_]/i.test(relative[0]);
    if (relative.length === 1 && (ordinary || (session && relative[0].startsWith(`${session}-`)))) {
      return { path, startedAt };
    }
    if (relative.length === 2 && session && relative[0] === session) return { path, startedAt };
  }
  fail("OUTSIDE");
}

// Win32 stat does not report a meaningful owner UID. Only run this bounded
// ownership check for the narrow live temporary-file exception, never in the
// normal workspace/generated/history path. No interpolated shell commands.
async function verifyTemp({ path, startedAt }, stat, distribution) {
  if (!startedAt) return;
  const recent = time => time >= startedAt && time <= Date.now() + 1000;
  if (!recent(Number(stat.mtimeMs))) fail("OUTSIDE");
  if (!WINDOWS) {
    if (stat.uid !== BigInt(process.getuid()) || !recent(Number(stat.birthtimeMs))) fail("OUTSIDE");
    return;
  }
  const system = join(process.env.SystemRoot, "System32");
  const options = { cwd: system, windowsHide: true, timeout: 5000, maxBuffer: 4096 };
  try {
    if (path.startsWith("\\\\")) {
      const linux = "/" + path.slice(parse(path).root.length).replaceAll("\\", "/");
      const { stdout } = await exec(join(system, "wsl.exe"), ["--distribution", distribution,
        "--cd", "/", "--exec", "/bin/sh", "-c", 'set -e; /usr/bin/id -u; /usr/bin/stat -c "%u %h %f %i %s %w" -- "$1"',
        "dsh-media-owner", linux], options);
      const match = /^(\d+)\r?\n(\d+) 1 ([0-9a-f]+) (\d+) (\d+) (.+)$/i.exec(stdout.trim());
      if (match && match[1] === match[2] && (parseInt(match[3], 16) & 0xf000) === 0x8000
        && BigInt(match[4]) === stat.ino && BigInt(match[5]) === stat.size && recent(Date.parse(match[6]))) return;
    } else if (recent(Number(stat.birthtimeMs))) {
      const script = "$s = [Security.Principal.SecurityIdentifier]; $owner = [IO.File]::GetAccessControl($env:DSH_CHECK_FILE).GetOwner($s); if ($owner.Equals([Security.Principal.WindowsIdentity]::GetCurrent().User)) { 'ok' }";
      const { stdout } = await exec(join(system, "WindowsPowerShell", "v1.0", "powershell.exe"),
        ["-NoProfile", "-NonInteractive", "-Command", script], { ...options, env: { ...process.env, DSH_CHECK_FILE: path } });
      if (stdout.trim() === "ok") return;
    }
  } catch { fail("ACCESS"); }
  fail("OUTSIDE");
}

function sameFile(before, after) {
  if (!after.isFile() || ["dev", "ino", "size", "mtimeNs", "ctimeNs", "nlink"].some(key => before[key] !== after[key])) fail("ACCESS");
}

async function inspectPath(path) {
  let cursor = parse(path).root;
  let stat;
  for (const part of path.slice(cursor.length).split(sep)) {
    cursor = join(cursor, part);
    stat = await lstat(cursor, { bigint: true });
    if (stat.isSymbolicLink()) fail("OUTSIDE"); // Includes NTFS junctions, also above the workspace.
    if (cursor !== path && !stat.isDirectory()) fail("MISSING");
  }
  if (!stat?.isFile()) fail("INVALID_PATH");
  if (stat.nlink !== 1n || await realpath(path) !== path) fail("OUTSIDE");
  return stat;
}

async function validated(value, context, image, limit, read, fromLink = false) {
  const grant = policy(value, context, image, fromLink);
  const { path } = grant;
  const stat = await inspectPath(path);
  if (stat.size > BigInt(limit)) fail("TOO_LARGE");
  await verifyTemp(grant, stat, context.distribution);
  const file = { path, name: basename(path), bytes: Number(stat.size) };
  if (!image) return { file };
  if (!file.bytes) fail("INVALID_DATA");
  // Never use readFile() on a growing file. Pin and revalidate the opened
  // object before reading, and reject changes/replacements during the read.
  const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    sameFile(stat, await handle.stat({ bigint: true }));
    const data = Buffer.alloc(read ? file.bytes : Math.min(12, file.bytes));
    for (let offset = 0; offset < data.length;) {
      const { bytesRead } = await handle.read(data, offset, data.length - offset, offset);
      if (!bytesRead) fail("ACCESS");
      offset += bytesRead;
    }
    sameFile(stat, await handle.stat({ bigint: true }));
    sameFile(stat, await inspectPath(path));
    const mediaType = detectImageMediaType(data);
    if (!mediaType) fail("UNSUPPORTED");
    return { file, temporary: !!grant.startedAt, input: { data, name: file.name, mediaType } };
  } finally { await handle.close(); }
}

/** Return an admitted local file, not a generic conversion or a network URL. */
export async function resolveMediaFile(path, context, options = {}) {
  try {
    const image = options.image === true;
    return (await validated(path, context, image, image ? IMAGE_BYTES : Number.MAX_SAFE_INTEGER, false)).file;
  } catch (error) { throw failure(error); }
}

async function persist(input, attachments) {
  const types = attachments.imageLimits?.mediaTypes;
  if (types && !types.includes(input.mediaType)) fail("UNSUPPORTED");
  try {
    const ref = await attachments.saveImage(input); // DSH performs authoritative full raster decoding and normalization.
    if (!ref?.attachmentId) fail("REJECTED");
    return ref;
  } catch { fail("REJECTED"); }
}

// Bound concurrently materialized rasters across parallel previews and history
// replay. Hand off the slot directly, including on refusal or decode errors.
let active = 0;
const waiting = [];
export async function saveMediaImage(item, context, attachments) {
  if (typeof attachments?.saveImage !== "function") fail("REJECTED");
  if (active < 3) active++;
  else await new Promise(resolve => waiting.push(resolve));
  try {
    const limit = Math.min(IMAGE_BYTES, attachments.imageLimits?.maxImageBytes ?? IMAGE_BYTES);
    if (!Number.isSafeInteger(limit) || limit < 1) fail("REJECTED");
    if (item?.type === "imageView" || (item?.type === "imageGeneration" && item.savedPath)) {
      const source = item.type === "imageView" ? item.path : item.savedPath;
      try {
        const { file, input, temporary } = await validated(source, context, true, limit, true, item.fromLink);
        const ref = await persist(input, attachments);
        // Do not persist a clickable path to a temporary file: its admission
        // expires with this turn and the name may later be reused.
        if (!temporary) {
          try { await context.onResolved?.(file); } catch { /* observer cannot invalidate a committed image */ }
        }
        return ref;
      } catch (error) {
        if (item.type !== "imageGeneration" || !item.result) throw error;
      }
    }
    if (item?.type !== "imageGeneration" && item?.type !== "mcpImage") fail("UNSUPPORTED");
    return await persist(decodeInlineImage(item, limit), attachments);
  } catch (error) { throw failure(error); }
  finally {
    if (waiting.length) waiting.shift()();
    else active--;
  }
}
