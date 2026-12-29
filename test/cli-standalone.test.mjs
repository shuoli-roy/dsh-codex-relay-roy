import test from 'node:test';
import assert from 'node:assert/strict';
import { CodexCliMaintenance, SELECTED_VERSION_SCRIPT, NPM_UPGRADE_SCRIPT } from '../codex-cli-maintenance.mjs';
import { STANDALONE_ORIGIN, STANDALONE_PROBE, STANDALONE_UPGRADE, STANDALONE_SETTLE, releasePin } from '../codex-standalone.mjs';

const initial = '0.162.0', target = '0.171.0', arch = 'x86_64-unknown-linux-musl', prefix = '/home/f/.codex/packages/standalone';
const bin = v => `${prefix}/releases/${v}-${arch}/bin/codex`, alias = '/home/f/.local/bin/codex';
const url = `${STANDALONE_ORIGIN}/${target}`, asset = `codex-package-${arch}.tar.gz`, digest = 'c'.repeat(64);
const github = () => ({ tag_name: `rust-v${target}`, assets: [{ name: asset, digest: `sha256:${digest}`, browser_download_url: `${url}/${asset}` }] });
function fixture(o = {}) {
  let disk = initial, released = 0, quarantined = false, generation = 1;
  const calls = [], queries = [], launch = { executable: bin(initial), distribution: 'Ubuntu', homeDirectory: '/home/f', env: {}, wslProxyMode: 'direct',
    argsPrefix: ['--distribution','Ubuntu','--cd','/','--exec','/usr/bin/env','--unset=HTTP_PROXY','HOME=/home/f','DSH_CODEX_WSL_INSTANCE=active',bin(initial)] };
  const sibling = { ...launch };
  let usedLaunch = launch;
  const runtime = { maintenanceContext() { const g = generation; return { launch: usedLaunch, fingerprint: String(g), selectedExecutable: o.selected ?? alias, relatedLaunches: () => [sibling], fence: () => {
    if (generation !== g) throw Object.assign(Error('selection'), { code:'CODEX_MAINTENANCE_STALE' }); } }; },
    acquireMaintenance() { const release = () => released++; release.quarantine = () => quarantined = true; return release; } };
  const service = new CodexCliMaintenance({ runtime, uuid: () => 'test-confirm',
    fetchImpl: async (s, init) => { queries.push([s,init]); return s.endsWith('/latest') ? Response.json({name:'@openai/codex',version:o.latest ?? target}) : Response.json(o.metadata ?? github()); },
    run: async (_wsl,args,opts) => {
      calls.push({args,opts}); if (args.includes('dsh-codex-maintenance-cleanup')) { if (o.cleanupFail) throw Error('cleanup'); return { code:0 }; }
      const idx = args.indexOf('/usr/bin/env'); assert.ok(idx>0); assert.match(args[idx+1],/^--unset=/);
      const token = args.findIndex(s=>s.startsWith('DSH_CODEX_MAINTENANCE_INSTANCE=')); assert.ok(token>idx+1 && args.slice(token+1).every(s=>!s.startsWith('--unset=')));
      assert.ok(!args.includes('DSH_CODEX_WSL_INSTANCE=active'));
      if (args.includes(STANDALONE_PROBE)) {
        if (o.missingPython) throw Error('missing');
        const expected=args.at(-2); const supported=expected===bin(disk) && !o.unsupported && (args.at(-1)==='' || args.at(-1)===alias);
        return { code:0, stdout:JSON.stringify(supported ? { supported:true,reason:'supported',method:'standalone',executable:expected,version:disk,prefix,alias,arch,identity:[o.identity ?? disk] } : {supported:false,reason:o.unsupported || 'manual'}) };
      }
      if (args.includes(SELECTED_VERSION_SCRIPT)) { if (o.moved) throw Error('changed'); return {stdout:`codex-cli ${disk}`}; }
      if (args.at(-1)==='--version') { assert.equal(args.at(-2),bin(disk)); return {stdout:`codex-cli ${o.badVerify && disk===target ? initial : disk}`}; }
      if (args.includes(STANDALONE_UPGRADE)) { const [exe,selected,v,pin,receipt] = args.slice(-6); assert.equal(exe,bin(initial)); assert.equal(selected,o.selected ?? alias); assert.equal(pin,digest); assert.match(receipt,/^[0-9a-f]{32}$/); disk=v; if(o.stale) generation++; if(o.throwAfterSwitch) throw Error('stopped'); if(o.installFailure) throw o.installFailure; return {code:0}; }
      if (args.includes(STANDALONE_SETTLE)) { if(args.at(-1)==='rollback') { if(o.recoveryFail) throw Error('ambiguous'); disk=initial; } return {code:0}; }
      throw Error('unexpected command');
    } });
  return {service,calls,queries,launch,sibling,switchSibling:()=>usedLaunch=sibling, released:()=>released, quarantined:()=>quarantined, disk:()=>disk};
}
const check = f => f.service.check({}, {browser:true});
const confirm = (f,r) => f.service.upgrade({confirmed:true,intent:r.intent.token},{browser:true});
test('stable selected alias advances verified disk and retained-launch reads, but no running runtime or persisted selection is changed',async()=>{
  const f=fixture({selected:''}); const r=await f.service.read(); assert.equal(r.current,initial); assert.deepEqual(r.upgrade,{supported:true,reason:'supported',method:'standalone',prefix}); assert.equal(f.queries.length,0);
  const checked=await check(f); assert.equal(checked.intent.target,target); assert.equal(f.queries[1][0],`${url}/release.json`); assert.equal(f.queries[1][1].redirect,'error');
  const after=await confirm(f,checked); assert.equal(after.current,target); assert.equal(after.runtime.executable,bin(target)); assert.equal(after.runningRuntimeUnchanged,true);
  assert.equal(f.launch.executable,bin(initial)); assert.equal(f.launch.argsPrefix.at(-1),bin(initial));
  assert.equal((await f.service.read()).current,target); assert.equal((await check(f)).comparison,'current'); f.switchSibling(); assert.equal((await f.service.read()).current,target);
  assert.ok(!f.calls.some(c=>c.args.includes(NPM_UPGRADE_SCRIPT))); assert.equal(f.released(),1);
});
test('explicit old version pin, missing helpers, unsafe metadata and changed external aliases cannot issue intent',async()=>{
  for (const o of [{selected:bin(initial)},{unsupported:'permissions'},{missingPython:true},{missingPython:true,moved:true},{metadata:{assets:[]}}]) {
    const f=fixture(o);
    if (o.metadata) await assert.rejects(check(f), {code:'CODEX_MAINTENANCE_MANIFEST'});
    const r=o.metadata ? await f.service.check() : await check(f); assert.equal(r.intent,null);
    if(o.moved) assert.equal(r.current,null); else assert.equal(r.current,initial);
    if(o.metadata) assert.equal(r.comparison,'registry-unavailable'); else assert.equal(r.upgrade.method,null);
    assert.ok(!f.calls.some(c=>c.args.includes(STANDALONE_UPGRADE)));
  }
});
test('equal/newer on disk, stale provenance, changed identity and replay never install',async()=>{
  for (const latest of [initial,'0.99.0']) { const f=fixture({latest}); assert.equal((await check(f)).intent,null); assert.equal(f.queries.length,1); }
  for(const mutate of [o=>o.identity='replaced',o=>o.latest='0.172.0',o=>{o.metadata=github(); o.metadata.assets[0].digest='sha256:'+'a'.repeat(64);}]) {
    const o={}, f=fixture(o), r=await check(f); mutate(o); await assert.rejects(confirm(f,r),{code:'CODEX_MAINTENANCE_STALE'}); await assert.rejects(confirm(f,r),{code:'CODEX_MAINTENANCE_STALE'}); assert.ok(!f.calls.some(c=>c.args.includes(STANDALONE_UPGRADE)));
  }
});
test('post-switch failures and selection change restore original alias under lease; ambiguous rollback or live descendants quarantine',async()=>{
  for (const [o,code] of [[{throwAfterSwitch:true},'INSTALL'],[{badVerify:true},'VERIFY'],[{stale:true},'STALE'],[{badVerify:true,recoveryFail:true},'CLEANUP'],[{throwAfterSwitch:true,cleanupFail:true},'CLEANUP']]) {
    const f=fixture(o),r=await check(f); await assert.rejects(confirm(f,r),{code:`CODEX_MAINTENANCE_${code}`});
    assert.equal(f.quarantined(),code==='CLEANUP'); assert.equal(f.released(),code==='CLEANUP'?0:1); if(code!=='CLEANUP') assert.equal(f.disk(),initial);
    if(o.cleanupFail) assert.ok(!f.calls.some(c=>c.args.includes(STANDALONE_SETTLE)));
  }
});
test('fixed standalone exits report safe stages after rollback, never native error text',async()=>{
  for(const [exitCode,tag] of [[71,'DOWNLOAD'],[72,'INTEGRITY'],[73,'PACKAGE'],[74,'CONFLICT'],[75,'STORAGE'],[76,'TIMEOUT'],[77,'VERIFY'],[78,'STALE'],[79,'INSTALL'],[123,'INSTALL']]) {
    const f=fixture({installFailure:Object.assign(Error('sensitive diagnostics'),{exitCode,stderr:'private proxy'})});
    const checked=await check(f); const r=await f.service.upgrade({intent:checked.intent.token,confirmed:true,background:true},{browser:true});
    await new Promise(resolve=>setImmediate(resolve));
    await assert.rejects(f.service.status({jobId:r.jobId},{browser:true}),{code:'CODEX_MAINTENANCE_'+tag});
    assert.doesNotMatch(JSON.stringify(f.service.job.outcome),/sensitive|private/);
    assert.equal(f.disk(),initial); assert.equal(f.released(),1);assert.equal(f.quarantined(),false);
    const install=f.calls.filter(c=>c.args.includes(STANDALONE_UPGRADE));assert.equal(install.length,1);assert.equal(install[0].opts.timeout,2700000);
    assert.ok(install[0].args.join(' ').length<26000,'leave headroom under Windows max argument length');
    assert.equal(f.calls.filter(c=>c.args.includes(STANDALONE_SETTLE)&&c.args.at(-1)==='rollback').length,1);f.service.dispose();
  }
});
test('release proof locks official asset name, exact digest, origin, architecture and version',()=>{
  assert.equal(releasePin(github(),target,arch),digest);
  for (const mut of [r=>r.tag_name='latest',r=>r.assets.push(r.assets[0]),r=>r.assets[0].digest='sha256:bad',r=>r.assets[0].browser_download_url='https://example.org/file',r=>r.assets[0].name='codex']) {const r=github(); mut(r); assert.equal(releasePin(r,target,arch),null);}
  assert.equal(releasePin(github(),'latest',arch),null); assert.equal(releasePin(github(),target,'../amd64'),null);
});
