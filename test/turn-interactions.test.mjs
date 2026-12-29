import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {CodexSessionRuntime} from '../session-runtime.mjs';
import {handleCodexServerRequest} from '../codex-tools.js';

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

test('MCP simple typed form requires independent explicit send; URL, credential, invalid and skipped answers cannot grant',async()=>{
  const form={mode:'form',serverName:'mock',message:'Preferences',requestedSchema:{type:'object',required:['copies'],properties:{copies:{type:'integer',minimum:1,maximum:3},flag:{type:'boolean'}}}};
  const ask=(p,send=true,n='2')=>run('mcpServer/elicitation/request',p,{choose:q=>q.id==='flag'?['false']:q.intent&&send?[q.intent.approve]:[],text:q=>q.id==='copies'?n:undefined});
  const f=await ask(form);assert.equal(f.asks.length,2);assert.deepEqual(f.result,{action:'accept',content:{copies:2,flag:false},_meta:null});
  for(const g of [await ask(form,false),await ask(form,true,'100'),await ask({...form,mode:'url'}),await ask({...form,message:'Password'}),await ask({...form,mode:'openai/userVerification'})]){
    assert.notEqual(g.result.action,'accept');assert.equal(g.result.content,null);
  }
});
