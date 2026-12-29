import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { createTurnReview } from '../turn-review.mjs';
import { changeDiff, provesEdit } from '../turn-review-diff.mjs';
import { fileName } from '../turn-review-files.mjs';

const rejected = { code: 'REVIEW_UNAVAILABLE' };
const before = 'uncommitted local line\r\n一\r\n保留\r\n';
const after = 'uncommitted local line\r\n二\r\n保留\r\n';
const patch = '@@ -2,2 +2,2 @@\n-一\r\n+二\r\n 保留\r\n';
function fixture(t) {
  const parent = realpathSync.native(tmpdir());
  const root = mkdtempSync(join(parent, 'roy-review-'));
  const original = lstatSync(root, { bigint: true });
  function own() {
    assert.equal(dirname(resolve(root)), parent);
    assert.equal(realpathSync.native(root), root);
    assert.match(basename(root), /^roy-review-[\w-]{6}$/);
    const info = lstatSync(root, { bigint: true });
    assert.ok(info.isDirectory() && !info.isSymbolicLink() && info.ino && info.ino === original.ino && info.dev === original.dev);
  }
  own();
  t.after(() => { own(); rmSync(root, { recursive: true, maxRetries: 3 }); });
  const cwd = join(root, 'workspace');
  mkdirSync(cwd);
  assert.equal(realpathSync.native(cwd), cwd);
  const changes = [], events = [];
  const api = createTurnReview({ ctx: { get: name => services[name] } });
  t.after(() => api.dispose());
  let alive = true;
  const sandbox = { sessionId:'session', workspaceRoot:cwd, mode:'workspace-write' };
  const scope = { sessionId:'session', cwd, threadId:'thread', turnId:'turn', location:{ turn:17 }, active:true,
    check() { assert.ok(alive); }, agent:{ session:{ events } }, writable:true, sandbox };
  const safe = path => { own(); assert.equal(dirname(resolve(path)), cwd); assert.equal(resolve(path), path); return path; };
  const path = name => safe(join(cwd, name));
  const write = (name, text) => writeFileSync(path(name), text);
  const remove = name => rmSync(path(name));
  const read = name => readFileSync(path(name), 'utf8');
  const version = p => {
    const stat = lstatSync(safe(p), { bigint:true, throwIfNoEntry:false });
    return stat ? { type:'file', size:Number(stat.size), version:[stat.ino,stat.ctimeNs,stat.mtimeNs,stat.size].join('-') } : undefined;
  };
  const fs = {
    async resolve(path) { return { targetKey:path }; }, processPath: target => target.targetKey,
    contains: (root, file) => file.targetKey.startsWith(root.targetKey + sep),
    stat: t => version(t.targetKey), readBytes: t => readFileSync(safe(t.targetKey)),
    async writeText(t, text, intent, signal, policy) {
      assert.deepEqual(policy, sandbox); signal.throwIfAborted();
      const p = safe(t.targetKey);
      fs.beforePublish?.();
      if (intent.kind === 'replaceIfVersion') assert.equal(intent.version, version(p)?.version);
      else assert.deepEqual(intent, {kind:'createIfAbsent'});
      writeFileSync(p, text, { flag:intent.kind === 'createIfAbsent' ? 'wx' : 'w' });
      changes.push(intent.kind);
    },
    async deleteFile(t, expected, signal, policy) {
      assert.deepEqual(policy, sandbox); signal.throwIfAborted();
      const p = safe(t.targetKey);
      assert.equal(expected.version, version(p)?.version);
      rmSync(p); changes.push('remove');
    },
  };
  const services = { fs, sandboxPolicy:{ resolve:() => sandbox } };
  api.beforeTurn({ ...scope, turnId:null }); api.started(scope);
  const event = (method, params) => api.onEvent(scope, { method, params:{ threadId:'thread', turnId:'turn', ...params } });
  const item = (phase, name = 'dirty.txt', diff = patch, kind = 'update', id = 'item') => event(`item/${phase}`, {
    item:{ type:'fileChange', id, status:phase === 'started' ? 'inProgress' : 'completed', changes:[{ path:name, diff, kind:{type:kind} }] },
  });
  const finish = (outcome = 'completed') => {
    event('turn/completed', { turn:{ id:'turn', status:outcome, items:[] } });
    api.afterTurn(scope, outcome); scope.active = false;
  };
  const status = () => api.status(scope);
  const run = (op, args = {}) => api.action(scope, op, { id:status().files[0]?.id, ...args });
  const undo = ticket => run('undo', { token: ticket.token, confirm:true });
  const edit = () => { write('dirty.txt',before); item('started'); write('dirty.txt',after); item('completed'); };
  return { root,cwd,api,scope,services,changes,events,path,write,remove,read,item,event,finish,status,run,undo,edit,expire:()=>{ alive=false; } };
}

test('bounded fileChange review: exact dirty bytes, native guards, one-shot reverse preview and replay lock', async t => {
  const f = fixture(t); f.edit();
  assert.equal(f.status().files[0].canUndo, false);
  await assert.rejects(f.run('preview'), rejected);
  f.finish();
  const snapshot = f.status();
  assert.equal(snapshot.total, 1); assert.equal(snapshot.added, 1); assert.equal(snapshot.deleted, 1);
  assert.equal(snapshot.files[0].canUndo, true);
  assert.doesNotMatch(JSON.stringify(snapshot), /uncommitted|workspace\\|一|二/);
  const { rows } = await f.run('diff');
  assert.deepEqual(rows.map(row => row.mark), ['@','-','+',' ']);
  assert.deepEqual([rows[2].text,rows[2].newLine], ['二',2]);
  assert.deepEqual(await f.run('open', {line:2}), {path:f.path('dirty.txt'),line:2});
  await f.run('review', {reviewed:true}); assert.equal(f.status().files[0].reviewed,true);
  const preview = await f.run('preview');
  assert.equal(preview.rows[2].mark, '-'); assert.equal(f.read('dirty.txt'),after);
  await assert.rejects(f.run('undo', {token:preview.token}), rejected);
  await assert.rejects(f.undo(preview), rejected);
  const again = await f.run('preview');
  await f.undo(again);
  assert.equal(f.read('dirty.txt'), before); assert.deepEqual(f.changes,['replaceIfVersion']);
  await assert.rejects(f.undo(again), rejected);
  assert.equal(f.status().files[0].undone,true);
});

test('add and delete use guarded remove / createIfAbsent; never accept path or bytes from UI', async t => {
  const f = fixture(t); f.write('old.txt','was here');
  f.item('started','new.txt','hello\n','add','a'); f.write('new.txt','hello\n'); f.item('completed','new.txt','hello\n','add','a');
  f.item('started','old.txt','was here','delete','b'); f.remove('old.txt'); f.item('completed','old.txt','was here','delete','b');
  f.finish();
  const [a,b] = f.status().files;
  assert.equal(a.kind,'add'); assert.equal(b.kind,'delete');
  const ta = await f.run('preview',{id:a.id});
  await f.run('undo',{id:a.id, token:ta.token,confirm:true,path:'other',content:'injected'});
  assert.throws(() => f.read('new.txt'), {code:'ENOENT'});
  const tb = await f.run('preview',{id:b.id});
  await f.run('undo',{id:b.id, token:tb.token,confirm:true});
  assert.equal(f.read('old.txt'),'was here'); assert.deepEqual(f.changes,['remove','createIfAbsent']);
});

test('stale post-image, later hard link, policy change, late provider race and rebind refuse writes', async t => {
  for (const attack of ['write','hardlink','readonly','publish','rebind','new-turn','delete']) {
    const f = fixture(t); f.edit(); f.finish();
    const preview = await f.run('preview');
    if (attack === 'write') f.write('dirty.txt','later user content');
    if (attack === 'hardlink') linkSync(f.path('dirty.txt'), f.path('alias.txt'));
    if (attack === 'readonly') f.scope.sandbox.mode = 'read-only';
    if (attack === 'publish') f.services.fs.beforePublish = () => f.write('dirty.txt','later user content');
    if (attack === 'new-turn') f.api.beforeTurn({...f.scope,turnId:null});
    if (attack === 'delete') f.remove('dirty.txt');
    const action = f.run.bind(null,'undo',{token:preview.token,confirm:true,id:f.status().files[0]?.id});
    if (attack === 'rebind') {
      const id = f.status().files[0].id; f.expire();
      await assert.rejects(f.api.action(f.scope,'undo',{token:preview.token,confirm:true,id}),rejected);
    } else await assert.rejects(action(),rejected);
    if (attack !== 'delete') assert.equal(f.read('dirty.txt'), ['write','publish'].includes(attack) ? 'later user content' : after);
    assert.deepEqual(f.changes,[]);
  }
});

test('late start, concurrent unreported edit, failed turn, duplicate edits or missing provider: review only', async t => {
  for (const cause of ['missing','late','concurrent','failed','duplicate','provider','large','link']) {
    const f = fixture(t);
    if (cause === 'provider') delete f.services.fs;
    f.write('dirty.txt',cause === 'late' ? after : cause === 'large' ? 'x'.repeat(300000) : before);
    if (cause === 'link') linkSync(f.path('dirty.txt'),f.path('other'));
    if (cause !== 'missing') f.item('started');
    f.write('dirty.txt',cause === 'concurrent' ? after.replace('local','NEW') : after);
    f.item('completed');
    if (cause === 'duplicate') f.item('completed','dirty.txt',patch,'update','other');
    f.finish(cause === 'failed' ? 'failed' : 'completed');
    assert.equal(f.status().files[0].canUndo,false,cause);
    await assert.rejects(f.run('preview'),rejected);
    assert.deepEqual(f.changes,[]);
  }
});

test('workspace links, UNC, traversal, temporary files, streams, secrets and devices rejected', async t => {
  const f = fixture(t);
  for (const name of ['../file','//server/share/x','\\\\server\\x','C:secret','x:ads','a/../a','./.git/index','.env.local','NUL.txt','aux','a~1.txt','tmp.tmp','.ssh/a','a/secret.key','foo\nbar'])
    assert.throws(()=>fileName(f.cwd,name),name);
  const outside = join(f.root,'other');
  mkdirSync(outside);
  assert.equal(realpathSync.native(outside), outside);
  const alias = f.path('junction');
  symlinkSync(outside,alias,process.platform === 'win32' ? 'junction' : 'dir');
  f.item('started','junction/file','abc','add'); f.item('completed','junction/file','abc','add'); f.finish();
  assert.equal(f.status().files[0].canUndo,false);
  await assert.rejects(f.run('open'),rejected);
});

test('aggregate is display only; DSH workspace snapshots include unrelated concurrent changes, not authority', async t => {
  const f = fixture(t);
  f.event('turn/diff/updated',{diff:'diff --git a/alpha.txt b/alpha.txt\n--- a/alpha.txt\n+++ b/alpha.txt\n@@ -1 +1,2 @@\n-A\n+B\n+C\n'});
  f.finish();
  f.events.push({type:'workspace/changes',seq:0,data:{turn:17}});
  f.services.workspaceChanges = {
    summary:(id,seq) => { assert.equal(id,'session'); assert.equal(seq,0); return {turn:17,cwd:f.cwd,total:3,files:[
      {path:'alpha.txt',added:2,deleted:1},{path:'user.txt',added:1,deleted:0},{path:'../forbidden',added:8,deleted:0},
    ]}; },
    diff:async (_sid,seq,index) => { assert.equal(seq,0); assert.equal(index,1); return {kind:'text',path:'user.txt',before:false,after:true,
      hunks:[{oldStart:0,newStart:1,lines:['+concurrent']}]}; },
  };
  const data = f.status(); assert.equal(data.total,2); assert.equal(data.added,3); assert.equal(data.deleted,1);
  assert.ok(data.partial); assert.ok(data.files.every(file => file.workspace && !file.canUndo));
  assert.equal((await f.run('diff')).rows.at(-1).text, 'C');
  const id = data.files[1].id;
  const native = await f.run('diff',{id}); assert.equal(native.kind,'add'); assert.equal(native.rows[1].text,'concurrent');
  await assert.rejects(f.run('preview',{id}),rejected);
});

test('matching aggregate preserves review; contradicting aggregate and mismatched bindings cannot authorize undo', async t => {
  for (const same of [true, false]) {
    const f = fixture(t); f.edit();
    const [{id}] = f.status().files;
    await f.run('review',{reviewed:true});
    const header = 'diff --git a/dirty.txt b/dirty.txt\n--- a/dirty.txt\n+++ b/dirty.txt\n';
    f.event('turn/diff/updated',{diff:header + (same ? patch : patch.replace('二','三'))});
    f.event('turn/diff/updated',{threadId:'different',diff:header + patch});
    f.finish();
    const [file] = f.status().files;
    assert.equal(file.reviewed,same); assert.equal(file.canUndo,same); assert.equal(file.id === id,same);
    await assert.rejects(f.api.action({...f.scope,turnId:'old'},'preview',{id}),rejected);
    await assert.rejects(f.api.action({...f.scope,threadId:'different'},'diff',{id}),rejected);
    assert.equal(f.read('dirty.txt'),after);
  }
});

test('failed create never clobbers a user recreation, even if it happens inside the provider', async t => {
  const f = fixture(t);
  f.write('gone.txt',before); f.item('started','gone.txt',before,'delete'); f.remove('gone.txt');
  f.item('completed','gone.txt',before,'delete'); f.finish();
  const ticket = await f.run('preview');
  f.services.fs.beforePublish = () => f.write('gone.txt','user recreated');
  await assert.rejects(f.undo(ticket),rejected);
  assert.equal(f.read('gone.txt'),'user recreated');
  assert.equal(f.status().files[0].conflict,true);
});

test('strict patch positions and context; no guessing a missing final newline', () => {
  const edit = changeDiff('update','@@ -1 +1 @@\n-a\n\\ No newline at end of file\n+b\n\\ No newline at end of file\n');
  assert.equal(provesEdit('a','b',edit),true);
  assert.equal(provesEdit('a\n','b',edit),false);
  assert.equal(provesEdit('a','b\n',edit),false);
  assert.equal(provesEdit('a\nb\n','a\nx\nb\n',changeDiff('update','@@ -1,0 +2 @@\n+x\n')),true);
  assert.throws(()=>changeDiff('update','@@ -1,2 +1 @@\n-a\n+b\n'));
});

// Optional isolated provider integration under DSH Desktop's bundled Node, never
// the live agent/session. No package installation and no repository writes.
test('installed DSH sandboxed provider restores dirty CRLF exactly', {skip: !process.versions.electron || !process.env.DSH_INSTALL_DIR}, async t => {
  const req = createRequire(join(process.env.DSH_INSTALL_DIR,'package.json'));
  const { Context } = req('@deepseek-ai/cordis');
  const { SandboxedFileSystem } = req('@deepseek-ai/dsh-fs-sandbox');
  const f = fixture(t);
  const ctx = new Context();
  ctx.provide('sandboxPolicy', { defaultMode:'read-only' });
  const provider = new SandboxedFileSystem(ctx, { cwd:f.cwd, diffBasisMaxBytes:512*1024 });
  if (!ctx.get('fs')) ctx.provide('fs', provider);
  Object.defineProperty(f.services,'fs',{get:()=>ctx.get('fs')});
  f.edit();
  f.write('old.txt','original'); f.item('started','old.txt','original','delete','b'); f.remove('old.txt'); f.item('completed','old.txt','original','delete','b');
  f.item('started','new.txt','created','add','c'); f.write('new.txt','created'); f.item('completed','new.txt','created','add','c');
  f.finish();
  for (const {id} of f.status().files) {
    const {token} = await f.run('preview',{id});
    await f.run('undo',{id,token,confirm:true});
  }
  assert.equal(f.read('dirty.txt'), before);
  assert.equal(f.read('old.txt'), 'original');
  assert.throws(()=>f.read('new.txt'), {code:'ENOENT'});
});
