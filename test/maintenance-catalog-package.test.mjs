import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { JSDOM } from 'jsdom'
import { startClient } from './helpers/relay-client-fixture.mjs'

// Exercise the shipped client entry. This fixture has no live Connection, account or process access.
const runtime = { distribution: 'Ubuntu', executable: '/bin/codex', codexHome: '/home/mock/.codex', linuxHome: '/home/mock', version: '0.177.1' }
const account = { available: true, signedIn: false, account: null, allowedMethods: ['deviceCode'], pending: null, state: 'idle', canRefresh: false, canLogout: false }
const efforts = ['low', 'medium', 'high', 'xhigh', 'max', 'ultra', 'persistent']
const model = { id: 'gpt-6.3-astra', name: 'GPT-6.3 Astra', reasoningEfforts: efforts, defaultReasoningEffort: 'medium', serviceTiers: [] }
const cli = { available: true, runtime, models: [], config: { model: null, effort: null, serviceTier: null, contextWindow: null, autoCompactTokenLimit: null, autoCompactScope: null } }
const version = { runtime: { ...runtime, fingerprint: 'fake' }, current: runtime.version, latest: null, comparison: 'unchecked', intent: null, probe: 'ready',
  registry: 'https://registry.npmjs.org', upgrade: { method:'standalone', reason:'supported', prefix:'/home/mock/.codex/packages/standalone', supported:true } }
const update = { ...version, latest:'0.177.3', comparison:'update', backgroundSupported:true,
  intent:{token:'single-use', target:'0.177.3', expiresAt:Date.now()+120000} }
async function fixture(t, respond) {
  const dom = new JSDOM('<!doctype html><body></body>', {url:'http://localhost',pretendToBeVisual:true})
  for (const k of ['window','document','HTMLElement','Node','Element','MutationObserver']) globalThis[k] = dom.window[k]
  Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});globalThis.IS_REACT_ACT_ENVIRONMENT=true
  const {render,fireEvent,waitFor,act,within}=await import('@testing-library/react')
  const calls=[]
  const client=startClient(dom,{language:'zh',fetch:async url=>{
    assert.equal(url,'/api/relay/codex/status')
    return Response.json({state:'connected',changedAt:10,runtime:{source:'wsl',distribution:'Ubuntu',codexHome:runtime.codexHome,path:runtime.executable,defaultCwd:'/work'}})
  },rpc:async(channel,method,args)=>{
    if(channel==='/relay-codex-account'&&method==='status')return {ok:true,value:account}
    if(channel==='/relay-codex-cli'&&method==='read')return {ok:true,value:cli}
    calls.push([channel,method,JSON.parse(JSON.stringify(args))]);return respond(channel,method,args)
  }})
  const entry=client.entries.find(x=>x.options.name==='plugins.bundle.config' && x.options.key==='dsh-codex-relay'); const face=entry.options.inject(); const props={...face,t:client.t}
  for(const [key,hook] of Object.entries(face.hooks)) props['use'+key[0].toUpperCase()+key.slice(1)] = pick=>pick(React.useSyncExternalStore(hook.subscribe,hook.getSnapshot))
  const ui=render(React.createElement(entry.component,props))
  t.after(()=>{ui.unmount();client.dispose();dom.window.close()})
  await act(async()=>{})
  const panel=()=>within(ui.getByRole('tabpanel'))
  const tab=name=>fireEvent.click(ui.getByRole('tab',{name}))
  const click=name=>fireEvent.click(panel().getByRole('button',{name}))
  return {panel,tab,click,ui,fireEvent,waitFor,calls}
}
test('built Relay panel uses all returned efforts; a cached result is not labeled fresh or auto-saved',async t=>{
  let refresh='native-cache'
  const f=await fixture(t,(channel,method)=>{
    assert.equal(channel,'/relay-codex-cli');assert.equal(method,'refreshModels')
    return {ok:true,value:{...cli,models:[model],catalog:{state:'ready',count:1,refresh}}}
  })
  f.tab(/^模型/); f.click(/获取当前账号/)
  await f.panel().findByText(/可能仍是缓存/)
  refresh='native-updated';f.click(/获取当前账号/); await f.panel().findByText(/共 1 个可见模型/)
  const picker=f.panel().getByLabelText('模型'); assert.equal(picker.value,'')
  f.fireEvent.change(picker,{target:{value:model.id}})
  const options=f.panel().getByLabelText('推理级别'); assert.deepEqual([...options.options].map(x=>x.value).filter(Boolean),efforts)
  for(const level of ['ultra','persistent']){f.fireEvent.change(options,{target:{value:level}});assert.equal(options.value,level)}
  assert.deepEqual(f.calls.map(x=>x[1]),['refreshModels','refreshModels'])
})
test('built API panel shows exact intersection; preserves selection across a safe failure and retry',async t=>{
  const catalog={refresh:'api-online',native:12,total:101,count:1,checkedAt:Date.now()}
  let denied=false
  const f=await fixture(t,(channel,method,args)=>{
    assert.equal(channel,'/relay-codex-cli')
    if(method==='write') assert.deepEqual(args,{model:'new',effort:null})
    else assert.equal(method,'refreshModels')
    if(denied) return {ok:false,error:{code:'CODEX_CLI_API_DENIED',message:'private detail'}}
    return {ok:true,value:{...cli,apiProfile:true,catalog,models:[{...model,id:'new',reasoningEfforts:[],defaultReasoningEffort:null}]}}
  })
  f.tab(/^模型/); f.click(/获取当前账号/)
  await f.panel().findByText(/在线目录共 101 个模型，与 CLI 可见的 12 个模型精确匹配 1 个/)
  const picker=f.panel().getByLabelText('模型'); f.fireEvent.change(picker,{target:{value:'new'}})
  assert.ok(f.panel().getByLabelText('推理级别').options[0].disabled===false)
  denied=true;f.click(/获取当前账号/);await f.panel().findByText(/OpenAI 拒绝访问模型目录/)
  assert.doesNotMatch(f.ui.container.textContent,/private detail/);assert.equal(picker.value,'new')
  denied=false;f.click(/获取当前账号/);await f.panel().findByText(/在线目录共 101/)
  assert.equal(f.panel().queryByRole('alert'),null)
})
test('built Relay panel submits once, observes across tab switches, and only re-reads disk on recovery',async t=>{
  const f=await fixture(t,(channel,method,args)=>{
    assert.equal(channel,'/relay-codex-maintenance')
    if(method==='read')return {ok:true,value:version}
    if(method==='check')return {ok:true,value:update}
    if(method==='upgrade')return {ok:true,value:{pending:true,jobId:'private-receipt'}}
    assert.equal(method,'status');assert.equal(args.jobId,'private-receipt')
    return {ok:false,error:{code:'CODEX_MAINTENANCE_INTEGRITY',message:'hidden error details'}}
  })
  f.tab(/^连接/);await f.panel().findByText('0.177.1');f.click('检查更新');await f.panel().findByText('升级…'); f.click('升级…')
  assert.deepEqual(f.calls.map(x=>x[1]),['read','check']); f.click('确认升级到 0.177.3')
  await f.waitFor(()=>assert.equal(f.calls.length,3));assert.deepEqual(f.calls[2][2],{intent:'single-use',confirmed:true,background:true})
  f.tab(/^网络/);assert.equal(f.ui.container.querySelector('#relay-codex-network-mode').disabled,true)
  f.tab(/^模型/);assert.equal(f.panel().getByRole('button',{name:/获取当前账号/}).disabled,true)
  await f.waitFor(()=>assert.equal(f.calls.at(-1)[1],'status'),{timeout:6000});f.tab(/^连接/)
  await f.waitFor(()=>assert.match(f.panel().getByRole('alert').textContent,/安装包校验失败/),{timeout:6000})
  assert.doesNotMatch(f.ui.container.textContent,/private-receipt|hidden error|single-use/)
  f.click('重新读取磁盘版本');await f.panel().findByText('0.177.1')
  assert.deepEqual(f.calls.map(x=>x[1]),['read','check','upgrade','status','read'])
})
