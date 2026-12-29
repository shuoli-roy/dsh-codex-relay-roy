// Integration from the production adapter to the authenticated Connection
// envelope. All notifications are synthetic; no native CLI or model is started.
import assert from 'node:assert/strict';
import test from 'node:test';
import {EventEmitter} from 'node:events';
import {randomUUID} from 'node:crypto';
import {Readable} from 'node:stream';
import {CodexDshAdapter} from '../codex-adapter.js';
import {createWorkbench} from '../turn-workbench.mjs';
import {registerWorkbenchRoutes} from '../turn-routes.mjs';

function fixture(t,overrides={}) {
  const started=Promise.withResolvers();const sent=[],calls=[];
  const runtime=Object.assign(new EventEmitter(),{
    status:()=>({state:'connected',changedAt:1}),isNativeRuntime:()=>true,isReloadSafe:()=>true,
    subscribeActivity(fn){this.on('activity',fn);return ()=>this.off('activity',fn);},
    listModels:()=>[],whenReady:async()=>{},hasSession:()=>true,patchSession(){},resumeSession:async()=>{},
    createSession:async()=>({id:'root'}),getSession:()=>({id:'root',turns:[{id:'turn',status:'completed'}]}),
    async sendMessage(threadId,input){sent.push([threadId,input]);started.resolve();return {id:'turn'};},
    async request(op,args){calls.push([op,args]);if(op==='turn/steer')return {turnId:'turn'};if(op==='thread/compact/start')return {};throw Error('unexpected RPC');},
    acquireReloadLock(){return ()=>{};},
  });
  const adapter=new CodexDshAdapter({runtime,ready:Promise.resolve()});
  const session={id:'local',header:{agentPreset:'relay-codex',cwd:process.cwd()},events:[],append(type,data){this.events.push({type,data});}};
  const agent={id:session.id,session,status:'idle',inbox:{nextTurn:[]},runMaintenance(fn){assert.equal(agent.status,'idle');return fn(new AbortController().signal);}};
  adapter.agents.set(agent.id,agent);
  const peer={principal:{kind:'owner'},interactions:'answer',signal:new AbortController().signal};const handlers=new Map();
  const ctx={agents:{get:id=>adapter.agents.get(id)},connection:{allowsRemoteAuthorities:false,admit:()=>({peer})},
    webServer:{register({path,handler}){handlers.set(path,handler);return ()=>handlers.delete(path);}},get:k=>k==='sandboxPolicy'?{resolve:()=>({mode:'workspace-write',workspaceRoot:session.header.cwd,sessionId:session.id})}:undefined};
  const bench=createWorkbench({ctx,adapter,runtime},overrides);adapter.workbench=bench;
  const off=registerWorkbenchRoutes(ctx,bench);t.after(()=>{off();bench.dispose()});
  const emit=(method,params={})=>runtime.emit('activity',{method,params:{threadId:'root',turnId:'turn',...params}});
  const call=async(method,payload,headers={})=>{
    const path='/relay-codex-workbench/'+method;let result,status;
    const rpcId=randomUUID();const req=Object.assign(Readable.from([JSON.stringify({type:'client-request',rpcId,method,payload})]),{
      url:path,method:'POST',socket:{remoteAddress:'127.0.0.1'},headers:{cookie:'test',host:'127.0.0.1:12345','content-type':'application/json',...headers}});
    await handlers.get(path)(req,{writeHead(code,h){status=code;assert.equal(h['cache-control'],'no-store');},end(json){result=JSON.parse(json);}});
    if(status===200){assert.equal(result.rpcId,rpcId);assert.equal(result.type,'server-response');return result.result;}
    return {ok:false,status};
  };
  const status=(tab='summary')=>bench.status('local',tab);
  const action=(op,args,stamp=status().stamp)=>bench.action('local',stamp,op,args,()=>{});
  const stream=async(messages=[{role:'user',source:{kind:'user'},content:[{type:'text',text:'prepare'}]}])=>{
    agent.status='running';const parts=[];
    for await (const part of adapter.stream({sessionId:'local',model:'mock',messages}))parts.push(part);
    agent.status='idle';return parts;
  };
  return {ctx,adapter,bench,runtime,started:started.promise,session,agent,peer,off,handlers,stream,emit,sent,calls,call,status,action};
}

test('fresh Plan selection reaches native turn; root, child and review notifications remain isolated and the plan is a real answer',async t=>{
  const f=fixture(t);
  const original=f.status();assert.equal(original.phase,'idle');
  await f.action('mode',{mode:'plan'});assert.equal(f.sent.length,0);
  const result=f.stream();await f.started;await new Promise(setImmediate);
  assert.equal(f.sent[0][1].collaborationMode,'plan');
  const running=f.status('controls');assert.equal(running.active,true);assert.equal(running.data.canSteer,true);
  await assert.rejects(f.action('mode',{mode:'default'},original.stamp),{code:'TURN_STALE'});
  await f.action('steer',{token:running.data.inputToken,text:'one extra check'});
  assert.equal(f.sent.length,1);assert.equal(f.calls[0][0],'turn/steer');
  f.emit('turn/plan/updated',{plan:[{step:'check',status:'inProgress'}]});
  f.emit('turn/plan/updated',{turnId:'other',plan:[{step:'wrong',status:'completed'}]});
  f.emit('item/completed',{item:{type:'collabAgentToolCall',id:'spawn',tool:'spawnAgent',senderThreadId:'root',receiverThreadIds:['child'],status:'completed',agentsStates:{child:{status:'running'}}}});
  f.emit('item/completed',{threadId:'child',turnId:'child-1',item:{type:'commandExecution',id:'ci',command:'child check',aggregatedOutput:'ok-child',status:'completed'}});
  f.emit('turn/diff/updated',{diff:'diff --git a/test.ts b/test.ts\n--- a/test.ts\n+++ b/test.ts\n@@ -1 +1 @@\n-hello\n+world\n'});
  f.emit('item/completed',{item:{id:'plan',type:'plan',text:'Proposed tasks'}});
  f.emit('turn/completed',{turn:{id:'turn',items:[],status:'completed'}});
  const chunks=await result;
  assert.deepEqual(chunks.filter(x=>x.type==='block-end').map(x=>x.block.text),['Proposed tasks']);
  assert.equal(f.status().phase,'completed');assert.equal(f.status('controls').data.plan.current,'check');
  assert.equal(f.status().summary.agents,1);assert.match(JSON.stringify(f.status('activity').data.agents),/ok-child/);
  assert.doesNotMatch(JSON.stringify(f.status()),/ok-child/);
  const files=f.status('review').data.files;assert.equal(files.length,1);assert.equal(files[0].canUndo,false);
  assert.equal((await f.action('diff',{id:files[0].id})).rows.at(-1).text,'world');
  await assert.rejects(f.action('open',{id:files[0].id,path:'arbitrary'}),{code:'TURN_INVALID'});
  assert.equal(f.adapter.interactionBindingForThread('child'),null);
  const controls=f.status('controls');await f.action('compact',{token:controls.data.compactToken});
  assert.equal(f.status().summary.compact,'pending');
  f.emit('turn/started',{turnId:undefined,turn:{id:'compact'}});
  f.emit('item/completed',{turnId:'compact',item:{id:'comp',type:'contextCompaction'}});
  f.emit('turn/completed',{turnId:undefined,turn:{id:'compact',items:[],status:'completed'}});
  assert.equal(f.status().summary.compact,'completed');assert.equal(f.sent.length,1);
  assert.equal(f.status('review').data.files[0].id,files[0].id);
});

test('DSH admits next-step and queued texts together; no replay of prior user history',async t=>{
  const f=fixture(t);const messages=['history','first','second'].map(id=>({id,role:'user',source:{kind:'user'},content:[{type:'text',text:id}]}));
  f.session.append('user/message',messages[0]);f.session.append('turn/start',{turn:2});f.session.append('step/start',{turn:2,step:1});
  for(const m of messages.slice(1))f.session.append('user/message',m);
  const result=f.stream(messages);await f.started;
  f.emit('turn/completed',{turn:{id:'turn',items:[],status:'interrupted'}});await result;
  assert.equal(f.sent.length,1);assert.equal(f.sent[0][1].text,'first\nsecond');assert.equal(f.status().phase,'aborted');
});

test('workbench RPC is exact, local-owner only, no replay, native route passthrough or stale binding',async t=>{
  const f=fixture(t);const query={sessionId:'local',tab:'controls'};
  for(const headers of [{cookie:''},{origin:'https://untrusted.invalid'},{'sec-fetch-site':'cross-site'},{authorization:'Bearer wrong'}])assert.equal((await f.call('status',query,headers)).ok,false);
  const s=await f.call('status',query);assert.ok(s.ok);const stamp=s.value.stamp;
  const payload={sessionId:'local',stamp,op:'mode',args:{mode:'plan'},nonce:randomUUID()};
  assert.equal((await f.call('action',payload)).value.mode,'plan');
  assert.equal((await f.call('action',payload)).ok,false);
  for(const extra of [{op:'turn/start'},{threadId:'other'},{sessionId:'not-bound'},{args:{mode:'plan',pid:7}},{op:'__proto__'}]){
    assert.equal((await f.call('action',{...payload,nonce:randomUUID(),...extra})).ok,false);
  }
  f.adapter.bumpBindingEpoch('local');assert.equal((await f.call('action',{...payload,nonce:randomUUID()})).ok,false);
  assert.equal(f.status().summary.mode,'default');f.peer.principal.kind='other';assert.equal((await f.call('status',query)).ok,false);
  assert.deepEqual(f.calls,[]);f.off();assert.equal(f.handlers.size,0);f.bench.dispose();assert.equal(f.runtime.listenerCount('activity'),0);
});

test('stale asynchronous terminal work never consumes or rejects the next root turn',async t=>{
  const gate=Promise.withResolvers();let checked=false;
  const f=fixture(t,{activity:()=>({status:()=>({}),async action(scope){await gate.promise;scope.check();checked=true;}})});
  const request=f.action('activity.stop',{confirmed:true});
  const task=f.bench.begin('local');gate.resolve();await assert.rejects(request,{code:'TURN_STALE'});
  assert.equal(checked,false);task.finish('aborted');assert.equal(f.status().phase,'aborted');
});

test('file maintenance atomically claims idle and observes cancel; an untrusted agent cannot act',async t=>{
  let locked=false,ran=false;
  const f=fixture(t,{review:()=>({status:()=>({}),action:async scope=>{assert.ok(locked);scope.check();ran=true;return {token:'preview'};}})});
  f.agent.runMaintenance=async fn=>{locked=true;try{return await fn(new AbortController().signal);}finally{locked=false;}};
  f.agent.status='running';await assert.rejects(f.action('preview',{id:'test'}),{code:'REVIEW_UNAVAILABLE'});assert.equal(ran,false);
  f.agent.status='idle';assert.equal((await f.action('preview',{id:'test'})).token,'preview');assert.equal(locked,false);
  f.session.header.origin='subagent';assert.throws(()=>f.status(),{code:'TURN_UNAVAILABLE'});
});
