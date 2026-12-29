// Session-owned coordinator. Native thread/turn IDs never come from a browser
// action. Rebinding, a new turn or replacing the Agent invalidates every ticket.
import {randomUUID} from 'node:crypto';
import {isAbsolute} from 'node:path';
import {createTurnControls} from './turn-controls.mjs';
import {createTurnActivity} from './turn-activity.mjs';
import {createTurnReview} from './turn-review.mjs';

const operations = new Map([
  ...['mode','steer','queue','edit','remove','compact'].map(op=>[op,'controls']),
  ...['diff','review','open','preview','undo'].map(op=>[op,'review']),
  ...['activity.list','activity.stop','activity.child'].map(op=>[op,'activity']),
]);
const reads = new Set(['diff','open','activity.list','activity.child']);
const denied=(code='TURN_STALE')=>{throw Object.assign(new Error('Relay task is no longer available.'),{code});};
const requireCurrent=ok=>{if(!ok)denied();};
const noCheck=()=>{};

export function createWorkbench({ctx,adapter,runtime}, factories={}) {
  const services={ctx,adapter,runtime};
  const controls=(factories.controls??createTurnControls)(services);
  const review=(factories.review??createTurnReview)(services);
  const activity=(factories.activity??createTurnActivity)(services);
  const domains={controls,review,activity};
  const rows=new Map();const writers=new Map();
  let closed=false;
  function notify(target,hook,...args) {
    // Observers must never abort an otherwise healthy Codex stream.
    try {const result=target[hook]?.(...args);if(result?.catch)result.catch(()=>{});}catch { /* optional display */ }
  }
  function forget(id) {
    const row=rows.get(id);if(!row)return;
    rows.delete(id);row.life.abort();
    for(const unit of Object.values(domains))notify(unit,'forget',id);
  }
  function liveAgent(id) {
    const agent=adapter.agents.get(id);
    if(closed||!agent||ctx.agents.get(id)!==agent||!adapter.servesAgent(agent)||agent.session.header.origin==='subagent')denied('TURN_UNAVAILABLE');
    return agent;
  }
  function rowFor(id) {
    const agent=liveAgent(id);
    const threadId=adapter.threadFor(id),epoch=adapter.bindingEpochs.get(id)??0;
    const domain=adapter.currentStateDomain();
    let row=rows.get(id);
    if(row?.phase==='starting' && row.agent===agent && (row.threadId!==threadId || row.epoch!==epoch))denied('TURN_BUSY');
    if(row && (row.agent!==agent || row.domain!==domain || row.threadId!==threadId || row.epoch!==epoch)) {forget(id);row=null;}
    if(!row) {
      row={id,agent,domain,epoch,threadId,turnId:null,phase:'idle',stamp:randomUUID(),location:null,life:new AbortController()};
      rows.set(id,row);
    }
    return row;
  }
  function scopeOf(row,owner=noCheck) {
    const {id:sessionId,threadId,turnId,agent,location,stamp,epoch,domain}=row;
    const status=runtime.status();const cwd=agent.session.header.cwd;
    const check=()=>{
      owner();
      requireCurrent(!closed && !row.life.signal.aborted && rows.get(sessionId)===row && row.stamp===stamp && row.agent===ctx.agents.get(sessionId)
        && agent===adapter.agents.get(sessionId) && threadId===adapter.threadFor(sessionId) && !adapter.rebindStates.has(sessionId)
        && (adapter.bindingEpochs.get(sessionId)??0)===epoch && domain===adapter.currentStateDomain());
      adapter.assertBindingStateDomain(sessionId);
      const now=runtime.status();
      requireCurrent(now.state==='connected' && !now.selectionPending && !now.selectionFailed && now.changedAt===status.changedAt);
    };
    let sandbox;
    try { sandbox=ctx.get?.('sandboxPolicy')?.resolve({session:agent.session}); } catch { /* no undo without a policy */ }
    const writable=!!(cwd && isAbsolute(cwd) && sandbox && ['workspace-write','danger-full-access'].includes(sandbox.mode) && sandbox.sessionId===sessionId);
    return {sessionId,threadId,turnId,location,agent,cwd,active:row.phase==='active',distribution:status.runtime?.distribution,
      signal:row.life.signal,check,sandbox,writable,request:(...args)=>{check();return runtime.request(...args);}};
  }
  function available(id) {
    if(typeof id!=='string'||!id.trim()||id.length>256)denied('TURN_INVALID');
    if(!runtime.isNativeRuntime?.())denied('TURN_UNAVAILABLE');
    const row=rowFor(id);const scope=scopeOf(row);scope.check();return row;
  }
  function status(id,tab) {
    const row=available(id);const scope=scopeOf(row);
    const c=controls.status(scope),r=review.status(scope),a=activity.status(scope,tab==='activity');
    if(tab==='review'&&(!scope.writable||typeof scope.agent.runMaintenance!=='function'||scope.agent.status!=='idle'||!runtime.isReloadSafe?.())) {
      for(const file of r.files??[])file.canUndo=false;
    }
    const summary={mode:c.mode,compact:c.compact,done:c.plan?.done??0,total:c.plan?.total??0,current:c.plan?.current??null,
      files:r.total??0,added:r.added??0,deleted:r.deleted??0,count:a.count??0,running:a.running??0,failed:a.failed??0,agents:a.agentCount??0};
    return {sessionId:id,stamp:row.stamp,active:scope.active,phase:row.phase,summary,tab,
      data:tab==='controls'?c:tab==='review'?r:tab==='activity'?a:null};
  }
  async function action(id,stamp,op,args,owner=noCheck) {
    const section=operations.get(op);
    if(!section || !args || typeof args!=='object'||Array.isArray(args))denied('TURN_INVALID');
    const row=available(id);requireCurrent(stamp===row.stamp);
    if(section==='review') {
      const keys={diff:['id','workspace'],open:['id','line'],review:['id','reviewed'],preview:['id'],undo:['id','token','confirm']}[op];
      if(Object.keys(args).some(k=>!keys.includes(k)))denied('TURN_INVALID');
    }
    const scope=scopeOf(row,owner);scope.check();
    const read=reads.has(op);
    if(!read && (writers.has(id)||row.phase==='starting'||row.phase==='settling'||controls.isCompacting?.(id)))denied('TURN_BUSY');
    const maintenance=op==='undo'||op==='preview';
    if(maintenance && (!scope.writable || scope.active || scope.agent.status!=='idle'||typeof scope.agent.runMaintenance!=='function' || runtime.isReloadSafe?.()!==true))denied('REVIEW_UNAVAILABLE');
    if(op==='steer' && (!scope.active || !scope.turnId))denied();
    const guard={op,stamp};if(!read)writers.set(id,guard);
    let release;
    try {
      if(op==='undo'||op==='activity.stop'||op==='preview')release=runtime.acquireReloadLock('codex:workbench-'+op);
      scope.check();
      const value=maintenance ? await scope.agent.runMaintenance(async signal=>{
        scope.check();signal.throwIfAborted();
        const guarded={...scope,signal:AbortSignal.any([scope.signal,signal]),check(){scope.check();signal.throwIfAborted();}};
        return review.action(guarded,op,args);
      }) : await domains[section].action(scope,op,args);
      // Queued work may legitimately start its own turn before
      // DSH acknowledges the enqueue. Never auto-replay an ambiguous action.
      if(op==='queue')owner();else scope.check();
      return value??null;
    } finally {release?.();if(writers.get(id)===guard)writers.delete(id);}
  }
  function begin(sessionId) {
    if(closed)denied('TURN_UNAVAILABLE');
    // DSH has already claimed the user's input. Exclusive maintenance uses
    // runMaintenance; an overlapping terminal list is invalidated by stamp.
    const row=rowFor(sessionId);
    if(['starting','active','settling'].includes(row.phase))denied('TURN_BUSY');
    const mode=controls.beforeTurn(sessionId);
    row.phase='starting';row.stamp=randomUUID();row.turnId=null;
    let current;
    return {
      mode,
      bind(threadId,location){
        requireCurrent(rows.get(sessionId)===row && row.agent===liveAgent(sessionId) && threadId===adapter.threadFor(sessionId));
        Object.assign(row,{threadId,location,epoch:adapter.bindingEpochs.get(sessionId)??0,domain:adapter.currentStateDomain()});
        current=scopeOf(row);current.check();
        for(const unit of [review,activity])notify(unit,'beforeTurn',current);
      },
      started(turnId){
        if(rows.get(sessionId)!==row)return;
        Object.assign(row,{turnId,phase:'active',stamp:randomUUID()});current=scopeOf(row);
        for(const unit of Object.values(domains))notify(unit,'started',current);
      },
      event(message,child=false){
        if(!current || row.phase!=='active'||rows.get(sessionId)!==row)return;
        const p=message.params??{},thread=p.threadId??p.thread?.id;
        if(child) {
          if(thread===row.threadId || adapter.interactionBindingForThread(thread)?.rootThreadId!==row.threadId)return;
          notify(activity,'onEvent',current,message);return;
        }
        if(thread!==row.threadId || (p.turnId??p.turn?.id)!==row.turnId)return;
        for(const unit of Object.values(domains))notify(unit,'onEvent',current,message);
        if(message.method==='turn/completed')row.phase='settling';
      },
      finish(outcome){
        if(rows.get(sessionId)!==row)return;
        if(current && row.turnId) for(const unit of Object.values(domains))notify(unit,'afterTurn',current,outcome);
        row.phase=outcome==='completed'?'completed':outcome==='aborted'?'aborted':'failed';row.stamp=randomUUID();
      },
    };
  }
  // Manual compaction is a native maintenance Turn, not an assistant request.
  const unsubscribe=runtime.subscribeActivity?.(message=>{
    const id=message.params?.threadId??message.params?.thread?.id;
    if(!id || !['turn/started','turn/completed','thread/compacted','item/started','item/completed','error'].includes(message.method))return;
    for(const row of rows.values())if(row.threadId===id && controls.isCompacting?.(row.id)) {
      try{const scope=scopeOf(row);scope.check();notify(controls,'onEvent',scope,message);}catch{/* expired */}
    }
  });
  const reset=()=>{for(const id of [...rows.keys()])forget(id);};
  const off=runtime.subscribeReload?.(reset);
  return {begin,forget,status,action,dispose(){closed=true;unsubscribe?.();off?.();reset();for(const unit of Object.values(domains))notify(unit,'dispose');}};
}
