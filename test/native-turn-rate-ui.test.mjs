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
for(const k of ['window','document','HTMLElement','Element','Node'])globalThis[k]=dom.window[k];
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=require('react');
const built=await esbuild.build({absWorkingDir:root,stdin:{contents:`export {CodexStatsPills} from './src/client/CodexStatsPills.tsx'; export {zh} from './src/client/locales.ts';`,resolveDir:root,loader:'ts'},bundle:true,platform:'node',format:'cjs',jsx:'automatic',write:false,external:['react','react-dom','react/jsx-runtime','@deepseek-ai/*'],plugins:[{name:'css',setup(b){b.onLoad({filter:/\.module\.css$/},a=>({loader:'js',contents:'export default '+fs.readFileSync(a.path+'.classes.json','utf8')}));}}]});
const loaded={exports:{}};
vm.runInThisContext('(function(require,module,exports){'+built.outputFiles[0].text+'\n})')(
 id=>id==='@deepseek-ai/dsh-client-ui-primitives'?{Tooltip:({children})=>children}:require(id),loaded,loaded.exports);
const {CodexStatsPills,zh}=loaded.exports;
const {render,waitFor,cleanup,fireEvent,act}=await import('@testing-library/react');
const t=(k,p={})=>String(zh[k]??k).replace(/\{(\w+)\}/g,(_,n)=>String(p[n]));
const directory={getSnapshot:()=>selected,subscribe:()=>()=>{}};
let selected={current:{provider:'openai-codex',model:'selected-other-model'}};
const props=id=>({sessionId:id,stockComponent:()=>React.createElement('span',null,'stock counts'),
 useChat:fn=>fn({order:[],nodes:{values:()=>[]}}),useProjection:k=>k==='agentPreset'?'relay-codex':k==='sessionStats'?{steps:1,turns:1,decodeMs:1000,decodeTokens:99999}:k==='tokenUsage'?{outputTokens:3457}:undefined,
 royStatsDirectory:directory,royStatsLabel:t});
const reply=id=>({sessionId:id,model:'native-model',throughput:{state:'available',outputTokens:3457,durationMs:73934,tokensPerSecond:3457/(73934/1000)}});

test('Relay main pill uses CLI total output / full native turn duration and actual model for every selected provider',async()=>{
 const urls=[];globalThis.fetch=async url=>{urls.push(url);return{ok:true,json:async()=>reply('A')};};
 const ui=render(React.createElement(CodexStatsPills,props('A')));
 await waitFor(()=>assert.match(ui.container.textContent,/回合吞吐.*47 tok\/s/));
 assert.doesNotMatch(ui.container.textContent,/DSH.*tok\/s|99999/);
 fireEvent.click(ui.container.querySelector('[data-native-turn-rate] button'));
 const panel=document.querySelector('[role=dialog]');
 assert.match(panel.textContent,/native-model/); assert.doesNotMatch(panel.textContent,/selected-other-model/);
 assert.match(panel.textContent,/3,457/); assert.match(panel.textContent,/73.934/);
 assert.match(panel.textContent,/含推理/);assert.match(panel.textContent,/工具/);
 assert.ok(urls.every(url=>url.includes('view=performance')&&!url.includes('modelId')));
 for(const provider of ['relay-codex','external-provider']){
  selected={current:{provider,model:'another-selected-model'}};
  ui.rerender(React.createElement(CodexStatsPills,props('A')));
  assert.match(ui.container.textContent,/回合吞吐.*47 tok\/s/);
 }
 fireEvent.keyDown(document,{key:'Escape'});assert.equal(document.querySelector('[role=dialog]'),null);
 cleanup();
});

test('invalid native scalar or missing duration stays unknown with no DSH fallback',async()=>{
 for(const throughput of [{state:'unknown',reason:'missing-baseline'},{state:'available',outputTokens:100,durationMs:0,tokensPerSecond:100},{state:'available',outputTokens:100,durationMs:1000,tokensPerSecond:200}]){
  globalThis.fetch=async()=>({ok:true,json:async()=>({...reply('A'),throughput})});
  const ui=render(React.createElement(CodexStatsPills,props('A')));
  await waitFor(()=>assert.ok(ui.container.querySelector('[data-native-turn-rate]')));
  await act(async()=>{await new Promise(r=>setTimeout(r,20));});
  assert.match(ui.container.textContent,/回合吞吐.*未知/);assert.doesNotMatch(ui.container.textContent,/\d+ tok\/s/);cleanup();
 }
});

test('a late native rate response cannot populate another Session',async()=>{
 let release;globalThis.fetch=url=>url.includes('sessionId=A')?new Promise(r=>{release=r;}):Promise.resolve({ok:true,json:async()=>({sessionId:'B',model:null,throughput:{state:'unknown',reason:'unavailable'}})});
 const ui=render(React.createElement(CodexStatsPills,props('A')));
 await waitFor(()=>assert.equal(typeof release,'function'));
 ui.rerender(React.createElement(CodexStatsPills,props('B')));
 await act(async()=>release({ok:true,json:async()=>reply('A')}));
 await waitFor(()=>assert.match(ui.container.textContent,/回合吞吐.*未知/));
 assert.doesNotMatch(ui.container.textContent,/47 tok\/s/);cleanup();
});
test('pending native turns hide the completed rate, while explicitly reported zero output is a real zero',async()=>{
 let body=reply('A'),revision=1;
 globalThis.fetch=async()=>({ok:true,json:async()=>body});
 const makeProps=()=>({...props('A'),useProjection:k=>k==='tokenUsage'?{outputTokens:revision}:props('A').useProjection(k)});
 const ui=render(React.createElement(CodexStatsPills,makeProps()));
 await waitFor(()=>assert.match(ui.container.textContent,/47 tok\/s/));
 body={...reply('A'),throughput:{state:'pending'}};revision++;
 ui.rerender(React.createElement(CodexStatsPills,makeProps()));
 await waitFor(()=>assert.match(ui.container.textContent,/回合吞吐：进行中/));
 assert.doesNotMatch(ui.container.textContent,/47 tok\/s/);
 body={...reply('A'),throughput:{state:'available',outputTokens:0,durationMs:2000,tokensPerSecond:0}};revision++;
 ui.rerender(React.createElement(CodexStatsPills,makeProps()));
 await waitFor(()=>assert.match(ui.container.textContent,/回合吞吐 0 tok\/s/));cleanup();
});
test.after(()=>{cleanup();dom.window.close();});
