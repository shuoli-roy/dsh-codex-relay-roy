// No live server, credentials, thread or model. Also run with Desktop's real
// Session + LocalAttachmentStore by registering only the packaged host peers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash,randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { basename,dirname,join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdir,mkdtemp,realpath,rm,writeFile } from 'node:fs/promises';
import { Context } from '@deepseek-ai/cordis';
import { SessionId } from '@deepseek-ai/dsh-session';
import { SessionStore } from '@deepseek-ai/dsh-session-store';
import { PersistedSessionDataService } from '@deepseek-ai/dsh-session-data-persisted';
import { detachedSession } from './helpers/session-data-fixture.mjs';
import { sessionEvents } from '../dsh-compat.mjs';
import { legacyGroup } from '../legacy-preview.mjs';
import { CodexDshAdapter } from '../codex-adapter.js';
import { handleCodexServerRequest } from '../codex-tools.js';
import { RelayMedia,localDeliveries,mediaMarkdown } from '../relay-media.mjs';
import { createMediaActions,registerMediaRoutes } from '../media-route.mjs';
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const image=Buffer.from(png,'base64');
const mnt=p=>process.platform==='win32'?'/mnt/'+p[0].toLowerCase()+p.slice(2).replaceAll('\\','/'):p;
const turnId='turn-1',threadId='thread-1';
async function fixture(t){
  const parent=await realpath(process.env.ROY_MEDIA_TEST_ROOT??dirname(fileURLToPath(import.meta.url)));
  const temp=await mkdtemp(join(parent,'roy-media-'));
  const work=join(temp,'project');await mkdir(work);
  const root=new Context();
  let detach=()=>{};
  t.after(async()=>{detach();await root.fiber.dispose();assert.equal(dirname(temp),parent);assert.match(basename(temp),/^roy-media-[a-zA-Z0-9]{6}$/);assert.equal(await realpath(temp),temp);await rm(temp,{recursive:true});});
  await root.plugin(PersistedSessionDataService).await();
  await root.plugin(SessionStore).await();
  const sessionId=SessionId('demo-'+randomUUID());
  // DSH 0.4: SessionStore.create is gone. Build writable data, prepare a
  // store-owned Session, then enter and announce it under the owner effect.
  const data=await root.sessionData.create(sessionId,{cwd:work,agentPreset:'relay-codex'});
  const session=root.sessions.prepare(data,{mode:'create'});
  detach=root.sessions.enter(session);
  root.sessions.announce(session);
  session.append('turn/start',{turn:1});session.append('step/start',{turn:1,step:1});
  const bytes=new Map();
  let attachments={async saveImage({name,data,mediaType}){
    const attachmentId=createHash('sha256').update(data).digest('hex');bytes.set(attachmentId,data);
    return {attachmentId,name,bytes:data.length,mediaType,width:1,height:1};
  },async readImage(ref){assert.ok(bytes.has(ref.attachmentId));return {data:bytes.get(ref.attachmentId),ref};}};
  if(process.versions.electron){
    const {LocalAttachmentStore}=await import('@deepseek-ai/dsh-attachment-local');
    await root.plugin(LocalAttachmentStore,{dshHome:join(temp,'store')}).await();
    attachments=root.attachments;assert.equal(attachments.root,join(temp,'store','attachments','v1'));
  }
  const runtime=new EventEmitter();const diagnostics=[];
  let ready;const started=new Promise(r=>{ready=r;});
  Object.assign(runtime,{isNativeRuntime:()=>true,status:()=>({state:'connected',runtime:{distribution:'Ubuntu',codexHome:mnt(join(temp,'.codex'))}}),
    listModels:()=>[],whenReady:async()=>{},hasSession:()=>true,patchSession:()=>{},resumeSession:async()=>{},sendMessage:async()=>{ready();return {id:turnId};}});
  const links={entries:()=>[],set(){},path:join(temp,'isolated','links.json')};
  const adapter=new CodexDshAdapter({runtime,attachments,linkStore:links,logger:{warn:(...a)=>diagnostics.push(a)}});
  const agent={session,id:sessionId};adapter.attachAgent(agent,'relay-codex');adapter.links.set(sessionId,threadId);
  const ctx={sessions:root.sessions,attachments};
  const run=async(items,extra)=>{
    const stream=Array.fromAsync(adapter.stream({sessionId,model:'test-model',messages:[{role:'user',source:{kind:'user'},content:[{type:'text',text:'inspect'}]}]}));
    await Promise.race([started,stream]);
    const emit=(method,params)=>runtime.emit('activity',{method,params:{threadId,turnId,...params}});
    for(const item of items) {emit('item/started',{item});emit('item/completed',{item});}
    if(extra)await extra(emit);
    emit('turn/completed',{turn:{id:turnId,status:'completed',items}});
    const chunks=await stream;assert.equal(chunks.at(-1).reason.kind,'stop');
    session.append('step/end',{turn:1,step:1});session.append('turn/end',{turn:1,reason:{kind:'completed'}});
    return sessionEvents(session);
  };
  return {temp,work,adapter,runtime,ctx,session,sessionId,agent,run,diagnostics,attachments};
}
const groups=events=>events.filter(e=>e.type==='tool/result'&&e.data.meta?.relayMedia);
const replay=(f,events)=>detachedSession({header:f.session.header,events:JSON.parse(JSON.stringify(events))});

test('eleven native pictures form one ordered gallery; persisted DSH refs survive source cleanup and replay',async t=>{
  const f=await fixture(t);const items=[];
  for(const [i,name] of ['reg0','reg766-0','reg766-2','reg766-4','fu766-0','fu766-1','fu766-2','fu766-3','fu766-4','fu335-0','reg766-3'].entries()){
    const file=join(f.work,name+'.png');await writeFile(file,image);
    items.push({id:'item-'+i,type:'imageView',path:i%2?mnt(file):basename(file)});
  }
  await writeFile(join(f.work,'报告 1.pdf'),'demo');
  items.push({id:'reply',type:'agentMessage',phase:'final_answer',text:'[报告](<报告 1.pdf>) ![seen](reg0.png)'});
  const events=await f.run(items);const results=groups(events);assert.equal(results.length,1,JSON.stringify(f.diagnostics));
  const result=results[0].data;const entries=result.meta.relayMedia.entries;
  assert.deepEqual(entries.slice(0,11).map(r=>r.index),Array.from({length:11},(_,i)=>i));
  assert.deepEqual(entries.slice(0,11).map(r=>r.name),items.slice(0,11).map(i=>basename(i.path)));
  const docs=events.filter(e=>e.type==='deliverables/presented');assert.equal(docs.length,1);
  assert.equal(docs[0].data.files[0].path,join(f.work,'报告 1.pdf'));
  assert.equal(docs[0].data.callId,result.message.toolCallId);
  assert.ok(!JSON.stringify(events).includes(png));assert.deepEqual(f.diagnostics,[]);
  assert.equal(dirname(f.work),f.temp);assert.equal(await realpath(f.work),f.work);await rm(f.work,{recursive:true});
  const restored=replay(f,events).deriveMessages().flatMap(m=>m.content.filter(b=>b.type==='image'));
  assert.equal(restored.length,11);
  for(const b of restored){const stored=await f.attachments.readImage(b.attachment);assert.ok(stored.data.length);assert.equal(stored.ref.width,1);}
});

test('failed item stays independent; direct repair after file creation; cache works after store recreation',async t=>{
  const f=await fixture(t);let calls=0;
  const item={type:'imageView',id:'missing',path:'late.png'};
  const events=await f.run([item,{type:'imageGeneration',id:'generated',savedPath:'gone.png',result:png}]);
  const [bad,valid]=groups(events)[0].data.meta.relayMedia.entries;
  assert.equal(bad.reason,'MISSING');assert.ok(bad.retry);assert.equal(valid.index,0);
  f.runtime.readThread=async()=>{calls++;return {id:threadId,turns:[{id:turnId,items:[item]}]};};
  const action=createMediaActions(f.ctx,f.adapter);const check=()=>{};
  const request={sessionId:f.sessionId,token:bad.retry};
  assert.equal((await action('retry',{...request,path:'other.png'},check)).ok,false);
  assert.equal((await action('retry',{...request,sessionId:'wrong'},check)).ok,false);
  assert.equal((await action('retry',{...request,token:randomUUID()},check)).ok,false);
  assert.equal((await action('retry',request,check)).reason,'MISSING');assert.equal(calls,0);
  const status=f.runtime.status;f.runtime.status=()=>({state:'connected',runtime:{distribution:'Other',codexHome:'/mock/.codex'}});
  await assert.rejects(action('retry',request,check),{code:'CODEX_THREAD_STATE_DOMAIN_MISMATCH'});
  f.runtime.status=status;
  const dest=join(f.work,item.path);await writeFile(dest,image);f.adapter.media.pending.clear();
  const response=await action('retry',request,check);assert.ok(response.ok);assert.ok(response.value.preview.startsWith(`data:${response.value.image.mediaType};base64,`));assert.equal(Buffer.from(response.value.preview.split(',')[1],'base64').length,response.value.image.bytes);assert.equal(calls,1);
  assert.equal(await realpath(dest),dest);await rm(dest);
  const cached=createMediaActions(f.ctx,f.adapter);
  assert.deepEqual((await cached('restored',{sessionId:f.sessionId,tokens:[bad.retry]},check)).value.tokens,[bad.retry]);
  assert.equal((await cached('cached',request,check)).value.preview,response.value.preview);
  const recovered=await Promise.all(Array.from({length:7},()=>cached('cached',request,check)));
  assert.ok(recovered.every(r=>r.ok && r.value.preview===response.value.preview));
  assert.equal((await cached('retry',request,check)).value.preview,response.value.preview);
  assert.equal(calls,1);assert.deepEqual(sessionEvents(f.session),events);
  await assert.rejects(cached('cached',request,()=>{throw Error('owner revoked');}));
});

test('roy.33 failed blocks can be repaired only from matching bound native activity, never from the name alone',async t=>{
  const f=await fixture(t);const name='reg0.png';const path=join(f.work,name);await writeFile(path,image);
  const old={seq:1,type:'assistant/message',surfaceOp:'append',data:{turn:1,message:{role:'assistant',content:[{type:'text',text:`Image preview unavailable: ${name}.`}],source:{kind:'model',provider:'relay-codex',replayState:{response:{threadId,turnId}}}}}};
  const act={type:'tool/result',seq:0,data:{turn:1,meta:{codexActivity:{version:1,phase:'completed',threadId,turnId,itemId:'v1',activity:{type:'imageView',summary:path}}}}};
  const log=[act,old];const ctx={sessions:{get:()=>({header:f.session.header,events:log})},attachments:f.attachments};
  const original=JSON.stringify(log);let calls=0;
  f.runtime.readThread=async()=>{calls++;return {id:threadId,turns:[{id:turnId,items:[{id:'v1',type:'imageView',path}]}]};};
  const group=legacyGroup(old);assert.equal(group.entries[0].retry,'legacy:1:0');
  assert.equal(legacyGroup({...old,type:'user/message'}),null);
  const invoke=createMediaActions(ctx,f.adapter);const arg={sessionId:f.sessionId,token:group.entries[0].retry};
  assert.equal((await invoke('retry',{...arg,token:'legacy:1:1'},()=>{})).ok,false);
  act.data.meta.codexActivity.itemId='wrong';assert.equal((await invoke('retry',arg,()=>{})).ok,false);
  act.data.meta.codexActivity.itemId='v1';const result=await invoke('retry',arg,()=>{});assert.ok(result.ok);
  assert.equal(result.value.image.name,name);assert.equal(JSON.stringify(log),original);
  assert.equal((await invoke('cached',arg,()=>{})).ok,true);assert.equal(calls,2);
});

test('retry exact routes deny malformed packets, foreign identity and injected paths; never reflect data',async t=>{
  const f=await fixture(t);const routes=new Map();const owner={principal:{kind:'owner'},interactions:'answer',signal:{aborted:false}};
  const connection={allowsRemoteAuthorities:false,admit:()=>({peer:owner})};
  const stop=registerMediaRoutes({...f.ctx,connection,webServer:{register({path,handler}){routes.set(path,handler);return()=>routes.delete(path);}}},f.adapter);
  const post=async(payload,headers={})=>{
    const url='/relay-codex-media/retry';let status,received;
    const request=Object.assign(Readable.from([JSON.stringify({method:'retry',type:'client-request',rpcId:'request_1',payload})]),{method:'POST',url,socket:{remoteAddress:'127.0.0.1'},headers:{host:'127.0.0.1:8080','content-type':'application/json',cookie:'fixture',...headers}});
    await routes.get(url)(request,{writeHead(s,h){status=s;assert.equal(h['cache-control'],'no-store');},end(data){received=JSON.parse(data);}});
    assert.ok(!JSON.stringify(received).includes('fixture-secret'));return [status,received];
  };
  const payload={sessionId:f.sessionId,token:randomUUID(),path:'fixture-secret'};
  assert.equal((await post(payload))[1].result.ok,false);
  for(const headers of [{origin:'https://example.invalid'},{cookie:undefined},{'x-forwarded-host':'localhost'},{authorization:'test'}])assert.equal((await post(payload,headers))[0],403);
  connection.admit=()=>({peer:{...owner,interactions:'none'}});assert.equal((await post(payload))[0],403);
  stop();assert.equal(routes.size,0);
});

test('MCP, inline dynamic tool and generated image payloads never leak into messages, diagnostics or activity text',async t=>{
  const f=await fixture(t);
  const items=[{id:'mcp',type:'mcpToolCall',status:'completed',server:'mock',tool:'image',result:{content:[{type:'text',text:'note'},{type:'image',data:png,mimeType:'image/png'},{type:'localImage',path:'private.png'}]}},
    {id:'dynamic',type:'dynamicToolCall',success:true,contentItems:[{type:'inputImage',imageUrl:'data:image/png;base64,'+png}]},
    {id:'gen',type:'imageGeneration',result:png},{id:'invalid',type:'imageView',path:'../private.png'}];
  const events=await f.run(items);const group=groups(events)[0].data;
  assert.equal(group.message.content.filter(b=>b.type==='image').length,3);
  assert.equal(group.meta.relayMedia.entries.length,4);
  assert.equal(group.meta.relayMedia.entries.at(-1).reason,'OUTSIDE');
  assert.ok(!JSON.stringify([events,f.diagnostics]).includes(png));assert.ok(!JSON.stringify(f.diagnostics).includes('private.png'));
});

test('scoped DSH image tools execute only once, return the matched result and reuse authorized refs',async t=>{
  const f=await fixture(t);const answers=[];let calls=0;
  const ref=await f.attachments.saveImage({name:'view.png',data:image,mediaType:'image/png'});
  const adapter=Object.create(f.adapter);adapter.dshToolName=()=> 'read_image';
  f.agent.ctx={tools:{async execute({calls:batch,agent}){
    calls++;assert.equal(agent,f.agent);assert.equal(batch[0].arguments,'{"path":"view.png"}');
    return {results:[{callId:batch[0].id,result:{isError:false,content:[{type:'image',attachment:ref}]}}]};
  }}};
  f.runtime.respondDynamicTool=(...answer)=>answers.push(answer);f.runtime.rejectRequest=(_,e)=>{throw e;};
  const events=await f.run([],async()=>{await handleCodexServerRequest({agents:f.adapter.agents},{runtime:f.runtime,adapter,request:{id:'actual',method:'item/tool/call',params:{threadId,turnId,namespace:'dsh',tool:'read_image',arguments:{path:'view.png'}}}});});
  assert.equal(calls,1);assert.equal(answers[0][1],true);assert.ok(!JSON.stringify(answers).includes(ref.attachmentId));
  assert.equal(groups(events)[0].data.message.content[0].attachment.attachmentId,ref.attachmentId);
});

test('markdown only promotes explicit local destinations outside code; no remote requests or command links',async()=>{
  const s='[link](a%20b.png) [local](<C:\\Work\\file (1).docx>) [uri](https://other.invalid/x.png) [protocol](file:///a.png) [x](javascript:test.png) ![x](data:image/png;base64,AAAA) `![code](x.png)`\n```text\n[x](bad.png)\n```\n[again](a%20b.png)';
  assert.deepEqual(localDeliveries(s).map(x=>x.path),['a b.png','C:\\Work\\file (1).docx']);
  const keep='title\n```md\n![x](code.png)\n```\n ![w](https://example.invalid/x.png)\nplain ![eg](abc.png)';
  assert.equal(mediaMarkdown(keep+'\n![Figure](<D:/project/图 1.png>)'),keep+'\n[Figure](<D:/project/图 1.png>)');
  assert.equal((await new RelayMedia({}).collect([{type:'agentMessage',phase:'commentary',text:s}],{})).entries.length,0);
});
