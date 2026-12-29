// Dedicated native state domain. The proof never opens auth.json and emits
// only an opaque directory identity. Trust the local Linux user and their
// installed official package (layout check, not a binary signature check).
export const API_PROFILE_GUARD = String.raw`
import json, os, pwd, stat, sys
from pathlib import Path
home, root, exe = map(Path, sys.argv[1:4])
mode = sys.argv[4]
def require(ok):
    if not ok: sys.exit(1)
def mount(p):
    fd = os.open(p, os.O_PATH | os.O_NOFOLLOW)
    try:
        return next(s for s in Path('/proc/self/fdinfo/'+str(fd)).read_text().splitlines() if s.startswith('mnt_id:'))
    finally: os.close(fd)
require(home == Path(pwd.getpwuid(os.getuid()).pw_dir) == home.resolve(strict=True))
require(home.stat().st_uid == os.getuid() and not home.stat().st_mode & 0o022)
require(root == home/'.codex-relay-api' == root.resolve(strict=True) and mount(root) == mount(home))
require(not os.path.ismount(root))
for other in [home/'.codex', os.getenv('CODEX_HOME')]:
    if other and os.path.exists(other): require(not os.path.samefile(root, other))
s = root.lstat()
require(stat.S_ISDIR(s.st_mode) and s.st_uid == os.getuid() and stat.S_IMODE(s.st_mode) == 0o700)
require(exe == exe.resolve(strict=True) and exe.is_file() and os.access(exe,os.X_OK))
require(exe.stat().st_uid in [0,os.getuid()] and not exe.stat().st_mode & 0o022)
pkg = exe.parents[1]
if exe.parts[-4:] == ('@openai','codex','bin','codex.js'):
    meta = json.loads((pkg/'package.json').read_text())
    require(meta.get('name') == '@openai/codex' and meta.get('bin',{}).get('codex') in ['bin/codex.js','./bin/codex.js'])
else:
    require(exe.parts[-2:] == ('bin','codex'))
    meta = json.loads((pkg/'codex-package.json').read_text())
    require(meta.get('variant') == 'codex' and meta.get('entrypoint') == 'bin/codex' and meta.get('layoutVersion') == 1)
    with exe.open('rb') as f: require(f.read(4) == b'\x7fELF')
auth = root/'auth.json'
if os.path.lexists(auth):
    a = auth.lstat()
    require(mode != 'login' and stat.S_ISREG(a.st_mode) and a.st_uid == os.getuid() and not a.st_mode & 0o077 and a.st_nlink == 1 and mount(auth) == mount(root))
else: require(mode not in ('disconnect','catalog','reveal'))
identity = str(s.st_dev)+':'+str(s.st_ino)+':'+str(exe.stat().st_ino)
def file_stamp(meta):
    return ':'.join(str(item) for item in (meta.st_dev, meta.st_ino, meta.st_ctime_ns, meta.st_size))
`;
export const API_PROFILE_PROBE = API_PROFILE_GUARD + String.raw`
print(identity+(':'+file_stamp(a) if mode == 'catalog' else ''))
`;

// Shared with the catalog helper. Only this explicit, read-only operation
// returns a validated value to its caller through the private child pipe.
export const API_KEY_READER = String.raw`
def unique(pairs):
    result = dict(pairs)
    if len(result) != len(pairs): raise ValueError()
    return result

def key_from(raw):
    doc = json.loads(raw.decode('utf-8'), object_pairs_hook=unique)
    if not isinstance(doc, dict) or doc.get('auth_mode') not in (None, 'apikey', 'apiKey') or doc.get('tokens') is not None:
        fail('PROFILE')
    key = doc.get('OPENAI_API_KEY')
    if not isinstance(key, str) or not re.fullmatch(r'sk-[A-Za-z0-9_-]{20,500}', key): fail('PROFILE')
    return key

def open_key():
    # Bind the opened file to the proven private directory and the exact inode
    # from the metadata probe. Never follow a link or block on a substituted FIFO.
    directory = os.open(root, os.O_DIRECTORY | os.O_NOFOLLOW | os.O_RDONLY)
    try:
        if not os.path.samestat(os.fstat(directory), s): fail('PROFILE')
        fd = os.open('auth.json', os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=directory)
        with os.fdopen(fd, 'rb') as stream:
            meta = os.fstat(fd)
            if file_stamp(meta) != file_stamp(a) or not 0 < meta.st_size <= 65536: fail('PROFILE')
            data = stream.read(65537)
            if len(data) != meta.st_size or file_stamp(os.fstat(fd)) != file_stamp(a): fail('PROFILE')
            return key_from(data)
    finally:
        os.close(directory)

`;
export const API_KEY_REVEAL = String.raw`
import os, re, signal, resource
signal.alarm(3)
resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
os.dup2(os.open(os.devnull, os.O_WRONLY), 2)
` + API_PROFILE_GUARD + API_KEY_READER + String.raw`
def fail(_): sys.exit(1)
require(mode == 'reveal' and len(sys.argv) == 6 and sys.argv[5] == identity+':'+file_stamp(a))
key = open_key()
require(file_stamp(auth.lstat()) == file_stamp(a) and os.path.samestat(root.lstat(), s))
sys.stdout.write(key)
`;

export const API_PROFILE_ARGS = Object.freeze([
  '-c', 'model_provider="openai"', '-c', 'openai_base_url="https://api.openai.com/v1"',
  '-c', 'cli_auth_credentials_store="file"',
]);

// A null account alone is not evidence of an empty domain. Explicitly reject
// absent/unknown responses, external auth, restricted methods and overrides.
export function allowsApiKey(account, requirements, config) {
  return account?.account === null && account.requiresOpenaiAuth === true && apiKeyPolicy(requirements, config);
}

export function apiKeyPolicy(requirements, config) {
  const policy = requirements?.requirements;
  if (!(policy === null || policy && typeof policy === 'object' && !Array.isArray(policy))) return false;
  const methods = policy?.allowedLoginMethods;
  return (methods == null || Array.isArray(methods) && methods.includes('apiKey'))
    && config?.model_provider === 'openai' && config.openai_base_url === 'https://api.openai.com/v1'
    && config.cli_auth_credentials_store === 'file'
    && (config.forced_login_method == null || config.forced_login_method === 'api')
    && !config.model_providers?.openai && !config.profile;
}
