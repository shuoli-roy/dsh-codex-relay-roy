import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { CodexSessionRuntime } from '../session-runtime.mjs';
import { CodexRuntimeController } from '../plugin.mjs';
import { CodexCliSettings } from '../codex-cli-settings.mjs';
import { resolveWslLaunch } from '../wsl-runtime.mjs';
import { RELAY_CODEX_APP_SERVER_ARGS } from '../app-server-client.mjs';
import { refreshNativeCatalog } from '../codex-catalog-refresh.mjs';
import './native-peer-mocks.mjs';
const { CodexDshAdapter } = await import('../codex-adapter.js');

const me = { account: { type:'chatgpt', email:'example@example.invalid', planType:'example' }, userId:'alice', workspaceRouting: { chatgptAccountId:'workspace-a' } };
const efforts = ['low','medium','high','xhigh','max','ultra','persistent'];
const astra = { id:'gpt-6.3-astra', displayName:'GPT-6.3-Astra', hidden:false, defaultReasoningEffort:'medium',
  supportedReasoningEfforts:efforts.map(reasoningEffort => ({reasoningEffort})) };
const old = { id:'old', supportedReasoningEfforts:['high','low'], defaultReasoningEffort:'low' };
const launch = await resolveWslLaunch({ wslDistribution:'Ubuntu' }, { platform:'win32',env:{},run:async (_,args) => {
  const stdout = args.includes('--list') ? 'Ubuntu\n' : args.includes('--version') ? 'codex-cli 0.177.1' : args.includes('--help') ? 'codex app-server'
    : '/mock\0/mock/bin/codex\0/mock\0/mock/.codex\0';
  return {stdout};
} });

function mock(t, options = {}) {
  const client = new EventEmitter(); const events = [], updates = [];
  const log = (role,method,params) => {
    if (method === 'account/read') assert.deepEqual(params, {refreshToken:false});
    if (method === 'model/list') assert.deepEqual(params,{cursor:params.cursor,limit:50,includeHidden:false});
    events.push(`${role}:${method}`);
  };
  client.isWsl=true; client.launch=launch; client.appServerArgs=RELAY_CODEX_APP_SERVER_ARGS;
  client.close=async()=>{};
  client.request=async (method,params) => {
    log('resident',method,params);
    if (method==='account/read') return me;
    if (method==='config/read') return {config:{model:'old',model_reasoning_effort:'high'}};
    assert.equal(method,'model/list'); return {data:[old]};
  };
  let stamps=0, checks=0;
  const reader={
    start:async()=>{ events.push('helper:start'); await options.start?.(); },
    close:async()=>{ events.push('helper:close'); },
    request:async(method,params)=>{
      log('helper',method,params);
      if (method==='account/read') return options.account?.(++checks) ?? me;
      assert.equal(method,'model/list');
      if (options.page) return options.page(params);
      return params.cursor === null ? {data:[astra,{id:'hidden',hidden:true}],nextCursor:'next'} : {data:[astra,old],nextCursor:null};
    },
  };
  const refreshPicker=(...args)=>refreshNativeCatalog(...args, {
    createReader(value){ assert.equal(value, launch); return reader; },
    wait:async()=>{},stamp:async path=>{assert.equal(path,'\\\\wsl.localhost\\Ubuntu\\mock\\.codex\\models_cache.json');return options.stale || !stamps++ ? 1n : 2n},
  });
  const runtime=new CodexSessionRuntime({client,refreshPicker});runtime.models=[old];runtime.connectionStatus={state:'connected',changedAt:1};
  const controller=new CodexRuntimeController(); controller.current={command:'wsl',client,runtime};controller.desiredCommand='wsl';controller.started=true;
  controller.onReload=({models})=>updates.push(models.map(m=>m.id));
  const settings=new CodexCliSettings({runtime:{isNativeRuntime:()=>true,request:client.request, status:()=>runtime.connectionStatus,
    settingsFence:()=>controller.settingsFence(), listModels:()=>controller.listModels(),refreshModels:()=>controller.refreshModels()}});
  t.after(()=>controller.close());
  return {client,runtime,controller,events,updates,settings};
}

test('explicit native refresh replaces stale resident picker with visible paginated same-account helper rows once',async t=>{
  const f=mock(t);const result=await f.settings.refreshModels();
  assert.deepEqual(result.catalog,{state:'ready',count:2,refresh:'native-updated'});
  assert.deepEqual(result.models.map(m=>m.id),[astra.id,'old']);assert.deepEqual(result.models[0].reasoningEfforts,efforts);
  assert.equal(result.models[0].name,'GPT-6.3 Astra');assert.equal(result.config.model,'old');
  assert.deepEqual(f.updates,[[astra.id,'old']]);
  assert.deepEqual(f.events,['resident:account/read','helper:start','helper:account/read','helper:model/list','helper:model/list',
    'helper:account/read','helper:close','resident:account/read','resident:config/read']);
  assert.equal(f.controller.reloadLocks.size,0);
});

test('a cache stamp that did not advance or an unavailable helper cannot masquerade as an online update',async t=>{
  for (const opts of [{stale:true},{start:async()=>{throw Error('unsupported')}}]) {
    const f=mock(t,opts);const result=await f.settings.refreshModels();assert.equal(result.catalog.refresh,'native-cache');
    assert.deepEqual(result.models.map(m=>m.id),['old']);assert.ok(f.events.includes('helper:close'));
  }
});

test('automatic, active-turn, custom-launch, API-key and unverified contexts never start helpers',async t=>{
  for (const reason of ['automatic','busy','custom','apiKey','unverified']) {
    const f=mock(t);
    if(reason==='busy') f.runtime.upsertThread({id:'synthetic',turns:[{id:'turn',status:'inProgress',items:[]}]},{});
    if(reason==='custom') f.client.appServerArgs=['custom'];
    if(reason==='apiKey') f.client.request=async method=>method==='account/read'?{account:{type:'apiKey'}}:{data:[old]};
    if(reason==='unverified') f.client.launch={...launch,verifiedNetworkRuntime:{}};
    await f.runtime.refreshModels(()=>{}, {automatic:reason==='automatic'});
    assert.ok(!f.events.some(msg=>msg.startsWith('helper:')),reason);
  }
});

test('helper and resident account, workspace, user and selection changes fence all pages and dispose the helper',async t=>{
  for(const overrides of [{userId:'other'},{workspaceRouting:{chatgptAccountId:'another'}},{account:{type:'apiKey'}}]) {
    const f=mock(t,{account:n=>n===2?{...me,...overrides}:me});
    await assert.rejects(f.settings.refreshModels(),{code:'CODEX_CLI_MODELS_STALE'});
    assert.deepEqual(f.updates,[]);assert.equal(f.events.at(-1),'helper:close');assert.equal(f.runtime.models[0].id,'old');
  }
  const f=mock(t,{page:()=>{f.controller.desiredCommand='other';return {data:[astra]}}});
  await assert.rejects(f.settings.refreshModels(),{code:'CODEX_CLI_RUNTIME_CHANGED'});
  assert.deepEqual(f.updates,[]);assert.equal(f.events.at(-1),'helper:close');
});

test('manual catalog is mutually exclusive with native login and upgrades but does not lock ordinary turns',async t=>{
  const f=mock(t), other=mock(t);
  const login=other.controller.acquireReloadLock('codex-auth-login');
  await assert.rejects(f.controller.refreshModels(),{code:'CODEX_CLI_WRITE_BUSY'});login();
  const unlock=f.controller.acquireReloadLock('codex:catalog-refresh');
  assert.throws(()=>other.controller.acquireReloadLock('codex-auth-logout'),{code:'CODEX_AUTH_BUSY'});
  assert.throws(()=>other.controller.acquireMaintenance(),{code:'CODEX_MAINTENANCE_BUSY'});
  other.controller.acquireReloadLock('codex:sendMessage')();unlock();
  const release=other.controller.acquireMaintenance();
  await assert.rejects(f.controller.refreshModels(),{code:'CODEX_CLI_WRITE_BUSY'});release();assert.deepEqual(f.events,[]);
});

test('DSH picker metadata never exports empty, duplicate, or unsupported defaults',async()=>{
  const models=[astra, {id:'empty',supportedReasoningEfforts:[],defaultReasoningEffort:null},
    {id:'legacy',supportedReasoningEfforts:['low',{reasoningEffort:'low'},'','high'],defaultReasoningEffort:'invalid'}];
  const receiver={runtimeReady:async()=>{},runtime:{listModels:()=>models}};
  const resolve=id=>CodexDshAdapter.prototype.resolveModel.call(receiver,'relay-codex',id);
  assert.equal((await resolve('empty')).reasoning,undefined);
  const legacy=await resolve('legacy');assert.equal(Object.hasOwn(legacy.reasoning,'defaultEffort'),false);
  assert.deepEqual(legacy.reasoning.efforts.map(e=>e.id),['low','high']);
  const next=await resolve(astra.id);assert.deepEqual(next.reasoning.efforts.map(e=>e.id),efforts);
  assert.equal(next.reasoning.defaultEffort,'medium');
});

test('model switch does not inherit an unsupported effort, alter supported choices or replace an explicit level',()=>{
  const receiver={runtime:{listModels:()=>[old,astra]},configuration:()=>({model:astra.id,effort:'persistent'}),settings:new Map(),links:new Map(),persistLink(){}};
  const configure=patch=>CodexDshAdapter.prototype.configure.call(receiver,'test',patch);
  assert.equal(configure({model:'old'}).effort,'low');assert.equal(configure({model:'old',effort:'high'}).effort,'high');
  assert.equal(configure({model:astra.id}).effort,'persistent');
  receiver.configuration=()=>({model:'old',effort:'high'});
  assert.equal(configure({model:astra.id}).effort,'high');assert.equal(configure({model:astra.id,effort:'ultra'}).effort,'ultra');
});
