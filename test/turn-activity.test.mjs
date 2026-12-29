import test from 'node:test';
import assert from 'node:assert/strict';
import { createTurnActivity } from '../turn-activity.mjs';

const command = (id, command='cat file', extra={}) => ({ type:'commandExecution', id, command, status:'inProgress', ...extra });
const terminal = { processId:'pty-17', itemId:'run', command:'test server', cwd:'/fake', osPid:31942 };
function fixture(runtime={}) {
  const scope = { sessionId:'S', threadId:'root', turnId:'turn', active:true, check(){} };
  const adapter = { bindingEpochs:new Map(), subagentBindings:new Map(), subagentBindingConflicts:new Set(),
    interactionBindingForThread(id) {
      if (this.subagentBindingConflicts.has(id) || !this.subagentBindings.has(id)) return null;
      return { sessionId:'S', rootThreadId:'root', requestThreadId:id };
    } };
  const bind = (id, parent='root') => adapter.subagentBindings.set(id,{sessionId:'S', rootThreadId:'root', parentThreadId:parent, epoch:0});
  const activity = createTurnActivity({adapter,runtime});
  const fire = (method, params) => activity.onEvent(scope,{method,params:{threadId:'root', turnId:'turn', ...params}});
  const item = (item, phase='completed', extra={}) => fire(`item/${phase}`,{item,...extra});
  const status = () => activity.status(scope);
  const rows = () => status().groups.flatMap(g => g.items);
  const action = (op,args) => activity.action(scope,`activity.${op}`,args);
  return { activity, scope, adapter, bind, fire, item, status, rows, action };
}

test('groups only consecutive related reads, searches and calls, keeping each original result', () => {
  const {item,status,activity,scope} = fixture();
  item(command('a')); item(command('b','head b',{exitCode:1,error:{message:'no access'}}));
  item({type:'agentMessage',id:'msg',text:'not exposed'});
  item(command('c','cat c'));
  item(command('d','rg foo .')); item(command('e','opaque',{commandActions:[{type:'search',query:'bar'}]}));
  item(command('f','opaque',{commandActions:[{type:'search'},{type:'read'}]}));
  for (const [id,tool] of [['g','ping'],['h','ping'],['i','other']]) item({type:'mcpToolCall',id,server:'A',tool});
  const dto = status();
  assert.deepEqual(dto.groups.map(g=>[g.kind,g.items.length]),[['read',2],['read',1],['search',2],['command',1],['tool',2],['tool',1]]);
  assert.equal(dto.groups[0].items[1].reason,'no access');
  assert.equal(dto.failed,1);
  assert.equal(dto.count,9);
  assert.equal(activity.status(scope,false).count,9);
  assert.deepEqual(activity.status(scope,false).groups,[]);
  assert.doesNotMatch(JSON.stringify(dto), /not exposed/);
});

test('joins early deltas with native item and process, preserves repeated lines, ignores stale and duplicate final events', () => {
  const {fire,item,rows,status} = fixture();
  const native = delta => fire('item/commandExecution/outputDelta',{itemId:'run',delta});
  const raw = delta => fire('item/codeModeShell/outputDelta',{processId:'pty-17',delta});
  raw('one\ntwo\n'); native('two\n'); native('three\n'); native('three\n');
  const cmd = command('run','run',{processId:'pty-17'});
  item(cmd,'started');
  assert.equal(status().running,1);
  assert.equal(rows()[0].output,'one\ntwo\nthree\nthree\n');
  item({...cmd,status:'completed',durationMs:132,aggregatedOutput:'three\n'});
  native('late'); raw('late');
  fire('turn/completed',{turn:{id:'turn',items:[cmd],status:'completed'}});
  item(command('evil'),'started',{turnId:'stale'});
  item(command('evil'),'started',{threadId:'stranger'});
  assert.equal(rows().length,1);
  assert.equal(rows()[0].elapsed,132);
  assert.equal(rows()[0].output,'one\ntwo\nthree\nthree\n');
  assert.equal(rows()[0].status,'completed');
});

test('bounded multilingual snapshots: newest tail survives, total under 300 KiB; no cross-turn or cross-binding reads', () => {
  const {scope,adapter,item,rows,status,activity} = fixture();
  const large = '联'.repeat(50000) + 'END';
  for (let i=0;i<130;i++) item(command(String(i),large,{error:{message:large},aggregatedOutput:large}));
  assert.equal(status().truncated,true);
  assert.equal(rows().length,96);
  assert.ok(rows().at(-1).output.endsWith('END'));
  assert.ok(rows().every(row=>row.truncated && row.output.length<=8192));
  assert.ok(Buffer.byteLength(JSON.stringify(status())) < 300 * 1024);
  assert.equal(activity.status({...scope,turnId:'next'}).count,0);
  assert.equal(activity.status({...scope,sessionId:'other'}).count,0);
  adapter.bindingEpochs.set('S',1);
  assert.equal(status().count,0);
  item(command('new')); activity.forget('S'); assert.equal(status().count,0);
  activity.dispose(); item(command('late')); assert.equal(status().count,0);
});

test('background stop needs current, unique, freshly re-listed item + PTY ownership and a one-shot confirmation', async () => {
  let list = [terminal, {...terminal,processId:'prior',itemId:'old'}];
  const calls = [];
  const {item,action} = fixture({
    listBackgroundTerminals: async id => { assert.equal(id,'root'); return list; },
    terminateBackgroundProcesses: async (...args)=>{ calls.push(args); },
  });
  assert.equal((await action('list')).terminals[0].canStop,false);
  item(command('run','test server',{processId:'pty-17'}),'started');
  const dto = await action('list');
  assert.doesNotMatch(JSON.stringify(dto), /pty-17|31942/);
  const [{key},old] = dto.terminals;
  assert.equal(dto.terminals[0].canStop,true); assert.equal(old.canStop,false);
  for (const args of [{key},{key,confirmed:1},{key,confirmed:true,pid:31942},{processId:'pty-17',confirmed:true}]) {
    await assert.rejects(action('stop',args),{code:'ACTIVITY_INVALID'});
  }
  const stop = key=>action('stop',{key,confirmed:true});
  for (const spoof of [old.key,'pty-17','31942']) await assert.rejects(stop(spoof),{code:'ACTIVITY_STALE'});
  list=[{...terminal,osPid:1234}];
  await assert.rejects(stop(key),{code:'ACTIVITY_STALE'});
  list=[terminal,terminal]; assert.ok((await action('list')).terminals.every(t=>!t.canStop));
  list=[terminal]; assert.equal(calls.length,0);
  const fresh = (await action('list')).terminals[0].key;
  assert.deepEqual(await stop(fresh), {stopped:true});
  await assert.rejects(stop(fresh),{code:'ACTIVITY_STALE'});
  assert.deepEqual(calls,[['root',['pty-17']]]);
});

test('stop checks scope again after asynchronous listing; native failure is not reported as success', async () => {
  let valid=true, count=0, stops=0;
  const {item,action,scope} = fixture({
    listBackgroundTerminals: async()=>{ if (++count===2) valid=false; return [terminal]; },
    terminateBackgroundProcesses: async()=>{ stops++; return {terminated:false}; },
  });
  scope.check=()=>valid;
  item(command('run','test server',{processId:'pty-17'}),'started');
  const stop=async()=>action('stop',{key:(await action('list')).terminals[0].key,confirmed:true});
  await assert.rejects(stop(),{code:'ACTIVITY_STALE'});
  assert.equal(stops,0); valid=true;
  await assert.rejects(stop(),{code:'ACTIVITY_STOP_FAILED'});
  assert.equal(stops,1);
});

test('uses trusted nested activity + collab records; unknown recipients never become children; expansion only reads a bounded page', async () => {
  const requests=[];
  const {scope,adapter,fire,item,bind,status,action} = fixture({request:async(method,params)=>{
    requests.push([method,params]);
    if (method==='thread/read') return {thread:{id:'C',parentThreadId:'root',agentNickname:'Robin'}};
    return {data:[{turnId:'C1',item:command('code','cat a',{status:'completed',aggregatedOutput:'safe'})},
      {turnId:'C1',item:{id:'secret',type:'reasoning',text:'hidden'}}],nextCursor:'opaque'};
  }});
  bind('C'); bind('G','C');
  const spawn = {type:'subAgentActivity',id:'start',kind:'started',agentPath:'root/check',agentThreadId:'C'};
  item(spawn);
  const child = {threadId:'C',turnId:'C1'};
  const collab = {type:'collabAgentToolCall',id:'spawn',senderThreadId:'C',status:'completed',tool:'spawnAgent',receiverThreadIds:['G'],agentsStates:{G:{status:'running'}}};
  item(collab,'completed',child);
  item({...collab,id:'wait',tool:'wait',receiverThreadIds:['G','foreign'],agentsStates:{G:{status:'errored',message:'compile failed'},foreign:{status:'running'}}},'completed',child);
  item(command('code','cat a',{aggregatedOutput:'child output'}),'completed',child);
  fire('turn/completed',{...child,turn:{id:'C1',status:'completed',items:[collab],durationMs:876}});
  const [c,g]=status().agents;
  assert.equal(status().agentCount,2);
  assert.equal(c.path,'root/check'); assert.equal(c.elapsed,876); assert.equal(c.status,'completed');
  assert.equal(g.parent,c.key); assert.equal(g.reason,'compile failed'); assert.equal(g.status,'failed');
  assert.match(JSON.stringify(c.groups),/child output/);
  assert.equal(status().count,0); assert.deepEqual(requests,[]);
  scope.active=false; adapter.subagentBindings.clear();
  await assert.rejects(action('child',{key:'G'}),{code:'ACTIVITY_STALE'});
  const page=await action('child',{key:c.key});
  assert.equal(page.truncated,true); assert.equal(page.name,'Robin');
  assert.equal(page.groups[0].items[0].output,'safe'); assert.doesNotMatch(JSON.stringify(page),/hidden/);
  assert.deepEqual(requests,[['thread/read',{threadId:'C',includeTurns:false}],['thread/items/list',{threadId:'C',limit:40,sortDirection:'desc'}]]);
  adapter.subagentBindingConflicts.add('C');
  assert.equal(status().agentCount,0);
  await assert.rejects(action('child',{key:c.key}),{code:'ACTIVITY_STALE'});
  assert.equal(requests.length,2);
});

test('rejects cross-thread, child-only and mismatched turn handles; drops a ticket when the owner is disposed', async () => {
  let list = [terminal];
  let pending;
  let stops=0;
  const {bind,item,action,activity}=fixture({listBackgroundTerminals:async()=>pending?.promise??list,terminateBackgroundProcesses:()=>{stops++;}});
  bind('child');
  item({type:'subAgentActivity',id:'spawn',agentThreadId:'child',agentPath:'root/demo',kind:'started'});
  const cmd = command('run','test server',{processId:'pty-17'});
  item(cmd,'started',{threadId:'child',turnId:'subturn'});
  assert.equal((await action('list')).terminals[0].canStop,false);
  item(cmd,'started');
  for (const foreign of [{threadId:'foreign'},{turnId:'previous'}]) {
    list=[{...terminal,...foreign}];
    assert.equal((await action('list')).terminals[0].canStop,false);
  }
  list=[terminal];
  const [{key}]=(await action('list')).terminals;
  pending=Promise.withResolvers();
  const stop=action('stop',{key,confirmed:true});
  await assert.rejects(action('stop',{key,confirmed:true}),{code:'ACTIVITY_STALE'});
  activity.dispose(); pending.resolve(list);
  await assert.rejects(stop,{code:'ACTIVITY_STALE'});
  assert.equal(stops,0);
});

test('rejects late child reads after a binding change and hides the retired snapshot', async () => {
  const pending=Promise.withResolvers();
  const {adapter,bind,item,status,action}=fixture({request:async method=>method==='thread/read'
    ? {thread:{id:'C',parentThreadId:'root'}} : pending.promise});
  bind('C');
  item({type:'subAgentActivity',id:'start',kind:'started',agentPath:'root/check',agentThreadId:'C'});
  const read=action('child',{key:status().agents[0].key});
  await new Promise(resolve=>setImmediate(resolve));
  adapter.bindingEpochs.set('S',1);
  pending.resolve({data:[{item:command('late'),turnId:'C1'}]});
  await assert.rejects(read,{code:'ACTIVITY_STALE'});
  assert.equal(status().agentCount,0);
});

test('refuses mismatched native child metadata before requesting any history', async () => {
  const methods=[];
  const {bind,item,status,action}=fixture({request:async method=>{methods.push(method);return {thread:{id:'C',parentThreadId:'different'}};}});
  bind('C');
  item({type:'subAgentActivity',id:'start',kind:'started',agentPath:'root/check',agentThreadId:'C'});
  await assert.rejects(action('child',{key:status().agents[0].key}),{code:'ACTIVITY_STALE'});
  assert.deepEqual(methods,['thread/read']);
});
