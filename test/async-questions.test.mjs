import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { setImmediate as tick } from 'node:timers/promises';
import { CodexDshAdapter } from '../codex-adapter.js';

const question = (id = 'item', patch = {}) => ({ type: 'agentMessage', id, delivery: 'async',
  phase: 'commentary', text: 'Choose destination', questions: [{ title: 'Where?', options: ['A (Recommended)', 'B'] }], ...patch });
const prompt = id => ({ id, role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: 'Start' }] });
const answer = (...choices) => ({ answers: choices.map((choice, i) => ({ id: `q${i+1}`, selected: [choice] })) });

function harness(t, options = {}) {
  const registry = new Map(), asks = [], logs = [], native = [], future = [], inputs = [];
  const ctx = {
    agents: { get: id => registry.get(id), turnBoundaryOf: session => ({ lastTurn: session.turn }) },
    userQuestions: { ask(request) {
      const waiting = Promise.withResolvers();
      asks.push({ ...request, ...waiting });
      // Deliberately ignore abort: no provider cooperation may be required.
      return waiting.promise;
    } },
    logger: { warn: (...args) => logs.push(args) },
  };
  const runtime = Object.assign(new EventEmitter(), {
    connection: { state: 'connected', changedAt: 1 }, status() { return this.connection; },
    isNativeRuntime: () => true, whenReady: async () => {}, listModels: () => [],
    hasSession: () => true, patchSession() {}, resumeSession: async () => {},
    getSession: id => ({ id, turns: [] }), createSession: async ({ cwd }) => ({ id: cwd }),
    async sendMessage(threadId, input) {
      inputs.push(input);
      const id = 'turn-' + inputs.length;
      options.early?.(runtime, threadId, id);
      return { id };
    },
    async request(method, fields) {
      native.push({method,fields});
      return options.steer ? options.steer(fields) : { turnId: fields.expectedTurnId };
    },
    interruptTurn: async () => {},
  });
  for (const name of ['Activity','Status','Notification','Reload']) {
    runtime['subscribe'+name] = fn => { runtime.on(name,fn);return () => runtime.off(name,fn); };
  }
  const adapter = new CodexDshAdapter({ runtime, questionContext: ctx });
  t.after(() => adapter.disposeInteractions());
  const start = async (id='s', messages=[prompt('fresh')]) => {
    if (!registry.has(id)) {
      const session = { id, turn: 0, header: { agentPreset:'relay-codex', cwd:'root-'+id }, events:[],
        append(type,data,opts) { this.events.push({type,data,opts}); } };
      const agent = { id, session, status:'running', followup: msg => { future.push({id,msg}); } };
      registry.set(id,agent);
      adapter.attachAgent(agent);
    }
    const agent=registry.get(id);
    agent.session.append('turn/start',{turn:++agent.session.turn});
    const abort = new AbortController();
    const done = Array.fromAsync(adapter.stream({sessionId:id,model:'test',messages,signal:abort.signal}));
    await tick();
    const threadId='root-'+id,turnId='turn-'+inputs.length;
    const emit = (method,params) => runtime.emit('Activity',{method,params:{threadId,turnId,...params}});
    return {agent,abort,done,threadId,turnId,emit,
      item:(item,extra={})=>emit('item/completed',{item,...extra}),
      finish:(items=[],status='completed')=>{emit('turn/completed',{turn:{id:turnId,items,status}});return done;},
    };
  };
  return {adapter,ctx,runtime,registry,asks,native,future,inputs,logs,start};
}

test('live async item opens one native card, steers once, records once and never replays the ACK as input', async t=>{
  const f=harness(t), s=await f.start(), q=question();
  s.emit('item/started',{item:q});s.item(q);s.item(q);await tick();
  assert.equal(f.asks.length,1);
  const card=f.asks[0];assert.equal(card.agent,s.agent);assert.equal(card.wait,undefined);
  assert.equal(card.questions[0].question,'Where?');assert.ok(!('detail' in card.questions[0]));
  assert.deepEqual(card.questions[0].options.map(o=>o.label),['A (Recommended)','B']);
  card.resolve(answer('A'));card.resolve(answer('B'));await tick();
  assert.equal(f.native.length,1);assert.equal(f.future.length,0);
  const {method,fields}=f.native[0];assert.equal(method,'turn/steer');
  assert.equal(fields.threadId,s.threadId);assert.equal(fields.expectedTurnId,s.turnId);
  assert.equal(fields.input[0].text,'A (Recommended)');
  const recorded=s.agent.session.events.filter(e=>e.type==='user/message');
  assert.equal(recorded.length,1);assert.equal(recorded[0].data.id,fields.clientUserMessageId);
  assert.deepEqual(recorded[0].opts,{surfaceOp:'append'});
  await s.finish([q]);assert.equal(f.asks.length,1);assert.equal(f.adapter.questions.turns.size,0);
  const next=await f.start('s',[prompt('other'),recorded[0].data]);
  assert.equal(f.inputs.at(-1).text,'Start');await next.finish();
});

const blog = [
  {title:'问题一：选择前端框架',options:['Next.js (Recommended)','Vue 3','原生 HTML']},
  {title:'问题二：选择视觉风格',options:['极简白色（推荐）','暗黑科技','复古杂志']},
  {title:'问题三：网站名称是什么？（可自由输入）',options:['自行填写']},
];
const fallback = questions => questions.map(q=>`${q.title}\n\n${q.options.map(label=>`- ${label}`).join('\n')}`).join('\n\n');

test('blog questionnaire: no shared Markdown or later prompts on page one; free entry and recommendations round trip',async t=>{
  const f=harness(t),s=await f.start();const item=question('blog',{text:fallback(blog),questions:blog});
  s.item(item);await tick();assert.equal(f.asks.length,1);
  const card=f.asks[0];assert.equal(card.questions.length,3);
  for(const [i,q] of card.questions.entries()){
    assert.equal(q.question,blog[i].title);assert.ok(!('detail' in q));
    assert.deepEqual(q.options.map(o=>o.label),i===2?[]:blog[i].options);
  }
  card.resolve({answers:[{id:'q1',selected:['Next.js']},{id:'q2',selected:['极简白色']},{id:'q3',selected:[],custom:'我的博客'}]});
  await tick();const chunks=await s.finish([item]);
  assert.equal(f.asks.length,1);assert.equal(f.native.length,1);
  assert.equal(f.native[0].fields.input[0].text,'1. Next.js (Recommended)\n2. 极简白色（推荐）\n3. 我的博客');
  assert.doesNotMatch(JSON.stringify(chunks),/Next\.js|Vue 3|复古杂志|自行填写/);
});

test('single fruit card never repeats the answer list; user can reply after independent output completes',async t=>{
  const f=harness(t),s=await f.start();const questions=[{title:'请选择一个水果',options:['苹果（推荐）','香蕉','西瓜']}];
  const text=fallback(questions).replaceAll('- ','• ').replaceAll('\n','\r\n');
  const item=question('fruit',{questions,text});
  s.emit('item/started',{item:{...item,text:''}});
  for(const part of [text.slice(0,8),text.slice(8)])s.emit('item/agentMessage/delta',{itemId:item.id,delta:part});
  s.item(item);s.item(item);s.item({type:'agentMessage',id:'answer',phase:'final_answer',text:'Python、JavaScript'});
  const chunks=await s.finish([item]);await tick();assert.equal(f.asks.length,1);
  assert.equal(f.asks[0].questions[0].detail,undefined);
  const stream=chunks.filter(c=>c.type==='text-delta').map(c=>c.text).join('');
  assert.doesNotMatch(stream,/香蕉|西瓜/);assert.equal(stream.match(/Python/g)?.length,1);
  f.asks[0].resolve(answer('香蕉'));await tick();assert.equal(f.native.length,0);
  assert.deepEqual(f.future.map(x=>x.msg.content[0].text),['香蕉']);
});

test('unrelated prose stays in chat once, never in a card; real single choices stay selectable',async t=>{
  const f=harness(t),s=await f.start();const text='The server uses UTF-8.\n- Keep this line.';
  const item=question('extra',{text,questions:[{title:'Mode?',options:['自行填写']}]});
  s.item(item);const chunks=await s.finish([item]);await tick();
  assert.equal(f.asks[0].questions[0].detail,undefined);
  assert.equal(f.asks[0].questions[0].options[0].label,'自行填写');
  assert.deepEqual(chunks.filter(c=>c.type==='block-end').map(c=>c.block.text),[text]);
});

test('keep longer lists, numbered literal labels, code examples and incomplete async output intact',async t=>{
  const f=harness(t),s=await f.start();
  const samples=['Mode?\n- A\n- B\n- C','Mode?\n- A\n- B\n  extra context','```\nMode?\n- A\n- B\n```','Mode?\n- A\n- B'];
  for(const [i,text] of samples.entries())s.item(question('q'+i,{text,questions:[{title:'Mode?',options:i===3?['1. A','B']:['A','B']}]}));
  s.emit('item/started',{item:question('waiting')});
  s.emit('item/agentMessage/delta',{itemId:'waiting',delta:'Incomplete but useful.'});
  const chunks=await s.finish();
  assert.deepEqual(chunks.filter(c=>c.type==='block-end').map(c=>c.block.text),[...samples,'Incomplete but useful.']);
});

test('pagination beyond the first three questions never distributes shared text into any batch',async t=>{
  const f=harness(t),s=await f.start();
  const questions=[...blog,{title:'还需要评论吗？',options:['是','否']}];
  const item=question('four',{text:fallback(questions),questions});
  s.item(item);await tick();f.asks[0].resolve({answers:f.asks[0].questions.map(q=>({id:q.id,selected:[]}))});await tick();
  assert.deepEqual(f.asks.map(a=>a.questions.length),[3,1]);
  assert.ok(f.asks.flatMap(a=>a.questions).every(q=>!('detail' in q)));
  assert.equal(f.asks[1].questions[0].question,'还需要评论吗？');
  f.asks[1].resolve({answers:[{id:'q4',selected:['否']}]});await tick();await s.finish([item]);
  assert.equal(f.native.length,1);assert.equal(f.asks.length,2);
});

test('terminal-only questions and redundant snapshots keep one card after a clean finish; one normal DSH reply',async t=>{
  const f=harness(t),s=await f.start();
  const q=question('only',{text:'',questions:[{title:'Name?',options:null},{title:'Pick',options:['A','B']}]});
  const chunks=await s.finish([q,q]);await tick();
  assert.equal(chunks.at(-1).reason.kind,'stop');assert.ok(chunks.some(c=>c.block?.text?.includes('Name?')));
  assert.equal(f.asks.length,1);assert.equal(f.asks[0].signal.aborted,false);
  f.asks[0].resolve({answers:[{id:'q1',selected:[],custom:'Example'},{id:'q2',selected:[]}]});await tick();
  assert.equal(f.native.length,0);assert.equal(f.future.length,1);
  assert.equal(f.future[0].msg.source.kind,'user');assert.equal(f.future[0].msg.role,'user');
  assert.match(f.future[0].msg.content[0].text,/Example[\s\S]*skipped/);assert.equal(f.adapter.questions.turns.size,0);
});

test('steering acknowledgement racing completion is drained once; no retry on a bad or missing ack',async t=>{
  for(const outcome of ['ok','mismatch','error']) {
    const pending=Promise.withResolvers(); const f=harness(t,{steer:()=>pending.promise});const s=await f.start();
    s.item(question());await tick();f.asks[0].resolve(answer('B'));await tick();assert.equal(f.native.length,1);
    const result=s.finish();await tick();
    if(outcome==='error')pending.reject(Error('SENSITIVE'));else pending.resolve({turnId:outcome==='ok'?s.turnId:'other'});
    await result;await tick();assert.equal(f.future.length,0);assert.equal(f.native.length,1);
    assert.equal(s.agent.session.events.filter(e=>e.type==='user/message').length,outcome==='ok'?1:0);
    assert.equal(f.adapter.statusForSession('s')?.questionIssue,outcome==='ok'?undefined:'unconfirmed');
    assert.equal(f.adapter.statusForSession('unrelated'),null);
    assert.doesNotMatch(JSON.stringify(f.logs),/SENSITIVE/);
  }
});

test('ordinary prose, async notices, child/foreign items, invalid data and secret or approval fields never prompt',async t=>{
  const f=harness(t),s=await f.start();
  for(const [i,patch] of [ {delivery:null},{questions:null},{questions:[]},{isSecret:true},{intent:{kind:'approval'}},
    {questions:[{title:'s',isSecret:true}]},{questions:[{title:'invalid',options:[{label:'bad'}]}]},
    {questions:[{title:''}]},{text:'A or B?',questions:undefined} ].entries())s.item(question('m'+i,patch));
  s.item(question('other'),{turnId:'stale'});s.item(question('child'),{threadId:'child'});
  s.item(question('absent'),{turnId:undefined});s.item(question('empty'),{turnId:''});
  s.item(question('control',{questions:[{title:'Prompt',options:['A\n2. unsafe']}]}));
  const chunks=await s.finish();assert.ok(chunks.some(c=>c.block?.text==='A or B?'));
  assert.equal(f.asks.length+f.native.length+f.future.length,0);
});

test('independent sessions can answer out of order, even with identical native item IDs',async t=>{
  const f=harness(t),a=await f.start('a'),b=await f.start('b');a.item(question());b.item(question());await tick();
  assert.equal(f.asks.length,2);const find=id=>f.asks.find(c=>c.agent.id===id);
  find('b').resolve(answer('B'));await tick();await a.finish();find('a').resolve(answer('A'));await tick();
  assert.deepEqual(f.native.map(e=>e.fields.threadId),['root-b']);assert.deepEqual(f.future.map(e=>e.id),['a']);
  await b.finish();
});

test('cards serialize with synchronous questions and release promptly even when a provider ignores abort',async t=>{
  const f=harness(t),s=await f.start();s.item(question());s.item(question('second'));await tick();
  assert.equal(f.asks.length,1);const ctrl=new AbortController();
  const sync=f.adapter.askRelayQuestions({sessionId:s.agent.id,agent:s.agent,signal:ctrl.signal,questions:[{id:'rpc',question:'Next?'}]});
  ctrl.abort();await assert.rejects(sync);assert.equal(f.asks.length,1);
  f.asks[0].reject(Object.assign(Error(),{code:'ASK_CANCELLED'}));await tick();assert.equal(f.asks.length,2);
  f.asks[1].resolve({answers:[{id:'q1',selected:[]}]});await tick();await s.finish();
  assert.equal(f.logs.length+f.native.length+f.future.length,0);
});

test('a clean terminal event arriving before turn/start ACK cannot cause a stale steer',async t=>{
  const f=harness(t,{early(runtime,threadId,id){
    runtime.emit('Activity',{method:'item/completed',params:{threadId,turnId:id,item:question()}});
    runtime.emit('Activity',{method:'turn/completed',params:{threadId,turn:{id,status:'completed',items:[question()]}}});
  }});const s=await f.start();await s.done;assert.equal(f.asks.length,1);f.asks[0].resolve(answer('B'));await tick();
  assert.equal(f.future.length,1);assert.equal(f.native.length,0);
});

test('terminal snapshots enrich an earlier text-only item; pending answers are sent as one follow-up',async t=>{
  const f=harness(t),s=await f.start();
  s.item(question('one',{delivery:null,questions:null}));
  await s.finish([question('one'),question('two')]);await tick();
  assert.equal(f.asks.length,1);f.asks[0].resolve(answer('B'));await tick();
  assert.equal(f.future.length,0);assert.equal(f.asks.length,2);
  f.asks[1].resolve(answer('A'));await tick();
  assert.equal(f.future.length,1);assert.equal(f.future[0].msg.content[0].text,'B\n\nA (Recommended)');
  assert.equal(f.native.length,0);
});

test('late replies cannot enter a different provider, DSH turn or native thread',async t=>{
  for (const reason of ['provider','turn','thread']) {
    const f=harness(t),s=await f.start();await s.finish([question()]);await tick();
    if(reason==='provider') s.agent.model={current:()=>({provider:'foreign'})};
    if(reason==='turn') s.agent.session.turn++;
    if(reason==='thread') f.adapter.links.set('s','unrelated');
    f.asks[0].resolve(answer('B'));await tick();assert.equal(f.native.length+f.future.length,0);
  }
});

test('no provider, malformed reply and explicit dismissal never auto-submit or leak details',async t=>{
  for (const code of ['NO_PROVIDER','malformed','ASK_CANCELLED']) {
    const f=harness(t),s=await f.start();await s.finish([question()]);await tick();
    if(code==='malformed') f.asks[0].resolve(answer('SENSITIVE'));
    else f.asks[0].reject(Object.assign(Error('SENSITIVE'),{code}));
    await tick();assert.equal(f.native.length+f.future.length,0);
    assert.equal(f.adapter.statusForSession('s')?.questionIssue,code==='ASK_CANCELLED'?undefined:'unavailable');
    assert.doesNotMatch(JSON.stringify([f.logs,f.adapter.statusForSession('s')]),/SENSITIVE/);
  }
});

for (const reason of ['cancel','failed','interrupted','detach','rebind','account','login','thread-closed','superseded','disconnect','reload','preset','replacement','dispose','next-turn','expiry']) {
  test('no leaked ask or late dispatch: '+reason,async t=>{
    const f=harness(t),s=await f.start();s.item(question());await tick();const card=f.asks[0];
    if(reason==='expiry')t.mock.timers.enable({apis:['setTimeout']});
    if(reason==='cancel') { s.abort.abort();await s.done; }
    else if(reason==='failed'||reason==='interrupted') await s.finish([],reason);
    else if(reason==='next-turn'||reason==='expiry') {
      await s.finish();
      if(reason==='next-turn') { const n=await f.start();await n.finish(); }
      else t.mock.timers.tick(15*60_000+1);
    } else {
      if(reason==='detach') f.adapter.detachAgent(s.agent.id);
      if(reason==='rebind') f.adapter.bumpBindingEpoch(s.agent.id);
      if(reason==='account') f.runtime.emit('Notification',{method:'account/updated'});
      if(reason==='login') f.runtime.emit('Notification',{method:'account/login/completed'});
      if(reason==='thread-closed') f.runtime.emit('Notification',{method:'thread/closed',params:{threadId:s.threadId}});
      if(reason==='superseded') f.runtime.emit('Notification',{method:'turn/started',params:{threadId:s.threadId,turn:{id:'different'}}});
      if(reason==='disconnect') f.runtime.emit('Status',{state:'unavailable'});
      if(reason==='reload') f.runtime.emit('Reload');
      if(reason==='preset') f.adapter.attachAgent(s.agent,'standard');
      if(reason==='replacement') f.adapter.attachAgent({...s.agent});
      if(reason==='dispose') f.adapter.disposeInteractions();
      await s.finish();
    }
    assert.ok(card.signal.aborted);card.resolve(answer('B'));await tick();
    assert.equal(f.native.length+f.future.length,0);assert.equal(f.adapter.questions.turns.size,0);
  });
}
