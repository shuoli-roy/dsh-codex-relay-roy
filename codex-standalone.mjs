// Upstream rust-v0.162.0: scripts/install/install.sh and tui/src/update_action.rs.
// `codex update` dispatches to the latest shell installer, not an explicitly
// pinned in-place transaction. Use only the canonical v1 Linux package asset.
export const STANDALONE_ORIGIN = 'https://releases.openai.com/codex/releases';
export const standalonePath = path => typeof path === 'string' && /\/packages\/standalone\/releases\/[^/]+\/bin\/codex$/.test(path);
const TARGET = /^(?:x86_64|aarch64)-unknown-linux-musl$/;
export function releasePin(json, version, target) {
  if (!/^(?:0|[1-9]\d{0,7})(?:\.(?:0|[1-9]\d{0,7})){2}$/.test(version) || !TARGET.test(target)
    || json?.tag_name !== `rust-v${version}` || !Array.isArray(json.assets)) return null;
  const name = `codex-package-${target}.tar.gz`, hits = json.assets.filter(a => a?.name === name);
  if (hits.length !== 1 || hits[0].browser_download_url !== `${STANDALONE_ORIGIN}/${version}/${name}`
    || !/^sha256:[a-f0-9]{64}$/.test(hits[0].digest)) return null;
  return hits[0].digest.slice(7);
}

// All entry points use fixed /usr/bin/python3 -I; scripts, not data, are
// constants. No user config, auth files, network access or writes in proof().
export const STANDALONE_COMMON = String.raw`
import os, sys, re, stat, json, platform, subprocess, shutil, hashlib, fcntl
from pathlib import Path

def need(ok, why='manual'):
    if not ok: raise ValueError(why)

def mount_id(p):
    fd=os.open(p,os.O_PATH|os.O_NOFOLLOW)
    try:
        info=Path('/proc/self/fdinfo/'+str(fd)).read_text(); return re.search(r'^mnt_id:\s*(\d+)$',info,re.M)[1]
    finally: os.close(fd)
def ident(p):
    s=p.lstat(); return [str(s.st_dev),str(s.st_ino),s.st_uid,s.st_mode,s.st_size,str(s.st_mtime_ns)]
def owned(p, kind):
    need(mount_id(p)==mount_id(os.environ['HOME'])); s=p.lstat(); need(s.st_uid==os.getuid() and (kind=='link' or not s.st_mode & 0o022),'permissions')
    need({'dir':stat.S_ISDIR,'file':stat.S_ISREG,'link':stat.S_ISLNK}[kind](s.st_mode)); return p

def safe_tree(p,home):
    need(p==home or home in p.parents); need(home==home.resolve() and p==p.resolve()); owned(home,'dir')
    for ancestor in reversed([p,*p.parents]):
        if home in ancestor.parents: owned(ancestor,'dir')

def stable(s): return bool(re.fullmatch(r'(?:0|[1-9][0-9]{0,7})(?:\.(?:0|[1-9][0-9]{0,7})){2}',s))
def ver(s): need(stable(s)); return tuple(map(int,s.split('.')))
def small(p,n):
    owned(p,'file'); need(p.stat().st_size<=n); return p.read_bytes()

def package(d,v,arch):
    owned(d,'dir'); fields={'layoutVersion':1,'version':v,'target':arch,'variant':'codex','entrypoint':'bin/codex','resourcesDir':'codex-resources','pathDir':'codex-path'}
    m=json.loads(small(d/'codex-package.json',8192)); need(all(m.get(k)==value for k,value in fields.items()))
    required=['bin/codex','bin/codex-code-mode-host','codex-path/rg','codex-resources/bwrap']
    if 'execServer' in m: need(m['execServer']=='bin/codex-exec-server'); required.append(m['execServer'])
    for rel in required:
        p=d/rel; owned(p.parent,'dir'); owned(p,'file'); need(os.access(p,os.X_OK)); need(p==p.resolve())
    with (d/'bin/codex').open('rb') as f: need(f.read(4)==b'\x7fELF')
    return [ident(d/k) for k in ['codex-package.json',*required]]

def layout(exe):
    p=Path(exe); home=Path(os.environ['HOME']); root=p.parents[3]; rel=root/'releases'; arch=platform.machine()+'-unknown-linux-musl'
    need(not os.getuid()==0 and not os.environ.get('SUDO_USER') and not os.environ.get('SUDO_UID'),'root')
    need(arch in ('x86_64-unknown-linux-musl','aarch64-unknown-linux-musl')); need(root.parts[-2:]==('packages','standalone'))
    need(str(p)==exe and p.is_absolute() and not re.search(r'[\x00-\x1f\x7f]',exe) and not re.match(r'^/mnt/[a-z](?:/|$)',exe,re.I))
    safe_tree(rel,home); owned(root/'install.lock','file'); need(os.access(root,os.W_OK) and os.access(rel,os.W_OK),'permissions')
    # Discovery already checked the original executable's mount. Reject bind /
    # Windows substitutions of store, releases, or selected version directory.
    return p,home,root,rel,arch

def select_alias(selected,home,root):
    # EXACTLY wsl-runtime.mjs WSL_DISCOVERY_SCRIPT: explicit, command -v, then
    # ~/.local/bin/codex. Never scan releases or search for a matching symlink.
    alias=Path(selected or shutil.which('codex') or home/'.local/bin/codex'); cur=root/'current'
    if alias!=cur/'bin/codex':
        safe_tree(alias.parent,home); owned(alias,'link'); need(os.readlink(alias)==str(cur/'bin/codex'))
    return alias

def proof(exe,selected):
    p,home,root,rel,arch=layout(exe); cur=root/'current'; owned(cur,'link'); d=p.parents[1]
    version=d.name.removesuffix('-'+arch); need(stable(version) and d==rel/(version+'-'+arch) and p==d/'bin/codex')
    safe_tree(d,home); alias=select_alias(selected,home,root); need(cur.resolve(strict=True)==d and alias.resolve(strict=True)==p)
    pkg=package(d,version,arch); owned(d/'codex','link'); need(os.readlink(d/'codex')=='bin/codex')
    marker=root/'auto-update-version'; mark=None
    if os.path.lexists(marker):
        need(small(marker,256).decode('ascii').rstrip('\n')==d.name); mark=ident(marker)
    need(not os.path.lexists(root/'install.lock.d'))
    ids=[ident(root)[:4],ident(rel)[:4],ident(root/'install.lock')[:4],ident(cur),ident(alias),mark,pkg]
    return dict(supported=True,reason='supported',method='standalone',prefix=str(root),alias=str(alias),executable=exe,version=version,arch=arch,identity=ids)
`;
export const STANDALONE_PROBE = STANDALONE_COMMON + String.raw`
try: result=proof(*sys.argv[1:])
except Exception as e: result={'supported':False,'reason':str(e) if str(e) in ('permissions','root') else 'manual'}
print(json.dumps(result,separators=(',',':')))
`;

export const STANDALONE_INSTALL = STANDALONE_COMMON + String.raw`
import ctypes, tarfile, urllib.request, ssl, errno

# Only our fixed Python helper maps stages to process exit codes. Never expose
# native exception text, URLs/proxy details, subprocess stderr, argv or paths.
# 71 download, 72 integrity, 73 package layout, 74 concurrent/collision,
# 75 storage, 76 timeout, 77 verification, 78 changed selection, 79 install.
_stage=79
def failure_status(exc):
    if isinstance(exc,(TimeoutError,subprocess.TimeoutExpired)) or isinstance(getattr(exc,'reason',None),TimeoutError): return 76
    if isinstance(exc,OSError) and exc.errno in (errno.ENOSPC,errno.EDQUOT,errno.EROFS,errno.EACCES,errno.EPERM): return 75
    if isinstance(exc,BlockingIOError) and _stage==74: return 74
    return _stage

def download(out,v,arch,digest):
    global _stage
    _stage=71
    need(re.fullmatch('[0-9a-f]{64}',digest)); url='https://releases.openai.com/codex/releases/'+v+'/codex-package-'+arch+'.tar.gz'
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self,*a): return None
    tls=ssl.create_default_context(cafile='/etc/ssl/certs/ca-certificates.crt'); op=urllib.request.build_opener(NoRedirect(),urllib.request.HTTPSHandler(context=tls))
    # One bounded installation. Some proxies limit each connection to
    # <200KiB/s. Require contiguous, exact ranges (or one full 200 response)
    # and hash in order, before any bytes can be unpacked or executed.
    import concurrent.futures, collections
    step=4*1024**2; limit=512*1024**2; h=hashlib.sha256(); total=0
    def request(start,end):
        req=urllib.request.Request(url,headers={'User-Agent':'dsh-codex-relay/1','Range':f'bytes={start}-{end}','Accept-Encoding':'identity'})
        return op.open(req,timeout=180)
    def readpart(r,start,end,size):
        need(r.url==url and r.status==206 and r.headers.get('Content-Range')==f'bytes {start}-{end}/{size}')
        count=end-start+1; need(int(r.headers.get('Content-Length',count))==count)
        data=r.read(count+1)
        if len(data)<count: raise EOFError()
        need(len(data)==count); return data
    def part(start):
        end=min(start+step,size)-1
        # Only an uncommitted, idempotent range may be fetched a second
        # time after a transient transport failure. Never retry a status,
        # validation, checksum, write, subprocess, install or switch failure.
        import http.client
        transient=(TimeoutError,ConnectionResetError,EOFError,http.client.IncompleteRead)
        for attempt in range(2):
            try:
                with request(start,end) as r: return readpart(r,start,end,size)
            except (*transient,urllib.error.URLError) as exc:
                if attempt or not isinstance(getattr(exc,'reason',exc),transient): raise
    with out.open('xb') as f:
        with request(0,step-1) as r:
            need(r.url==url); length=r.headers.get('Content-Length'); need(length is None or 0<int(length)<=limit)
            if r.status==200:
                while True:
                    chunk=r.read(1024**2)
                    if not chunk: break
                    total+=len(chunk); need(total<=limit); h.update(chunk); f.write(chunk)
                size=int(length) if length is not None else total
            else:
                size=int(r.headers.get('Content-Range','').rsplit('/',1)[-1]); need(0<size<=limit)
                chunk=readpart(r,0,min(step,size)-1,size); total=len(chunk); h.update(chunk); f.write(chunk)
        if total<size and r.status==206:
            # At most six range buffers, all from the verified origin.
            pending=collections.deque()
            with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
                for start in range(total,size,step):
                    pending.append(pool.submit(part,start))
                    if len(pending)==6:
                        chunk=pending.popleft().result(); total+=len(chunk); h.update(chunk); f.write(chunk)
                while pending:
                    chunk=pending.popleft().result(); total+=len(chunk); h.update(chunk); f.write(chunk)
        _stage=72
        need(total and total==size and h.hexdigest()==digest)

def unpack(archive,d):
    d.mkdir(mode=0o700); total=0; seen=set()
    with tarfile.open(archive,'r|gz') as tar:
        for e in tar:
            parts=e.name.split('/'); need(len(seen)<4096 and len(e.name)<=512 and all(re.fullmatch(r'[\w. +@-]+',x,re.ASCII) and x not in ('.','..') for x in parts))
            need(parts[0] in ('bin','codex-resources','codex-path','codex-package.json')); need(e.name not in seen and not e.issparse()); seen.add(e.name)
            p=d.joinpath(*parts); total+=e.size; need(0<=e.size<=1024**3 and total<=2*1024**3)
            if e.isdir(): p.mkdir(mode=0o755); continue
            need(e.isfile()); f=tar.extractfile(e); need(f is not None)
            with p.open('xb') as out: shutil.copyfileobj(f,out,1024**2)
            p.chmod(0o755 if e.mode & 0o111 else 0o644)
    (d/'codex').symlink_to('bin/codex')

def verify(exe,v,stage):
    # --version only, using a private HOME (never reads active account files).
    env={'PATH':'/usr/bin:/bin','HOME':str(stage),'CODEX_HOME':str(stage/'probe-home')}
    if 'DSH_CODEX_MAINTENANCE_INSTANCE' in os.environ: env['DSH_CODEX_MAINTENANCE_INSTANCE']=os.environ['DSH_CODEX_MAINTENANCE_INSTANCE']
    r=subprocess.run([exe,'--version'],stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,env=env,timeout=12,check=True)
    need(r.stdout.strip() in (('codex-cli '+v).encode(),('codex '+v).encode()))

def noreplace(src,dst):
    # RENAME_NOREPLACE: not even an existing empty directory may be replaced.
    need(ctypes.CDLL(None).renameat2(-100,os.fsencode(src),-100,os.fsencode(dst),1)==0)

def install(exe,selected,v,digest,token,expected):
    global _stage
    _stage=78
    p,home,root,rel,arch=layout(exe); before=json.loads(expected); tx=transaction(root,token); dest=rel/(v+'-'+arch)
    need(ver(before['version'])<ver(v)); need(proof(exe,selected)==before)
    _stage=74
    with locked(root):
        _stage=78
        need(proof(exe,selected)==before)
        _stage=74
        need(not os.path.lexists(dest)); tx.mkdir(mode=0o700)
        archive=tx/'package.tar.gz'; d=tx/'release'; current=root/'current'; marker=root/'auto-update-version'
        download(archive,v,arch,digest)
        _stage=73
        unpack(archive,d); archive.unlink(); package(d,v,arch)
        _stage=77
        verify(d/'bin/codex',v,tx)
        _stage=78
        need(proof(exe,selected)==before); verify(p,before['version'],tx)
        _stage=79
        # Keep exact symlink inodes so timeout recovery cannot overwrite a
        # concurrent installer, even one that happened to pick the same version.
        os.link(current,tx/'old',follow_symlinks=False); (tx/'next').symlink_to(dest); os.link(tx/'next',tx/'ours',follow_symlinks=False)
        (tx/'release-id').write_text(json.dumps(ident(d)[:2])); noreplace(d,dest)
        if os.path.lexists(marker):
            # Preserve an existing follow-updates opt-in, never enable one.
            os.link(marker,tx/'marker'); (tx/'new-marker').write_bytes(dest.name.encode('ascii'))
            os.link(tx/'new-marker',tx/'our-marker'); os.replace(tx/'new-marker',marker)
        os.replace(tx/'next',current)
        _stage=77
        verify(before['alias'],v,tx); need(proof(str(dest/'bin/codex'),selected)['version']==v)
`;
export const STANDALONE_TRANSACTION = String.raw`
from contextlib import contextmanager
@contextmanager
def locked(root):
    with os.fdopen(os.open(root/'install.lock',os.O_RDWR|os.O_NOFOLLOW),'r+') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB); yield

def transaction(root,token):
    need(re.fullmatch('[a-f0-9]{32}',token)); return root/('.dsh-codex-'+token)
`;
export const STANDALONE_UPGRADE = STANDALONE_INSTALL + STANDALONE_TRANSACTION + String.raw`
try: install(*sys.argv[1:])
except Exception as exc: sys.exit(failure_status(exc))
`;
export const STANDALONE_SETTLE = STANDALONE_COMMON + STANDALONE_TRANSACTION + String.raw`
def settle(exe,selected,v,token,expected,action):
    p,home,root,rel,arch=layout(exe); tx=transaction(root,token); before=json.loads(expected); dest=rel/(v+'-'+arch)
    need(ver(before['version'])<ver(v)); need(action in ('rollback','finish'))
    if not os.path.lexists(tx): need(action=='rollback'); return
    owned(tx,'dir'); need(tx.stat().st_mode & 0o077==0)
    with locked(root):
        cur=root/'current'; marker=root/'auto-update-version'; old=tx/'old'; ours=tx/'ours'; releaseid=tx/'release-id'
        if action=='rollback':
            if os.path.lexists(ours) and ident(ours)==ident(cur):
                # Resolve a saved relative target against its ORIGINAL parent.
                need(ident(old)==before['identity'][3] and (root/os.readlink(old)).resolve()==p.parents[1]); package(p.parents[1],before['version'],arch)
                os.replace(old,cur)
            if (tx/'marker').exists():
                need(ident(cur)==before['identity'][3]); orig=ident(tx/'marker')
                if ident(marker)!=orig:
                    need(ident(marker)==ident(tx/'our-marker')); os.replace(tx/'marker',marker)
            if releaseid.exists() and os.path.lexists(dest) and ident(dest)[:2]==json.loads(small(releaseid,128)):
                need(ident(cur)==before['identity'][3] and cur.resolve()==p.parents[1]); os.rename(dest,tx/'failed-release')
        else:
            need(ident(ours)==ident(cur) and cur.resolve()==dest)
            if (tx/'marker').exists(): need(ident(marker)==ident(tx/'our-marker'))
            else: need(not os.path.lexists(marker))
        shutil.rmtree(tx)
settle(*sys.argv[1:])
`;
