// Synthetic only: no shell, WSL, local account files, socket or reusable key.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { registerHooks } from 'node:module';
import { Readable } from 'node:stream';
import { CodexRuntimeController, createCodexExecutionPlugin, CODEX_EXECUTION_CAPABILITY } from '../plugin.mjs';
import { RELAY_CODEX_APP_SERVER_ARGS } from '../app-server-client.mjs';
import { resolveWslLaunch } from '../wsl-runtime.mjs';
import { API_KEY_REVEAL } from '../codex-api-profile.mjs';
import { registerCodexRelayAuthRoutes } from '../codex-relay-auth-route.js';

const hook = registerHooks({resolve(spec, ctx, next) {
  return spec === './dsh-plugin.js' ? {url:'data:text/javascript,export function createDshCodexPlugin(){}',shortCircuit:true} : next(spec,ctx);
}});
const { Config, effectiveRuntimeSelection } = await import('../host-plugin.js');
hook.deregister();
const api = { id:'api', name:'API', wslDistribution:'Ubuntu', wslCodexHome:'/mock/.codex-relay-api', wslCodexExecutable:'', wslDefaultCwd:'' };
const sub = { ...api, id:'sub', name:'Subscription', wslCodexHome:'/mock/subscription' };
function select(id) {
  const parsed = Config({ wslAccountProfiles:[sub,api], wslActiveAccountProfileId:id, wslSubscriptionProfileId:'sub', wslApiProfileId:'api' });
  const live = Object.fromEntries(Object.entries(parsed).map(([k,v])=>[k,v?.get ? v.get() : v]));
  assert.equal(live.wslActiveAccountProfileId,id); assert.equal(live.wslSubscriptionProfileId,'sub'); assert.equal(live.wslApiProfileId,'api');
  return effectiveRuntimeSelection(live);
}
async function fixture(t) {
  const state = { key: ['sk', randomUUID()].join('-'), stamp:'1:2:3:4:5:6:7', reads:0, native:[], calls:[], allow:true };
  const run = async (exe,args,options) => {
    assert.ok(!JSON.stringify({args,options}).includes(state.key));
    if (args.includes(API_KEY_REVEAL)) {
      state.reads++; assert.equal(args.at(-1),state.stamp); assert.equal(options.shell,false);
      assert.deepEqual(args.slice(-5,-1),['/mock',api.wslCodexHome,'/mock/bin/codex','reveal']);
      state.during?.();
      if (state.fail) throw Object.assign(new Error(state.key),{stderr:state.key});
      return {code:0,stdout:Buffer.from(state.key)};
    }
    return { code:0,stdout: args.includes('--list') ? 'Ubuntu\n' : args.includes('--version') ? 'codex-cli mock' :
      args.includes('--help') ? 'codex app-server' : args.includes('/usr/bin/python3') ? args.includes('catalog') ? state.stamp : '1:2:3' :
      `/mock\0/mock/bin/codex\0/mock\0${args.at(-1) || '/mock/.codex'}\0` };
  };
  const controller = new CodexRuntimeController({clientFactory:command=>{
    const client = Object.assign(new EventEmitter(), {isWsl:true, appServerArgs:RELAY_CODEX_APP_SERVER_ARGS,
      async start(){
        if (state.startFail) throw Error('Synthetic startup failure');
        client.launch = await resolveWslLaunch(command, {platform:'win32',env:{},run});
        client.runtimeInfo = {source:'wsl',distribution:'Ubuntu',codexHome:client.launch.codexHome,path:'/mock/bin/codex'};
      },async close(){},async request(method,params){
        state.native.push(method);
        if (method==='account/read') {
          if (state.broken) throw Error('Broken CLI');
          assert.equal(params.refreshToken,false);
          return {account:{type:command.apiKeyProfileId?'apiKey':'chatgpt'},requiresOpenaiAuth:true};
        }
        if(method==='config/read') return {config:{model_provider:'openai',openai_base_url:'https://api.openai.com/v1',cli_auth_credentials_store:'file'}};
        if(method==='configRequirements/read') return {requirements:null};
        if(['model/list','thread/list'].includes(method)) return {data:[],nextCursor:null};
        throw Error('No mutations allowed');
      }});
    return client;
  }});
  const plugin = createCodexExecutionPlugin({controller,command:select('api'),logger:{error(){}}});
  const runtime = plugin.activate({capabilities:{optional:()=>null},defer:()=>{}}).capabilities[CODEX_EXECUTION_CAPABILITY];
  t.after(()=>controller.close()); await runtime.whenReady();
  const owner = {principal:{kind:'owner'},interactions:'answer',signal:new AbortController().signal};
  const connection = {allowsRemoteAuthorities:false,admit:()=>state.allow ? {peer:owner} : {rejection:401}};
  const handlers = new Map();
  const dispose = registerCodexRelayAuthRoutes({connection,webServer:{register({path,handler}){handlers.set(path,handler);return ()=>handlers.delete(path);}}},{runtime});
  t.after(dispose);
  const rpc = async (method,payload={},headers={}) => {
    state.calls.push(method);
    const request=Object.assign(Readable.from([JSON.stringify({type:'client-request',rpcId:'id',method,payload})]),{
      method:'POST',socket:{remoteAddress:'127.0.0.1'},headers:{host:'127.0.0.1:9888','content-type':'application/json',...headers}});
    let data;
    await handlers.get('/relay-codex-account/'+method)(request,{
      writeHead(code,headers){assert.equal(headers['cache-control'],'no-store');},end(body){data=JSON.parse(body);}});
    if (method!=='revealApiKey' || !data.result?.ok) assert.ok(!JSON.stringify(data).includes(state.key));
    return data.result?.ok ? data.result.value : null;
  };
  return {state,rpc,controller,connection};
}

test('live schema and real controller restore subscription, explicit empty default, failed switch and broken CLI',async t=>{
  const {state,rpc,controller}=await fixture(t);
  const original=await rpc('status'); assert.ok(original.canRevealApiKey);
  state.broken=true; assert.equal(await rpc('status'),null);
  const before=state.native.length; assert.deepEqual(await rpc('switchStatus'),{canSwitch:true});assert.equal(state.native.length,before);
  state.broken=false;
  await controller.reload(select('sub')); assert.equal(controller.status().selection.wslCodexHome,sub.wslCodexHome);
  assert.equal(await rpc('revealApiKey',{accountFence:original.accountFence,confirm:true}),null);
  state.startFail=true; await assert.rejects(controller.reload(select('api')));
  assert.equal(controller.status().selectionFailed,true); assert.equal(controller.status().selectionPending,true);
  assert.equal((await rpc('switchStatus')).canSwitch,true);
  await controller.reload(select('sub')); assert.equal(controller.status().selectionPending,false); assert.equal(controller.status().selectionFailed,false);
  state.startFail=false; await controller.reload(select('api')); await controller.reload(select(''));
  const saved=controller.status(); assert.equal(saved.selection.wslCodexHome,''); assert.equal(saved.selection.apiKeyProfileId,undefined);
  assert.equal(saved.selectionApplied,true);assert.equal(controller.current.client.launch.codexHome,'/mock/.codex');
  assert.equal(state.reads,0); assert.ok(!state.native.some(s=>/login|logout/.test(s)));
});

test('the only full reply is owner-fenced, non-cacheable, read-only and independent of turn locks',async t=>{
  const {state,rpc,controller,connection}=await fixture(t);
  const turn=controller.acquireReloadLock('codex:sendMessage');
  const snapshot=await rpc('status'); assert.equal(snapshot.accountBusy,true); assert.ok(snapshot.canRevealApiKey);
  assert.equal((await rpc('switchStatus')).canSwitch,false);
  const args={accountFence:snapshot.accountFence,confirm:true};
  assert.equal(await rpc('disconnectApiKey',args),null);
  for (const extra of [{path:'/mock'},{confirm:false},{accountFence:'stale'}]) assert.equal(await rpc('revealApiKey',{...args,...extra}),null);
  for(const headers of [{'x-forwarded-for':'127.0.0.1'},{origin:'https://other.invalid'},{'sec-fetch-site':'cross-site'}]) assert.equal(await rpc('revealApiKey',args,headers),null);
  connection.allowsRemoteAuthorities=true; assert.equal(await rpc('revealApiKey',args),null); connection.allowsRemoteAuthorities=false;
  state.allow=false; assert.equal(await rpc('revealApiKey',args),null); state.allow=true;
  assert.equal(state.reads,0);
  const value=await rpc('revealApiKey',args); assert.ok(value?.apiKey === state.key);assert.equal(state.reads,1);
  assert.equal(controller.reloadLocks.size,1);turn();
  state.fail=true;assert.equal(await rpc('revealApiKey',args),null);state.fail=false;
  state.during=()=>{state.allow=false}; assert.equal(await rpc('revealApiKey',args),null);state.allow=true;
  state.during=()=>{state.stamp='1:2:3:4:5:6:8'}; assert.equal(await rpc('revealApiKey',args),null);
  const previous=state.reads; assert.equal(await rpc('revealApiKey',args),null);assert.equal(state.reads,previous);
  assert.notEqual((await rpc('status')).accountFence,snapshot.accountFence);
  assert.ok(!JSON.stringify(controller.status()).includes(state.key)); assert.equal(controller.reloadLocks.size,0);
  assert.ok(!state.native.some(s=>/login|logout/.test(s)));
});
