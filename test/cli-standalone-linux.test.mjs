import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { WSL_DISCOVERY_SCRIPT } from '../wsl-runtime.mjs';
import { STANDALONE_INSTALL, STANDALONE_TRANSACTION, STANDALONE_SETTLE } from '../codex-standalone.mjs';

// Offline, no compiler: a minimal x86_64 Linux ELF writes its exact fixture
// version. Actual package extraction/probe/flock/ELF execution/rename/rollback
// are exercised; ONLY the HTTPS transport is substituted, with in-memory gzip.
const run = (code) => process.platform === 'win32'
  ? spawnSync('wsl.exe',['--distribution','Ubuntu','--cd','/','--exec','/usr/bin/python3','-I','-'], {input:code,encoding:'utf8',timeout:30_000})
  : spawnSync('/usr/bin/python3',['-I','-'],{input:code,encoding:'utf8',timeout:30_000});
const settle = STANDALONE_SETTLE.slice(STANDALONE_SETTLE.indexOf('def settle('),STANDALONE_SETTLE.lastIndexOf('settle(*sys.argv[1:])'));
test('isolated Linux transaction verifies pinned full package, actual alias, rollback ownership and marker policy', t=>{
  if(!['linux','win32'].includes(process.platform)) return t.skip('Requires Linux or WSL');
  const env=run(`import os,platform; print(os.getuid(),platform.machine())`);
  if(env.status!==0 || !/^[1-9]\d* x86_64\s*$/.test(env.stdout)) return t.skip('Requires non-root x86_64 Linux/Ubuntu WSL with python3');
  const fixture=String.raw`
import tempfile, io, struct, uuid
old='0.162.0'; new='0.171.0'; arch='x86_64-unknown-linux-musl'; inputs=[]

def elf(v):
    line=('codex-cli '+v+'\n').encode(); machine=bytes.fromhex('b801000000bf01000000488d3500000000ba')+struct.pack('<I',len(line))+bytes.fromhex('0f05b83c00000031ff0f05')
    machine=machine[:13]+struct.pack('<I',len(machine)-17)+machine[17:]+line
    base=0x400000; n=120+len(machine); hdr=struct.pack('<16sHHIQQQIHHHHHH',b'\x7fELF\x02\x01\x01'.ljust(16,b'\0'),2,62,1,base+120,64,0,0,64,56,1,0,0,0)
    return hdr+struct.pack('<IIQQQQQQ',1,5,0,base,base,n,n,4096)+machine

def mockpackage(path,v):
    path.mkdir(); meta=dict(layoutVersion=1,version=v,target=arch,variant='codex',entrypoint='bin/codex',resourcesDir='codex-resources',pathDir='codex-path',execServer='bin/codex-exec-server')
    (path/'codex-package.json').write_text(json.dumps(meta)); files=['bin/codex','bin/codex-code-mode-host','codex-path/rg','codex-resources/bwrap','bin/codex-exec-server']
    for f in files:
        p=path/f; p.parent.mkdir(exist_ok=True); p.write_bytes(elf(v)); p.chmod(0o755)

class Stream(io.BytesIO):
    status=200
    @property
    def headers(self): return {'Content-Length':str(len(self.getvalue()))}
class FakeHTTPS:
    def open(self,req,timeout):
        need(timeout==180); need(req.get_header('User-agent')=='dsh-codex-relay/1'); need(req.full_url=='https://releases.openai.com/codex/releases/'+new+'/codex-package-'+arch+'.tar.gz')
        r=Stream(payload); r.url=req.full_url; inputs.append(r.url); return r
urllib.request.build_opener=lambda *handlers:FakeHTTPS()

def must_fail(fn):
    try: fn()
    except (ValueError,OSError,subprocess.SubprocessError): return
    raise AssertionError('must fail closed')

for case in ('finish','no-marker','rollback','relative','before-switch','collision','checksum','traversal','symlink','stale','third-party','bad-manifest','pin','wrong-alias','group-writable','prerelease','external-deletion'):
    with tempfile.TemporaryDirectory(prefix='relay-codex-fixture-') as tmp:
        h=Path(tmp); os.environ['HOME']=str(h); os.environ['PATH']='/usr/bin:/bin'; os.umask(0o022)
        root=h/'.codex/packages/standalone'; rel=root/'releases'; rel.mkdir(parents=True); (root/'install.lock').touch(); d=rel/(old+'-'+arch); dest=rel/(new+'-'+arch)
        mockpackage(d,old); (d/'codex').symlink_to('bin/codex'); cur=root/'current'; cur.symlink_to(Path('releases')/d.name if case=='relative' else d)
        a=h/'.local/bin/codex'; a.parent.mkdir(parents=True); a.symlink_to(cur/'bin/codex'); marker=root/'auto-update-version'; token=uuid.uuid4().hex
        if case!='no-marker': marker.write_text(d.name)
        exe=str(d/'bin/codex'); alias=str(a); vroot=h/'artifact'; mockpackage(vroot,new)
        if case=='pin': must_fail(lambda:proof(exe,exe)); continue
        if case=='wrong-alias': a.unlink(); a.symlink_to(d/'bin/codex'); must_fail(lambda:proof(exe,alias)); continue
        if case=='group-writable': root.chmod(0o775); must_fail(lambda:proof(exe,alias)); continue
        if case=='bad-manifest': (vroot/'bin/codex-exec-server').unlink()
        archbuf=io.BytesIO()
        with tarfile.open(fileobj=archbuf,mode='w:gz') as archive:
            for f in sorted(vroot.rglob('*')): archive.add(f,arcname=str(f.relative_to(vroot)),recursive=False)
            if case=='traversal': archive.addfile(tarfile.TarInfo('../escape'))
            if case=='symlink':
                item=tarfile.TarInfo('bin/external'); item.type=tarfile.SYMTYPE; item.linkname='/outside'; archive.addfile(item)
        payload=archbuf.getvalue(); sha=hashlib.sha256(payload).hexdigest(); snap=json.dumps(proof(exe,'')); old_id=ident(cur); old_bytes=(d/'bin/codex').read_bytes()
        if case=='collision': dest.mkdir(); (dest/'sentinel').write_text('untouched')
        if case=='stale': (d/'bin/codex').touch()
        if case=='before-switch':
            original=os.replace
            def fault(src,dst):
                if dst==cur: raise InterruptedError()
                return original(src,dst)
            os.replace=fault
        verarg='0.1.0' if case=='prerelease' else new; oldmode=marker.stat().st_mode if marker.exists() else None
        op=lambda:install(exe,'',verarg,'1'*64 if case=='checksum' else sha,token,snap)
        if case in ('before-switch','collision','checksum','traversal','symlink','stale','bad-manifest','prerelease'):
            must_fail(op)
            if case=='before-switch': os.replace=original
            if case!='prerelease': settle(exe,'',new,token,snap,'rollback')
            assert ident(cur)==old_id and a.resolve()==Path(exe) and marker.read_text()==d.name
            if case=='collision': assert (dest/'sentinel').read_text()=='untouched'
            else: assert not dest.exists()
        else:
            op(); assert a.resolve()==dest/'bin/codex'; verify(a,new,h); assert (d/'bin/codex').read_bytes()==old_bytes; assert proof(str(dest/'bin/codex'),'')['version']==new
            if oldmode: assert marker.read_text()==dest.name
            else: assert not marker.exists()
            if case=='third-party':
                # A racing external installer selects even the SAME directory with
                # a different current inode. Never steal that newer selection.
                (root/'external').symlink_to(dest); os.replace(root/'external',cur); foreign=ident(cur); must_fail(lambda:settle(exe,'',new,token,snap,'rollback')); assert ident(cur)==foreign; continue
            if case=='external-deletion':
                # An external deletion is not permission to guess a replacement.
                cur.unlink(); must_fail(lambda:settle(exe,'',new,token,snap,'rollback')); assert not os.path.lexists(cur); continue
            action='rollback' if case in ('rollback','relative') else 'finish'; settle(exe,'',new,token,snap,action)
            assert not (root/('.dsh-codex-'+token)).exists(); verify(a,old if action=='rollback' else new,h)
            if action=='rollback': assert ident(cur)==old_id and marker.read_text()==d.name and not dest.exists()
            else:
                # The unchanged normal next-launch discovery, for BOTH a saved
                # explicit alias and implicit PATH selection, resolves the new ELF.
                for selected in [alias,'']:
                    runenv=dict(os.environ,PATH=str(a.parent)+':/usr/bin:/bin'); probe=subprocess.run(['/bin/sh','-c',discovery,'fixture',selected,str(h),''],env=runenv,stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True)
                    assert probe.stdout.split(b'\x00')[1].decode()==str(dest/'bin/codex')
        assert not (h/'escape').exists(); assert (d/'bin/codex').read_bytes()==old_bytes
# Exercise the exact parallel response and ordered digest implementation with
# more than one worker batch, including a final short range. No external I/O.
import re
chunk=4*1024**2; body=b''.join(bytes([k])*chunk for k in range(7))+b'last'; digest=hashlib.sha256(body).hexdigest()
class Part(io.BytesIO):
    status=206
class Ranges:
    def __init__(self,scenario): self.scenario=scenario;self.requested=[]
    def open(self,req,timeout):
        start,end=map(int,re.fullmatch(r'bytes=(\d+)-(\d+)',req.get_header('Range')).groups()); self.requested.append(start)
        end=min(end,len(body)-1); data=body[start:end+1]
        if start==chunk and self.scenario=='incorrect': data=b'!'+data[1:]
        r=Part(data); r.url=req.full_url
        if start==chunk:
            if self.scenario=='redirect': r.url='https://example.invalid/unsafe'
            if self.scenario=='misaligned': start+=1
            if self.scenario=='full': r.status=200
            if self.scenario=='truncated': r=Part(data[:-1]); r.url=req.full_url
            if self.scenario=='reset' and self.requested.count(chunk)==1: raise ConnectionResetError()
            if self.scenario=='timeout': raise TimeoutError()
            if self.scenario=='denied': raise urllib.error.HTTPError(req.full_url,403,'denied',{},None)
        r.headers={'Content-Range':f'bytes {start}-{end}/{len(body)}','Content-Length':str(end-start+1)}
        return r
with tempfile.TemporaryDirectory(prefix='dsh-range-') as td:
    for scenario in ['correct','incorrect','redirect','misaligned','truncated','full','reset','timeout','denied']:
        op=Ranges(scenario);urllib.request.build_opener=lambda *args:op
        out=Path(td)/scenario
        try: download(out,new,arch,digest)
        except (ValueError,TimeoutError,EOFError,urllib.error.HTTPError) as exc:
            assert scenario not in ('correct','reset'); assert failure_status(exc)==({'incorrect':72,'timeout':76}.get(scenario,71))
        else:
            assert scenario in ('correct','reset') and out.read_bytes()==body
            assert sorted(set(op.requested))==list(range(0,len(body),chunk))
        retry=scenario in ('reset','timeout','truncated')
        assert op.requested.count(chunk)==(2 if retry else 1)
        assert len(op.requested)==len(set(op.requested))+int(retry)
assert failure_status(TimeoutError())==76 and failure_status(OSError(errno.ENOSPC,'private'))==75
print('isolated-standalone-ok',len(inputs))
`;
  const r=run([STANDALONE_INSTALL,STANDALONE_TRANSACTION,settle,`discovery=${JSON.stringify(WSL_DISCOVERY_SCRIPT)}`,fixture].join('\n'));
  assert.equal(r.status,0,r.error?.message || r.stderr); assert.match(r.stdout,/isolated-standalone-ok/);
});
