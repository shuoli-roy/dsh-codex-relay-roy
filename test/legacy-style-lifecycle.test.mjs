import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import * as esbuild from 'esbuild-wasm'
import { JSDOM } from 'jsdom'
const root=new URL('../',import.meta.url)
const require=createRequire(import.meta.url)

test('legacy CSS data stays byte-identical to active modules and every consumer has a React owner',()=>{
 const registry=JSON.parse(fs.readFileSync(new URL('src/client/legacy-style-data.json',root),'utf8'))
 for(const [name,text] of Object.entries(registry))assert.equal(text,fs.readFileSync(new URL(`src/client/${name}.module.css`,root),'utf8'))
 for(const file of ['AdvancedDebug','CodexActivityView','CodexRelayControls','CodexStatsPills','CodexStatus','DshCodexContextMeter','NativeTurnRate','WorkspaceImportAction']){
  const text=fs.readFileSync(new URL(`src/client/${file}.tsx`,root),'utf8')
  assert.match(text,/<LegacyStyles name="/)
 }
 const build=fs.readFileSync(new URL('scripts/build.mjs',root),'utf8')
 assert.doesNotMatch(build,/document\.|createElement\('style'\)/)
})

test('styles have no factory side effects; independent roots and remounts cleanly own their style nodes',async()=>{
 const dom=new JSDOM('<!doctype html><html><head></head><body></body></html>')
 for(const key of ['window','document','HTMLElement','Element','Node','MutationObserver'])globalThis[key]=dom.window[key]
 Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true})
 globalThis.IS_REACT_ACT_ENVIRONMENT=true
 const built=await esbuild.build({absWorkingDir:fileURLToPath(root),entryPoints:['src/client/LegacyStyles.tsx'],bundle:true,platform:'node',format:'cjs',write:false,jsx:'automatic',external:['react','react/jsx-runtime']})
 const mod={exports:{}}
 vm.runInThisContext('(function(require,module,exports){'+built.outputFiles[0].text+'\n})')(require,mod,mod.exports)
 const React=require('react')
 const {render,cleanup}=await import('@testing-library/react')
 const element=()=>React.createElement(mod.exports.LegacyStyles,{name:'AdvancedDebug'})
 try{
  assert.equal(document.querySelectorAll('style').length,0)
  const first=render(element()),second=render(element())
  assert.equal(document.head.querySelectorAll('style').length,0)
  assert.equal(document.body.querySelectorAll('[data-roy-relay-style]').length,2)
  const css=second.container.textContent
  first.unmount()
  assert.equal(document.body.querySelectorAll('[data-roy-relay-style]').length,1)
  assert.equal(second.container.textContent,css,'one owner unmounting must not remove another root styles')
  second.unmount()
  assert.equal(document.querySelectorAll('style').length,0)
  const next=render(element());assert.equal(next.container.textContent,css);next.unmount()
  assert.equal(document.querySelectorAll('style').length,0)
 }finally{cleanup();dom.window.close()}
})
