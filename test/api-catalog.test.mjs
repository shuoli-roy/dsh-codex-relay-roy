import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { API_CATALOG_SCRIPT, fetchApiIntersection } from '../codex-api-catalog.mjs';
import { resolveWslLaunch } from '../wsl-runtime.mjs';
import { RELAY_CODEX_APP_SERVER_ARGS } from '../app-server-client.mjs';
import { CodexSessionRuntime } from '../session-runtime.mjs';
import { CodexRuntimeController } from '../plugin.mjs';
import { CodexCliSettings } from '../codex-cli-settings.mjs';
import { installModelSelection } from '../model-selection.mjs';
import './native-peer-mocks.mjs';
const { CodexDshAdapter } = await import('../codex-adapter.js');

const hash = s => createHash('sha256').update(s).digest('hex').slice(0,32);
const home = '/mock/.codex-relay-api';
const command = { codexCommand:'wsl', wslDistribution:'Ubuntu', wslCodexHome:home, apiKeyProfileId:'api' };
const row = { id:'picker-alias', model:'gpt-native', supportedReasoningEfforts:[{reasoningEffort:'medium'}, {reasoningEffort:'high'}, 'ultra', 'persistent'],
  defaultReasoningEffort:'medium', serviceTiers:[{id:'priority'}] };
const config = { model_provider:'openai',openai_base_url:'https://api.openai.com/v1',cli_auth_credentials_store:'file' };
async function fixture(t) {
  const state = { runs:[], calls:[], stamp:'1:2:3:4:5:6:7', account:{type:'apiKey'}, config:{...config}, policy:null,
    reply:{total:101,matched:[1]} };
  const run = async (exe,args,options) => {
    if (args.includes(API_CATALOG_SCRIPT)) {
      state.runs.push({exe,args,options}); state.during?.();
      return {code:0,stdout:JSON.stringify(state.reply)};
    }
    return { code:0, stdout: args.includes('--list') ? 'Ubuntu\n' : args.includes('--version') ? 'codex-cli mock' :
      args.includes('--help') ? 'codex app-server' : args.includes('/usr/bin/python3') ?
        args.includes('catalog') ? state.stamp : '1:2:3' : `/mock\0/mock/bin/codex\0/mock\0${home}\0` };
  };
  const launch = await resolveWslLaunch(command, {platform:'win32',env:{WSLENV:'OPENAI_API_KEY',OPENAI_API_KEY:'never-forward'},run});
  const client = Object.assign(new EventEmitter(), {isWsl:true, launch, appServerArgs:RELAY_CODEX_APP_SERVER_ARGS,close:async()=>{},
    request:async (method,params) => {
      state.calls.push([method,params]);
      if (method==='account/read') { assert.equal(params.refreshToken,false); return {account:state.account,requiresOpenaiAuth:true}; }
      if (method==='config/read') return {config:state.config};
      if (method==='configRequirements/read') return {requirements:state.policy};
      if (method==='model/list') return params.cursor ? {data:[row]} : {data:[{id:'cli-only'}, {id:'hidden',hidden:true}],nextCursor:'page2'};
      if (method==='config/batchWrite') { for(const edit of params.edits) state.config[edit.keyPath]=edit.value; return {status:'ok'}; }
      if (method==='thread/start') return {thread:{id:'synthetic',turns:[]},model:params.model};
      assert.fail('unexpected native call');
    }});
  const runtime = new CodexSessionRuntime({client}); runtime.connectionStatus={state:'connected',changedAt:5};
  const controller = new CodexRuntimeController(); controller.current={command,runtime,client}; controller.desiredCommand=command;
  controller.started=true; controller.onReload=({models})=>{state.published=models;};
  t.after(()=>controller.close());
  const capability = {isNativeRuntime:()=>true, isApiKeyProfile:()=>true, apiCatalog:()=>runtime.apiCatalog, request:client.request,
    status:()=>runtime.connectionStatus, settingsFence:()=>controller.settingsFence(),listModels:()=>controller.listModels(),refreshModels:()=>controller.refreshModels()};
  return {state,client,runtime,controller,capability,settings:new CodexCliSettings({runtime:capability})};
}

test('explicit API listing intersects real native slugs and publishes matching efforts to CLI, DSH and mock session only',async t=>{
  const {state,settings,runtime,capability,controller} = await fixture(t);
  await runtime.refreshModels(()=>{}, {automatic:true}); assert.equal((await settings.read()).catalog,null); assert.equal(state.runs.length,0);
  const value = await settings.refreshModels(); assert.equal(state.runs.length,1);
  const [{args,options}] = state.runs;
  assert.deepEqual(args.slice(-3),[[hash('cli-only'),hash('gpt-native')].join(','),'inherit','']);
  assert.equal(options.shell,false); assert.equal(options.maxBuffer,4096); assert.equal(options.timeout,12000);
  assert.doesNotMatch(JSON.stringify(state.runs),/never-forward/);
  assert.equal(value.catalog.refresh,'api-online'); assert.equal(value.catalog.native,2); assert.equal(value.catalog.total,101);
  assert.deepEqual(value.models.map(m=>m.id),['gpt-native']); assert.deepEqual(value.models[0].reasoningEfforts,['medium','high']);
  assert.deepEqual(state.published.map(m=>m.id),['gpt-native']);
  const adapter={runtimeReady:async()=>{},runtime:capability};
  const [model] = await CodexDshAdapter.prototype.listModels.call(adapter);
  const info = await CodexDshAdapter.prototype.resolveModel.call(adapter,model.provider,model.id);
  assert.equal(info.id,'gpt-native'); assert.equal(info.reasoning.defaultEffort,'medium');
  assert.deepEqual(info.reasoning.efforts.map(e=>e.id),['medium','high']);
  for (const edit of [{model:'cli-only'}, {model:'gpt-native',effort:'xhigh'}]) await assert.rejects(settings.write(edit),{code:'CODEX_CLI_INPUT_INVALID'});
  const saved = await settings.write({model:info.id,effort:'high',serviceTier:'priority'});
  assert.equal(saved.catalog.checkedAt,value.catalog.checkedAt); assert.equal(saved.config.effort,'high');
  const session=await controller.createSession({model:saved.config.model,effort:saved.config.effort,serviceTier:saved.config.serviceTier});
  assert.equal(session.model,info.id); assert.equal(session.effort,'high');
  assert.equal(state.calls.at(-1)[1].serviceTier,'priority'); assert.equal(state.runs.length,1);
});

test('dedicated API profile rejects stale CLI-only levels before any native send, even on a settings cache hit', async t => {
  const { runtime, state, capability } = await fixture(t);
  const receiver = { runtime: capability, configuration: () => ({ model: 'old', effort: 'ultra' }),
    settings: new Map(), links: new Map(), persistLink() {} };
  const unsupported = { code: 'UNSUPPORTED_REASONING_EFFORT', retryable: false, message: /Select a supported level/ };
  for (const effort of ['ultra', 'persistent']) {
    assert.throws(() => CodexDshAdapter.prototype.configure.call(receiver, 'local', { model: 'other', effort }), unsupported);
    assert.throws(() => CodexDshAdapter.prototype.configure.call(receiver, 'local', { model: 'other' }), unsupported);
    assert.equal(receiver.settings.size, 0);
    await assert.rejects(runtime.createSession({ model: 'other', effort }), unsupported);
    await assert.rejects(runtime.forkSession('old', { model: 'other', lastTurnId: 'turn', effort }), unsupported);
    runtime.upsertThread({ id: 'existing' }, { model: 'other', effort });
    runtime.recordAppliedThreadSettings('existing', { model: 'other', effort });
    await assert.rejects(runtime.sendMessage('existing', { text: 'fixture' }), unsupported);
  }
  assert.deepEqual(state.calls, [], 'no thread update, model request, retry or silent downgrade');
  assert.equal(CodexDshAdapter.prototype.configure.call(receiver, 'local', { model: 'other', effort: 'high' }).effort, 'high');
  assert.equal((await runtime.createSession({ model: 'other', effort: 'high' })).effort, 'high');
  assert.deepEqual(state.calls.map(([method]) => method), ['thread/start']);
});

test('empty intersection commits no fallback and failures never publish, leak or switch accounts',async t=>{
  const {state,settings,runtime,client}=await fixture(t);
  state.reply={matched:[],total:35}; const value=await settings.refreshModels(); assert.deepEqual(value.models,[]);
  assert.equal(value.catalog.state,'empty'); assert.equal(value.catalog.total,35); state.published=null;
  state.reply={failure:'DENIED',details:'untrusted text'};
  await assert.rejects(settings.refreshModels(),e=>e.code==='CODEX_CLI_API_DENIED' && !String(e).includes('untrusted'));
  state.reply={matched:[0],total:1}; state.during=()=>{state.stamp='1:2:3:4:5:6:9';};
  await assert.rejects(settings.refreshModels(),{code:'CODEX_CLI_API_PROFILE'});
  state.during=()=>client.emit('notification',{method:'account/updated',params:{}});
  await assert.rejects(settings.refreshModels(),{code:'CODEX_CLI_RUNTIME_CHANGED'});
  assert.equal(state.published,null); assert.deepEqual(runtime.models,[]); assert.equal(runtime.apiCatalog,null);
});

test('untrusted descriptors, custom args, bad proof, non-API accounts and overridden policies cannot read the key',async t=>{
  for (const change of [f=>{f.client.launch={...f.client.launch}}, f=>{f.client.appServerArgs=['custom']}, f=>{f.state.stamp='4:2:3:4:5:6:7'},
    f=>{f.state.account=null}, f=>{f.state.account={type:'chatgpt'}}, f=>{f.state.policy={allowedLoginMethods:['chatgpt']}},
    f=>{f.state.config.openai_base_url='https://invalid.example'}]) {
    const f=await fixture(t); change(f); await assert.rejects(f.settings.refreshModels()); assert.equal(f.state.runs.length,0);
  }
  for (const value of [{matched:[1],total:1},{matched:[0,0],total:2},{matched:['0'],total:1},{matched:[],total:-1},{failure:'UNTRUSTED'}]) {
    await assert.rejects(fetchApiIntersection([row],async()=>({code:0,stdout:JSON.stringify(value)})),{code:'CODEX_CLI_API_INVALID'});
  }
  await assert.rejects(fetchApiIntersection([row],async()=>{throw Error('untrusted reply')}),e=>e.code==='CODEX_CLI_API_NETWORK' && !e.cause);
});

test('default session fallback skips both API providers without changing explicit choices',async()=>{
  for (const [current,first,expected] of [['relay-codex','api.gpt-example','ordinary'],['relay-codex','api.o3','ordinary'],
      ['relay-codex','gpt-subscription','openai-codex'], ['openai-codex','api.o3',undefined]]) {
    const selected=[]; const groups = [['roy-openai-api','gpt-old'],['openai-codex',first],['ordinary','ordinary']].map(([id,model])=>({id,models:[{id:model}]}));
    const ctx={sessions:{list:{getSnapshot:()=>({current:'blank',byId:{blank:{blank:true,agentPreset:'standard'}}}),subscribe:()=>()=>{}}},
      modelDirectories:{directoryFor:()=>({load:async()=>({current:{provider:current},groups}),select:async choice=>selected.push(choice)})}};
    const stop=installModelSelection(ctx,'codex','relay-codex','relay-other',{retryDelaysMs:[]});
    await new Promise(r=>setImmediate(r));stop();assert.equal(selected[0]?.provider,expected);
  }
});

// Compile the WHOLE Linux helper but execute only its pure parsing and HTTPS
// functions with a fake connection. No WSL, filesystem credential or socket.
test('offline Python helper enforces fixed TLS/GET, redirect refusal, size and non-reflecting output',t=>{
  const code=`import sys, ast, io, contextlib, http.client, ssl, re, hashlib, urllib.parse, json, socket
source=${JSON.stringify(API_CATALOG_SCRIPT)}
compile(source,'catalog','exec')
module=ast.parse(source)
module.body=[f for f in module.body if isinstance(f,ast.FunctionDef) and f.name in ('key_from','lookup','fail','unique')]
exec(compile(module,'mock','exec'))
socket.socket=lambda *a,**kw: (_ for _ in ()).throw(AssertionError())
key='sk-'+'x'*30
assert key_from(json.dumps({'OPENAI_API_KEY':key,'auth_mode':'apikey'}).encode())==key
for mode, tokens in [('chatgpt',None), ('apikey',{}),('external',None)]:
    with contextlib.redirect_stdout(io.StringIO()):
        try: key_from(json.dumps({'OPENAI_API_KEY':key,'auth_mode':mode,'tokens':tokens}).encode()); assert False
        except SystemExit: pass
candidates=[hashlib.sha256(b'gpt-native').hexdigest()[:32], '0'*32]
calls=[]
class Stub:
    def __init__(self,host,port,timeout,context):
        assert host=='api.openai.com' and port==443 and 0<timeout<=6 and context.check_hostname and context.verify_mode==ssl.CERT_REQUIRED
    def request(self,method,path,headers):
        assert method=='GET' and path=='/v1/models' and headers['Authorization']=='Bearer '+key
        calls.append(1)
    def getresponse(self): return self
    def getheader(self,name,default=None): return 'application/json' if name=='Content-Type' else default
    def close(self): pass
    def read(self,n):
        assert n==1048577 and self.status==200
        return data
http.client.HTTPSConnection=Stub
ssl.create_default_context=lambda:ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
Stub.status=200
data=json.dumps({'object':'list','data':[{'id':'gpt-native'},{'id':'gpt-native'},{'id':'not-for-cli'}]}).encode()
assert lookup(key,'')=={'total':2,'matched':[0]}
for i,(Stub.status,data,reason) in enumerate([(302,b'','HTTP'),(401,b'','DENIED'),(429,b'','LIMIT'),(200,b'x'*1048577,'INVALID'),(200,b'{','INVALID'),(200,json.dumps({'object':'list','data':[{'id':key}]}).encode(),'INVALID')]):
    out=io.StringIO()
    with contextlib.redirect_stdout(out):
        try: lookup(key,''); assert False
        except SystemExit: pass
    assert json.loads(out.getvalue())=={'failure':reason} and len(calls)==i+2
`;
  const result=spawnSync(process.platform==='win32'?'python':'python3',['-I','-S','-B','-'],{input:code,encoding:'utf8',timeout:6000});
  if(result.error?.code==='ENOENT')return t.skip('Python unavailable');
  assert.equal(result.status,0,result.stderr);assert.equal(result.stdout,'');
});
