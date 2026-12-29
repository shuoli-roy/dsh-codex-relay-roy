import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';import {createRequire} from 'node:module';import * as esbuild from 'esbuild-wasm';import {JSDOM} from 'jsdom';
const require=createRequire(import.meta.url);const root=path.resolve(import.meta.dirname,'..');
test('official dock registration is after stats and no private DOM portal remains',()=>{
 const src=fs.readFileSync(path.join(root,'src/client/index.ts'),'utf8');const controls=fs.readFileSync(path.join(root,'src/client/CodexRelayControls.tsx'),'utf8');
 assert.match(src,/name: 'conversation.composer.dock'[\s\S]*?order: 10/);assert.match(src,/NativeContextDock/);assert.doesNotMatch(controls,/CodexContextPortal/);
});
test('legacy controls fallback only mounts a ring after real token stats, not in toolbar',async()=>{
 const dom=new JSDOM('<!doctype html><html><head></head><body></body></html>',{url:'http://localhost',pretendToBeVisual:true});
 for(const key of ['window','document','HTMLElement','Element','Node','MutationObserver'])globalThis[key]=dom.window[key];
 Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 let calls=0;globalThis.fetch=async()=>{calls++;await new Promise(r=>setTimeout(r,15));return{ok:true,json:async()=>({model:'gpt-6.1-sol',fast:{available:true,enabled:false},quota:{fiveHour:{usedPercent:20,remainingPercent:80}},context:{kind:'measured',usedTokens:200,contextWindow:1000,percent:20}})};};
 const result=await esbuild.build({absWorkingDir:root,entryPoints:['src/client/CodexRelayControls.tsx'],bundle:true,platform:'node',format:'cjs',jsx:'automatic',write:false,external:['react','react-dom','react/jsx-runtime','@deepseek-ai/*'],plugins:[{name:'css-test',setup(b){b.onLoad({filter:/\.module\.css$/},a=>({loader:'js',contents:'export default '+fs.readFileSync(a.path+'.classes.json','utf8')}));}}]});
 const module={exports:{}};const React=require('react');const customRequire=name=>name==='@deepseek-ai/dsh-client-ui-primitives'?{Tooltip:({children})=>children}:require(name);
 vm.runInThisContext('(function(require,module,exports){'+result.outputFiles[0].text+'\n})')(customRequire,module,module.exports);
 const {render,waitFor,cleanup}=await import('@testing-library/react');const {CodexRelayControls}=module.exports;
 const directoryState={current:{provider:'relay-codex',model:'gpt-6.1-sol'}};const directory={getSnapshot:()=>directoryState,subscribe:()=>()=>{}};
 let tokenUsage=null;
 const props={directory,sessionId:'S',useSessions:fn=>fn({byId:{S:{agentPreset:'relay-codex'}}}),useProjection:key=>key==='tokenUsage'?tokenUsage:null,t:k=>k};
 const tree=()=>React.createElement('div',null,React.createElement('div',{'data-test-toolbar':''},React.createElement(CodexRelayControls,props)),React.createElement('div',{'data-test-dock':''},tokenUsage&&Object.values(tokenUsage).some(n=>n>0)?React.createElement('span',{'data-test-stats':''},'106K tok · cache 78%'):null,React.createElement(CodexRelayControls,{...props,placement:'dock'})));
 const ui=render(tree());
 try{
  await waitFor(()=>assert.ok(ui.container.querySelector('[data-test-toolbar] [data-relay-codex-controls]')));
  assert.equal(calls,1,'toolbar and dock must not duplicate simultaneous API reads');
  assert.equal(ui.container.querySelector('[data-roy-codex-context-dock]'),null,'no ring before any token use');
  tokenUsage={uncachedInputTokens:0,outputTokens:0,cacheReadTokens:0,cacheWriteTokens:0};ui.rerender(tree());
  assert.equal(ui.container.querySelector('[data-roy-codex-context-dock]'),null,'zero placeholder stats do not count as a reply');
  tokenUsage={uncachedInputTokens:200,outputTokens:20,cacheReadTokens:40};ui.rerender(tree());
  await waitFor(()=>assert.ok(ui.container.querySelector('[data-test-dock] [data-roy-codex-context-dock]')));
  assert.equal(ui.container.querySelector('[data-test-toolbar] [data-roy-codex-context-dock]'),null);
  const dock=ui.container.querySelector('[data-test-dock]');assert.equal(dock.children[0].textContent,'106K tok · cache 78%');assert.ok(dock.children[1].matches('[data-roy-codex-context-dock]'));assert.ok(dock.children[1].querySelector('svg'));
  const nativeProps={...props,placement:'dock',useProjection:key=>key==='contextPressure'?{contextWindow:1000,projectedTokens:200}:key==='tokenUsage'?tokenUsage:null};
  ui.rerender(React.createElement(CodexRelayControls,nativeProps));assert.equal(ui.container.querySelector('[data-roy-codex-context-dock]'),null,'official measured context meter remains sole owner when available');
  tokenUsage=null;ui.rerender(tree());assert.equal(ui.container.querySelector('[data-roy-codex-context-dock]'),null,'cleared usage restores the empty-session display');
 }finally{cleanup();dom.window.close();}
});
