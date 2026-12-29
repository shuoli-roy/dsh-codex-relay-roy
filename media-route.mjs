// Repairs are intentionally separate from the model stream. Only an explicit
// owner click can retry a native source. Reopening a card may look up an already
// normalized DSH object or a document path, never the thread or source file.
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, lstat, open, rename, unlink } from 'node:fs/promises';
import { dirname, join, win32 } from 'node:path';
import { legacyGroup } from './legacy-preview.mjs';
import { sessionEvents, loadPersistedSession } from './dsh-compat.mjs';
import { keyOwner } from './codex-relay-auth-route.js';
import { authenticatedCodexHandler, readmittedOwner } from './codex-request-authority.mjs';
import { readJson } from './codex-import-route.js';
import { mediaSources, mediaFingerprint } from './relay-media.mjs';

const CHANNEL='/relay-codex-media';
const TOKEN=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const isToken=t=>typeof t==='string' && (TOKEN.test(t) || /^legacy:\d{1,12}:\d{1,7}$/.test(t));
const fail=(reason='UNAVAILABLE')=>({ok:false,reason,error:{code:reason,message:'Media unavailable.',details:{}}});
const good=value=>({ok:true,value});
const ensure=condition=>{if(!condition)throw Error('Media binding unavailable');};
const fingerprint=values=>createHash('sha256').update(JSON.stringify(values)).digest('hex');

// Small, optional side index ONLY for explicitly repaired cards. No base64,
// native transcript, source image path or duplicate attachment store. One
// immutable DSH reference per repair; file names are host-computed digests.
class Repairs {
  constructor(linkPath) {
    this.root=linkPath?join(dirname(linkPath),'relay-media-repairs-v1'):null;
    this.hot=new Map();
  }
  remember(key,ref) {
    if(this.hot.size>=256)this.hot.delete(this.hot.keys().next().value);
    this.hot.set(key,ref);
  }
  async write(key,ref) {
    this.remember(key,ref);
    if(!this.root)return;
    await mkdir(this.root,{recursive:true,mode:0o700});
    ensure((await lstat(this.root)).isDirectory());
    const temp=join(this.root,randomUUID()+'.tmp');
    const handle=await open(temp,'wx',0o600);
    try {
      try {await handle.writeFile(JSON.stringify(ref));} finally {await handle.close();}
      await rename(temp,join(this.root,key+'.json'));
    } catch(error) {await unlink(temp).catch(()=>{});throw error;}
  }
  async read(key) {
    if(this.hot.has(key))return this.hot.get(key);
    if(!this.root)return;
    try {
      ensure((await lstat(this.root)).isDirectory());
      const filename=join(this.root,key+'.json');
      const info=await lstat(filename);ensure(info.isFile()&&info.nlink===1&&info.size<=8192);
      const handle=await open(filename,'r');
      try {
        const stat=await handle.stat();ensure(stat.size<=8192 && stat.ino===info.ino && stat.dev===info.dev);
        const ref=JSON.parse(await handle.readFile('utf8'));
        ensure((typeof ref?.attachmentId==='string' && typeof ref.name==='string') || (ref?.kind==='file' && typeof ref.path==='string'));
        this.remember(key,ref);return ref;
      } finally {await handle.close();}
    } catch {return undefined;}
  }
}

async function findFailures(ctx,binding,wanted) {
  const session=ctx.sessions.get(binding.sessionId);
  const saved=session?null:await loadPersistedSession(ctx.sessionPersistence,binding.sessionId);
  const header=session?.header??saved?.meta;
  ensure(header?.id===binding.sessionId && typeof header.cwd==='string' && header.cwd);
  const log=session?sessionEvents(session):saved.events;
  const matches=new Map();
  // Old sessions had both the plain failure block and a separately recorded
  // activity. Never accept a path or source ID from a caller or the caption.
  const legacy=[...wanted].filter(t=>t.startsWith('legacy:'));
  if (legacy.length) {
    const activities=new Map();
    for (const event of log) {
      const a=event.type==='tool/result'?event.data?.meta?.codexActivity:null;
      if (a?.version!==1 || a.phase!=='completed'||a.threadId!==binding.threadId || !['imageView','imageGeneration'].includes(a.activity?.type))continue;
      if (typeof a.itemId!=='string' || typeof a.activity.summary!=='string')continue;
      const key=JSON.stringify([event.data.turn,a.turnId,win32.basename(a.activity.summary)]);
      activities.set(key,activities.has(key)?null:a.itemId);
    }
    for(const t of legacy){
      const seq=Number(t.split(':')[1]);const event=log[seq];
      const g=legacyGroup(event);if(g?.threadId!==binding.threadId)continue;
      const entry=g.entries.find(e=>e.retry===t);if(!entry)continue;
      const itemId=activities.get(JSON.stringify([event.data.turn,g.turnId,entry.name]));
      if(!itemId)continue;
      matches.set(t,{entry:{...entry,legacyId:itemId,fingerprint:fingerprint([itemId,entry.name])},turnId:g.turnId,cwd:header.cwd});
    }
  }
  for(let i=log.length-1;i>=0 && matches.size<wanted.size;--i) {
    if(log[i].type!=='tool/result')continue;
    const group=log[i].data?.meta?.relayMedia;
    if(group?.v!==1 || group.threadId!==binding.threadId || typeof group.turnId!=='string' || !Array.isArray(group.entries))continue;
    for(const entry of group.entries) if(entry?.reason && wanted.has(entry.retry) && /^[a-f0-9]{64}$/.test(entry.fingerprint)) {
      matches.set(entry.retry,{entry,turnId:group.turnId,cwd:header.cwd});
    }
  }
  return matches;
}

async function originalSource(adapter,context,entry) {
  const fast=adapter.media.pending.get(entry.retry);
  if(fast && fast.expires>Date.now() && mediaFingerprint(fast.source)===entry.fingerprint) {
    context.startedAt=fast.startedAt;context.historical=fast.historical;
    return fast.source;
  }
  const thread=await adapter.runtime.readThread(context.threadId,{includeTurns:true});
  ensure(thread?.id===context.threadId);
  const turn=thread.turns?.find(t=>t.id===context.turnId);
  for (const item of turn?.items??[]) {
    if(entry.legacyId){
      if (item?.id!==entry.legacyId || !['imageView','imageGeneration'].includes(item.type)) continue;
      const path=item.path??item.savedPath;
      if(typeof path==='string' && win32.basename(path)===entry.name)return mediaSources(item).next().value;
      continue;
    }
    for (const source of mediaSources(item)) if (mediaFingerprint(source)===entry.fingerprint) return source;
  }
  return undefined;
}

export function createMediaActions(ctx,adapter) {
  const repairs=new Repairs(adapter.linkStore?.path);
  const waiting=[];
  let busy=0;
  return async (method,payload,checkOwner)=>{
    const {sessionId,token,tokens}=payload??{};
    const list=method==='restored'?tokens:[token];
    if (!['restored','retry','cached'].includes(method)||typeof sessionId!=='string' || !sessionId || sessionId.length>300 ||
        Object.keys(payload).length!==2 || !Array.isArray(list)||!list.length||list.length>128||!list.every(isToken))return fail('INVALID_PATH');
    checkOwner();
    const binding=adapter.bindingForSession(sessionId);
    if (!binding || adapter.rebindStates.has(sessionId))return fail();
    const domain=adapter.currentStateDomain();
    const check=()=>{
      checkOwner();adapter.assertBindingStateDomain(sessionId);
      const now=adapter.bindingForSession(sessionId);
      ensure(now?.threadId===binding.threadId && now.epoch===binding.epoch && domain===adapter.currentStateDomain() && !adapter.rebindStates.has(sessionId));
    };
    check();
    const matches=await findFailures(ctx,binding,new Set(list));
    check();
    const key=t=>fingerprint([sessionId,binding.threadId,domain,t,matches.get(t).entry.fingerprint]);
    if (method==='restored') {
      const tokens=[];
      for(const t of matches.keys()) if(await repairs.read(key(t)))tokens.push(t);
      check();return good({tokens});
    }
    const match=matches.get(token);
    if(!match || waiting.length>=128)return fail();
    if(busy<4)busy++;else await new Promise(resolve=>waiting.push(resolve));
    try {
      check();
      const {entry,turnId,cwd}=match;
      let image=await repairs.read(key(token));
      let recovered,stored;
      if(image && entry.kind==='image') {
        try {stored=await ctx.attachments.readImage(image);} catch { image=undefined; }
        check();
      }
      if (method==='retry' && !image) {
        const context={sessionId,threadId:binding.threadId,turnId,cwd,historical:true};
        const source=await originalSource(adapter,context,entry);
        check();
        if (!source)return fail('MISSING');
        const captured=await adapter.media.capture(source,context,{retry:true});
        check();
        if(captured.entry.reason)return fail(captured.entry.reason);
        if(captured.entry.kind==='file') {
          await repairs.write(key(token),captured.entry).catch(()=>ctx.logger?.warn?.('Relay file repair cache unavailable'));
          check();return good({entry:captured.entry});
        }
        image=captured.image;recovered=captured.entry;
        await repairs.write(key(token),image).catch(()=>ctx.logger?.warn?.('Relay repair reference cache unavailable'));
      }
      if(!image)return fail();
      check();
      if(entry.kind==='file') {
        // Only return the previously committed reference: the host will check
        // file permissions at open time, never serve bytes on this route.
        ensure(image.kind==='file' && image.name===entry.name);
        return good({entry:{kind:'file',name:entry.name,path:image.path,bytes:image.bytes}});
      }
      stored??=await ctx.attachments.readImage(image);
      check();
      const ref=stored.ref;
      ensure(stored.data.byteLength<=25*1024*1024 && /^image\/(png|jpeg|webp|gif)$/.test(ref.mediaType));
      return good({entry:recovered??{kind:'image',name:ref.name||entry.name,bytes:ref.bytes},image:ref,
        preview:`data:${ref.mediaType};base64,${Buffer.from(stored.data).toString('base64')}`});
    } finally {
      const next=waiting.shift();if(next)next();else busy--;
    }
  };
}

export function registerMediaRoutes(ctx,adapter) {
  if (typeof ctx.connection?.admit!=='function')return ()=>{};
  const perform=createMediaActions(ctx,adapter);const unregister=[];
  let closed=false;
  const dispose=()=>{closed=true;adapter.media.pending.clear();for(const release of unregister.splice(0).reverse())release();};
  try {
    for(const method of ['retry','restored','cached']) {
      const path=CHANNEL+'/'+method;
      const handler=authenticatedCodexHandler(ctx,async(req,res,peer)=>{
        function reply(status,value){if(res.destroyed)return;res.writeHead(status,{'cache-control':'no-store','content-type':'application/json; charset=utf-8','x-content-type-options':'nosniff'});res.end(JSON.stringify(value));}
        let rpcId;
        const checkOwner=()=>ensure(!closed && !res.destroyed && !req.socket.destroyed && !!req.headers.cookie && keyOwner(ctx.connection,readmittedOwner(ctx.connection,req,peer),req));
        try {
          checkOwner();
          if(req.method!=='POST'||req.url!==path||req.headers['content-encoding'])return reply(400,fail());
          const body=await readJson(req,8192);
          if(!body || Object.keys(body).length!==4 || body.type!=='client-request' || body.method!==method || typeof body.rpcId!=='string' || !/^[\w-]{1,128}$/.test(body.rpcId))return reply(400,fail());
          rpcId=body.rpcId;
          const result=await perform(method,body.payload,checkOwner);
          checkOwner();reply(200,{type:'server-response',rpcId,result});
        } catch {if(rpcId) reply(200,{type:'server-response',rpcId,result:fail()});else reply(403,fail());}
      });
      unregister.push(ctx.webServer.register({kind:'exact',path,handler}));
    }
  } catch (error) {dispose();throw error;}
  return dispose;
}
