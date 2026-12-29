import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
import * as esbuild from 'esbuild-wasm';

const root=path.resolve(import.meta.dirname,'..'),require=createRequire(import.meta.url);
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://localhost',pretendToBeVisual:true});
for(const key of ['window','document','HTMLElement','Element','Node'])globalThis[key]=dom.window[key];
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=require('react');
const built=await esbuild.build({absWorkingDir:root,stdin:{contents:`export {NativeContextDock,NATIVE_CONTEXT_DUPLICATE_SELECTOR} from './src/client/NativeContextDock.tsx';`,resolveDir:root,loader:'ts'},bundle:true,platform:'node',format:'cjs',jsx:'automatic',write:false,external:['react','react-dom','react/jsx-runtime','@deepseek-ai/*'],plugins:[{name:'css',setup(b){b.onLoad({filter:/\.module\.css$/},a=>({loader:'js',contents:'export default '+fs.readFileSync(a.path+'.classes.json','utf8')}));}}]});
const loaded={exports:{}};
vm.runInThisContext('(function(require,module,exports){'+built.outputFiles[0].text+'\n})')(
 id=>id==='@deepseek-ai/dsh-client-ui-primitives'?{Tooltip:({children})=>children}:require(id),loaded,loaded.exports);
const {NativeContextDock,NATIVE_CONTEXT_DUPLICATE_SELECTOR}=loaded.exports;
const {render,waitFor,cleanup,act,fireEvent}=await import('@testing-library/react');
let response,requests=[];
globalThis.fetch=async url=>{requests.push(url);return{ok:true,json:async()=>response};};
const usage={inputTokens:1600000,outputTokens:100};
const props=id=>({sessionId:id,useSessions:f=>f({byId:{[id]:{agentPreset:'relay-codex'}}}),useProjection:key=>key==='agentPreset'?'relay-codex':key==='tokenUsage'?usage:null,t:k=>k,
 directory:{getSnapshot:()=>({current:{provider:'openai-codex',model:'different-model'}}),subscribe:()=>()=>{}}});
test('native meter overrides generic 100%, survives unmount/reentry and ignores pending directory route',async()=>{
 response={sessionId:'A',model:'native-model',hasNativeHistory:true,context:{kind:'measured',usedTokens:80000,contextWindow:1000000,percent:8}};
 const projection=(key,select)=>{const value=key==='agentPreset'?'relay-codex':key==='contextPressure'?{projectedTokens:1600000,contextWindow:872000}:null;return select?select(value):value;};
 function Stock(p){const v=p.useProjection('contextPressure');return React.createElement('i',{'data-stock':true},v?'100%':'no generic meter');}
 const generic=()=>React.createElement('span',{'data-stock':true},React.createElement('button',{'aria-haspopup':'dialog'},React.createElement('svg',{viewBox:'0 0 14 14'},React.createElement('circle',{r:'5.5'}))),'100%');
 const tree=()=>React.createElement('div',{'data-composer-dock':true},React.createElement(NativeContextDock,props('A')),generic());
 let ui=render(tree());
 await waitFor(()=>assert.ok(ui.container.querySelector('[data-roy-codex-context-dock]')));
 assert.equal(ui.container.querySelector('[data-stock]').textContent,'100%','ledger estimate is not rewritten');
 assert.ok(ui.container.querySelector('[data-stock]').matches(NATIVE_CONTEXT_DUPLICATE_SELECTOR));
 assert.equal(window.getComputedStyle(ui.container.querySelector('[data-stock]')).display,'none');
 assert.match(ui.container.querySelector('[data-roy-codex-context-dock] button').getAttribute('aria-label'),/relayContextUsed/);
 assert.ok(requests.every(url=>url.includes('view=context')),'context does not trigger model/quota endpoints');
 ui.unmount();ui=render(tree());
 await waitFor(()=>assert.ok(ui.container.querySelector('[data-roy-codex-context-dock]')));
 cleanup();
});
test('unknown and empty Relay contexts stay native-only and non-Relay stock is unchanged',async()=>{
 response={sessionId:'A',model:'native-model',hasNativeHistory:true,context:{kind:'unavailable'}};
 let ui=render(React.createElement(NativeContextDock,props('A')));
 await waitFor(()=>assert.ok(ui.container.querySelector('[data-roy-codex-context-dock]')));
 assert.match(ui.container.textContent,/\?/);cleanup();
 response={sessionId:'empty',model:null,hasNativeHistory:false,context:{kind:'unavailable'}};
 const empty={...props('empty'),useProjection:key=>key==='agentPreset'?'relay-codex':null};
 ui=render(React.createElement(NativeContextDock,empty));await act(async()=>{await new Promise(r=>setTimeout(r,25));});
 assert.ok(ui.container.querySelector('[data-roy-codex-context-dock]'));cleanup();
 const pressure={projectedTokens:123,contextWindow:1000};
 function Stock(p){assert.equal(p.useProjection('contextPressure'),pressure);return React.createElement('b',null,'unchanged');}
 const projection=(key,select)=>{const v=key==='agentPreset'?'standard-wsl':pressure;return select?select(v):v;};
 ui=render(React.createElement('div',{'data-composer-dock':true},React.createElement(NativeContextDock,{...props('other'),useSessions:f=>f({byId:{other:{agentPreset:'standard-wsl'}}}),useProjection:projection}),React.createElement(Stock,{useProjection:projection})));
 assert.equal(ui.container.textContent,'unchanged');cleanup();
});
test('late response for an old Session cannot populate the next Session',async()=>{
 let release;globalThis.fetch=url=>url.includes('sessionId=A')?new Promise(r=>{release=r;}):Promise.resolve({ok:true,json:async()=>({sessionId:'B',model:null,hasNativeHistory:true,context:{kind:'unavailable'}})});
 const ui=render(React.createElement(NativeContextDock,props('A')));
 await waitFor(()=>assert.equal(typeof release,'function'));
 ui.rerender(React.createElement(NativeContextDock,props('B')));
 await act(async()=>{release({ok:true,json:async()=>({sessionId:'A',model:'old',hasNativeHistory:true,context:{kind:'measured',usedTokens:999,contextWindow:1000,percent:100}})});});
 await waitFor(()=>assert.ok(ui.container.querySelector('[data-roy-codex-context-dock]')));
 assert.match(ui.container.textContent,/\?/);cleanup();
});
test('a native composer never hides a parallel non-Relay composer',async()=>{
 globalThis.fetch=async()=>({ok:true,json:async()=>({sessionId:'A',model:'native-model',hasNativeHistory:true,context:{kind:'measured',usedTokens:80000,contextWindow:1000000,percent:8}})});
 const generic=id=>React.createElement('span',{'data-generic':id},React.createElement('button',{'aria-haspopup':'dialog'},React.createElement('svg',{viewBox:'0 0 14 14'},React.createElement('circle',{r:'5.5'}))));
 const ui=render(React.createElement('main',null,
  React.createElement('div',{'data-composer-dock':true},React.createElement(NativeContextDock,props('A')),generic('native')),
  React.createElement('div',{'data-composer-dock':true},generic('standard'))));
 await waitFor(()=>assert.ok(ui.container.querySelector('[data-roy-codex-context-dock]')));
 assert.equal(window.getComputedStyle(ui.container.querySelector('[data-generic=native]')).display,'none');
 assert.notEqual(window.getComputedStyle(ui.container.querySelector('[data-generic=standard]')).display,'none');
 cleanup();
});
test('Relay keeps only CLI context with wrapped dock/tooltip nodes and any selected provider',async()=>{
 globalThis.fetch=async()=>({ok:true,json:async()=>({sessionId:'A',model:'cli-model',hasNativeHistory:true,context:{kind:'measured',usedTokens:34500,contextWindow:828400,percent:4}})});
 const stock=React.createElement('span',{'data-stock-wrapped':true},React.createElement('span',{'data-tooltip-trigger':true},React.createElement('button',{'aria-haspopup':'dialog'},React.createElement('svg',{viewBox:'0 0 14 14'},React.createElement('circle',{r:'5.5'})))),'31%');
 for(const provider of ['relay-codex','openai-codex','external-provider']){
  const p={...props('A'),directory:{getSnapshot:()=>({current:{provider,model:'selected-model'}}),subscribe:()=>()=>{}}};
  const ui=render(React.createElement('div',{'data-composer-dock':true},stock,React.createElement('span',{'data-slot-wrapper':true},React.createElement(NativeContextDock,p))));
  await waitFor(()=>assert.match(ui.container.querySelector('[data-roy-codex-context-dock] button').getAttribute('aria-label'),/relayContextUsed/));
  assert.equal(window.getComputedStyle(ui.container.querySelector('[data-stock-wrapped]')).display,'none');
  assert.notEqual(window.getComputedStyle(ui.container.querySelector('[data-slot-wrapper]')).display,'none');
  fireEvent.click(ui.container.querySelector('[data-roy-codex-context-dock] button'));
  const panel=document.body.querySelector('[role=dialog]');
  assert.match(panel.textContent,/34.5K/);
  assert.doesNotMatch(panel.textContent,/relayContextLastSample/);
  cleanup();
 }
});
test('measured CLI panel shows figures and bar without the recent-input caption',async()=>{
 globalThis.fetch=async()=>({ok:true,json:async()=>({sessionId:'compact',model:'cli-model',hasNativeHistory:true,context:{kind:'measured',usedTokens:34500,contextWindow:828400,percent:4}})});
 const ui=render(React.createElement(NativeContextDock,props('compact')));
 await waitFor(()=>assert.match(ui.container.querySelector('button').getAttribute('aria-label'),/relayContextUsed/));
 fireEvent.click(ui.container.querySelector('button'));
 const panel=document.body.querySelector('[role=dialog]');
 assert.match(panel.textContent,/34.5K/);
 assert.ok(panel.querySelector('[role=progressbar]'));
 assert.doesNotMatch(panel.textContent,/relayContextLastSample/);
 cleanup();
});
test.after(()=>dom.window.close());
