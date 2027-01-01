import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { JSDOM } from 'jsdom';
import { startClient } from './helpers/relay-client-fixture.mjs';

// Shipped entry, in-memory ConfigForm, simulated committed selections. All IO
// is mocked, including a failed ordinary account status in the API domain.
test('shipped top switch clears the field, restores a named subscription and accepts an empty default', async t => {
  const dom = new JSDOM('<!doctype html><body></body>', {url:'http://localhost',pretendToBeVisual:true});
  for (const k of ['window','document','HTMLElement','Node','Element','MutationObserver']) globalThis[k]=dom.window[k];
  Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
  globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  const {render,act,fireEvent}=await import('@testing-library/react');
  const key=['sk',crypto.randomUUID()].join('-');
  const api={id:'api',name:'Platform',wslDistribution:'Ubuntu',wslCodexHome:'/mock/.codex-relay-api',wslCodexExecutable:'',wslDefaultCwd:''};
  const sub={...api, id:'sub',name:'Paid',wslCodexHome:'/mock/paid'};
  const calls=[], writes=[];
  let broken=false;
  const client=startClient(dom,{language:'zh',fetch:async url=>{
    assert.equal(url,'/api/relay/codex/status');
    const saved=client.form.getSnapshot().value;
    const current=saved.wslAccountProfiles.find(profile=>profile.id===saved.wslActiveAccountProfileId);
    const selection={codexCommand:'wsl',wslCodexExecutable:'',wslDistribution:'',wslCodexHome:'',wslDefaultCwd:'',...current,
      ...(current===api?{apiKeyProfileId:'api'}:{})};
    return Response.json({state:'connected',selection,selectionApplied:true,selectionPending:false,changedAt:5,
      runtime:{source:'wsl',distribution:'Ubuntu',path:'/mock/bin/codex',codexHome:selection.wslCodexHome || '/mock/.codex'}});
  },rpc:async(channel,method,args)=>{
    if(channel==='/relay-codex-cli' && method==='read')return {ok:false};
    assert.equal(channel,'/relay-codex-account'); calls.push(method);
    if(method==='switchStatus')return {ok:true,value:{canSwitch:true}};
    if(method==='revealApiKey')return {ok:true,value:{apiKey:key}};
    assert.equal(method,'status');
    const active=client.form.getSnapshot().value.wslActiveAccountProfileId==='api';
    if (active && broken) return {ok:false};
    return {ok:true,value:{available:true,signedIn:!active,account:{type:active?'apiKey':'chatgpt'},allowedMethods:[],pending:null,
      state:active?'idle':'signedIn',canRevealApiKey:active,canDisconnectApiKey:active,accountFence:active?'private':'chat'}};
  }});
  const form=client.form;
  form.set({...form.getSnapshot(),revision:1,value:{codexCommand:'wsl',wslAccountProfiles:[api,sub],wslActiveAccountProfileId:'sub'}});
  form.mutate=async(ops,revision)=>{
    const saved=form.getSnapshot(); assert.equal(revision,saved.revision);
    const value={...saved.value};for(const op of ops)value[op.path[0]]=op.value;
    writes.push(value.wslActiveAccountProfileId); form.set({...saved,revision:revision+1,value});return true;
  };
  const entry=client.entries.find(x=>x.options.name==='plugins.bundle.config' && x.options.key==='dsh-codex-relay');const face=entry.options.inject();const props={...face,t:client.t};
  for(const [name,hook] of Object.entries(face.hooks))props['use'+name[0].toUpperCase()+name.slice(1)]=pick=>pick(React.useSyncExternalStore(hook.subscribe,hook.getSnapshot));
  const ui=render(React.createElement(entry.component,props));
  t.after(()=>{ui.unmount();client.dispose();dom.window.close()});
  const click=async(name,role='button')=>act(async()=>{fireEvent.click(ui.getByRole(role,{name}))});
  await act(async()=>{});await click('OpenAI API');
  assert.deepEqual(writes,['api']);assert.equal(form.getSnapshot().value.wslSubscriptionProfileId,'sub');
  const show=async()=>{await click('显示完整密钥');const field=ui.container.querySelector('textarea');assert.ok(field?.value===key);return field};
  const old=await show();await click(/^模型/,'tab');assert.ok(!old.value);
  await click(/^账号|^账户/,'tab');const second=await show();await click('ChatGPT 订阅');assert.ok(!second.value);
  assert.deepEqual(writes,['api','sub']);await click('使用默认连接');
  broken=true;await click('OpenAI API');await click('ChatGPT 订阅');
  assert.deepEqual(writes,['api','sub','','api','']);assert.equal(form.getSnapshot().value.wslSubscriptionProfileId,'');
  assert.ok(!JSON.stringify(form.getSnapshot()).includes(key));
  assert.deepEqual(calls.filter(m=>m!=='status' && m!=='switchStatus'),['revealApiKey','revealApiKey']);
});
