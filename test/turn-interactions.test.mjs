import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {CodexSessionRuntime} from '../session-runtime.mjs';
import {handleCodexServerRequest} from '../codex-tools.js';
import {askCodexQuestions,askMcpForm} from '../turn-interactions.mjs';

async function run(method,params={},options={}) {
  const client=new EventEmitter();const replies=[],rejected=[],asks=[],approvals=[];
  client.respond=(id,result)=>replies.push(result);client.respondError=(id,code,msg)=>rejected.push(msg);
  const runtime=new CodexSessionRuntime({client});
  runtime.sessions.set('thread',{id:'thread',turns:[{id:'turn',items:[{type:'fileChange',id:'edit',changes:[{kind:{type:'update'},path:'docs.txt',diff:'@@ -1 +1 @@\n-before\n+after'}]}]}]});
  const request={id:1,method,params:{threadId:'thread',turnId:'turn',itemId:'edit',...params}};
  const agent={id:'session'};const signal=new AbortController();
  const adapter={captureRequestOwnership:()=>({}),assertRequestOwnership:()=>{if(options.stale)throw Error('Stale');},dshSessionForInteractionThread:()=>agent.id,signalForInteractionThread:()=>signal.signal};
  const ctx={agents:{get:()=>agent},approval:{async request(req){approvals.push(req);if(options.abort)signal.abort();return options.outcome;}},userQuestions:{async ask({questions}){asks.push(questions);return {answers:questions.map(q=>({id:q.id,selected:options.choose?.(q)??[],custom:options.text?.(q)}))};}}};
  runtime.handleServerRequest(request);await handleCodexServerRequest(ctx,{runtime,adapter,request});
  assert.equal(replies.length+rejected.length,1);assert.equal(runtime.pendingRequests.size,0);
  return {replies,rejected,asks,approvals,result:replies[0]};
}

test('DSH approval receives exact native edit, network and permission context; only allowed-once grants',async()=>{
  for(const outcome of ['allowed-once','rejected','unavailable','cancelled','allow-always']){
    const f=await run('item/fileChange/requestApproval',{reason:'extra access'}, {outcome});
    assert.equal(f.approvals.length,1);assert.match(f.approvals[0].reason,/docs\.txt[\s\S]+-before\n\+after/);
    assert.equal(f.result.decision,outcome==='allowed-once'?'accept':outcome==='cancelled'?'cancel':'decline');
    const permissions={fileSystem:{write:['/workspace']},network:{enabled:true}};
    const request=await run('item/permissions/requestApproval',{cwd:'/workspace',permissions},{outcome});
    assert.match(request.approvals[0].reason,/fileSystem[\s\S]+network/);
    assert.deepEqual(request.result,{permissions:outcome==='allowed-once'?permissions:{},scope:'turn'});
  }
  const c=await run('item/commandExecution/requestApproval',{networkApprovalContext:{host:'example.invalid'},cwd:'/work',command:'test token=PRIVATE'},{outcome:'rejected'});
  assert.match(c.approvals[0].reason,/Network[\s\S]+example.invalid/);assert.doesNotMatch(c.approvals[0].reason,/PRIVATE/);
});

test('no persistent approval substitution, late approval rejected, legacy Codex decisions use their actual vocabulary',async()=>{
  const denied=await run('item/commandExecution/requestApproval',{availableDecisions:['acceptForSession','decline']},{outcome:'allowed-once'});
  assert.equal(denied.approvals.length,0);assert.equal(denied.result.decision,'decline');
  for(const late of [{abort:true},{stale:true}])assert.equal((await run('item/permissions/requestApproval',{permissions:{network:{enabled:true}}},{...late,outcome:'allowed-once'})).replies.length,0);
  assert.equal((await run('execCommandApproval',{}, {outcome:'allowed-once'})).result.decision,'approved');
  assert.ok((await run('applyPatchApproval',{}, {outcome:'unavailable'})).result.decision.denied);
});

test('native questions retain all choices and batches; skipped empty answers stay empty, secrets never prompt',async()=>{
  const questions=Array.from({length:5},(_,i)=>({id:'q'+i,question:'question',options:['a','b','c','d']}));
  const f=await run('item/tool/requestUserInput',{questions},{choose:q=>q.id==='q3'?['d']:[],text:q=>q.id==='q4'?'optional':undefined});
  assert.deepEqual(f.asks.map(x=>x.length),[3,2]);assert.equal(f.asks[1][0].options.length,4);
  assert.deepEqual(f.result.answers.q1.answers,[]);assert.deepEqual(f.result.answers.q3.answers,['d']);assert.deepEqual(f.result.answers.q4.answers,['optional']);
  questions[4].isSecret=true;const g=await run('item/tool/requestUserInput',{questions});assert.equal(g.asks.length,0);assert.equal(g.replies.length,0);
});

test('DSH rc.2 stripped recommendations resolve to the offered Codex labels, exact labels win',async()=>{
  const questions=[
    {id:'en',question:'Mode?',options:[{label:'Fast (Recommended)',description:'Less time'},'Manual']},
    {id:'zh',question:'版本？',options:['稳定版（推荐）','测试版']},
    {id:'exact',question:'Mode?',options:['Fast (Recommended)','Fast'],multiSelect:true},
    {id:'other',question:'Which?',options:['One （RECOMMENDED）  ','Two(推荐)'],multiSelect:true},
  ];
  const selected={en:['Fast'],zh:['稳定版'],exact:['Fast','Fast (Recommended)'],other:['Two','One']};
  const f=await run('item/tool/requestUserInput',{questions},{choose:q=>selected[q.id]});
  assert.deepEqual(f.asks.map(batch=>batch.length),[3,1]);
  assert.deepEqual(f.asks[0][0].options[0],questions[0].options[0]);
  assert.deepEqual(f.result,{answers:{
    en:{answers:['Fast (Recommended)']},zh:{answers:['稳定版（推荐）']},
    exact:{answers:selected.exact},other:{answers:['Two(推荐)','One （RECOMMENDED）  ']},
  }});
});

test('skip never takes a default, custom stays literal, and async detail is bounded',async()=>{
  const input=[
    {id:'skip',question:'Skip?',options:['Yes (Recommended)'],detail:'Info\x00\u202e\n'+'x'.repeat(5000)},
    {id:'text',question:'Other?',options:null},
    {id:'both',question:'Many?',multiSelect:true,options:['Yes (Recommended)']},
    {id:'custom',question:'Other?',options:['Yes (Recommended)']},
  ];
  const result=await askCodexQuestions(input,async batch=>{
    if(batch[0].id==='custom')return {answers:[{id:'custom',selected:[],custom:'Yes'}]};
    assert.equal(batch[0].detail,'Info\n'+'x'.repeat(4091));
    assert.ok(!('detail' in batch[1]));
    return {answers:[{id:'both',selected:['Yes'],custom:'Extra'},
      {id:'text',selected:[],custom:'Some text'}, {id:'skip',selected:[],custom:'  '}]};
  });
  assert.deepEqual(result,{skip:[],text:['Some text'],both:['Yes (Recommended)','Extra'],custom:['Yes']});
});

test('invalid selections, ambiguous aliases, and missing or mismatched answers fail closed',async()=>{
  const q={id:'q',question:'Pick?',options:['Same (Recommended)','Same（推荐）','Another (Recommended)']};
  const answer=(selected,custom)=>({id:'q',selected,custom});
  for(const a of [answer(['Same']),answer(['another']),answer([' Another']),answer(['Other']),
    answer(['Another'],'also'),answer([1]),answer('Another'),answer([],42),null,{id:'wrong',selected:[]}]){
    await assert.rejects(askCodexQuestions([q],async()=>({answers:[a]})),/Unsupported/);
  }
  const multi={...q,multiSelect:true};
  await assert.rejects(askCodexQuestions([multi],async()=>({answers:[answer(['Another','Another (Recommended)'])]})),/Unsupported/);
  const input=[q,{...q,id:'q2'}];
  for(const reply of [undefined,{},'yes',{answers:[]},{answers:[answer([]),answer([])]}]){
    await assert.rejects(askCodexQuestions(input,async()=>reply),/Unsupported/);
  }
  assert.deepEqual(await askCodexQuestions([q],async()=>({answers:[answer(['Same（推荐）'])]})),{q:['Same（推荐）']});
});

test('malformed IDs and secret questions reject before the first of multiple batches',async()=>{
  const input=['q1','q2','q3'].map(id=>({id,question:'Question'}));
  let asked=0;
  for(const id of ['q1',null,1,'',' ','\tq','id\nq','a\x00b','q\u202e','x'.repeat(161),'__proto__','constructor','prototype','secret']){
    await assert.rejects(askCodexQuestions([...input,{id,question:'Last?',isSecret:id==='secret'}],async()=>{asked++;}),/Unsupported/);
  }
  assert.equal(asked,0);
});

test('later provider cancellation propagates unchanged and stops remaining batches',async()=>{
  const input=Array.from({length:7},(_,i)=>({id:`q${i}`,question:'Q?'}));
  for(const code of ['ASK_CANCELLED','ASK_ABORTED','NO_PROVIDER']){
    const failure=Object.assign(Error(code),{code});let calls=0;
    await assert.rejects(askCodexQuestions(input,async batch=>{
      if(++calls===2)throw failure;
      return {answers:batch.map(({id})=>({id,selected:[],custom:'first'}))};
    }),error=>error===failure);
    assert.equal(calls,2);
  }
});

test('MCP enums still require exact labels, not shortened recommendation aliases',async()=>{
  const form={mode:'form',serverName:'mock',message:'Mode?',requestedSchema:{type:'object',properties:{mode:{type:'string',enum:['Fast (Recommended)']}}}};
  let asks=0;
  const result=await askMcpForm(form,async()=>{asks++;return {answers:[{id:'mode',selected:['Fast']}]};});
  assert.equal(asks,1);assert.deepEqual(result,{action:'cancel'});
});

test('MCP simple typed form requires independent explicit send; URL, credential, invalid and skipped answers cannot grant',async()=>{
  const form={mode:'form',serverName:'mock',message:'Preferences',requestedSchema:{type:'object',required:['copies'],properties:{copies:{type:'integer',minimum:1,maximum:3},flag:{type:'boolean'}}}};
  const ask=(p,send=true,n='2')=>run('mcpServer/elicitation/request',p,{choose:q=>q.id==='flag'?['false']:q.intent&&send?[q.intent.approve]:[],text:q=>q.id==='copies'?n:undefined});
  const f=await ask(form);assert.equal(f.asks.length,2);assert.deepEqual(f.result,{action:'accept',content:{copies:2,flag:false},_meta:null});
  for(const g of [await ask(form,false),await ask(form,true,'100'),await ask({...form,mode:'url'}),await ask({...form,message:'Password'}),await ask({...form,mode:'openai/userVerification'})]){
    assert.notEqual(g.result.action,'accept');assert.equal(g.result.content,null);
  }
});
