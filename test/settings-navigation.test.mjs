import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild-wasm'
import { JSDOM } from 'jsdom'
const require = createRequire(import.meta.url)
const root = new URL('../', import.meta.url)

// Behavioral unit tests only: these are not screenshots or visual acceptance.
test('settings tabs preserve drafts, keyboard navigation and pending login; unmount releases styles and checks', async () => {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost', pretendToBeVisual: true })
  for (const k of ['window','document','HTMLElement','Element','Node','MutationObserver']) globalThis[k] = dom.window[k]
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true })
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const built = await esbuild.build({ absWorkingDir: fileURLToPath(root),
    entryPoints: ['src/client/CodexCard.tsx'], bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic',
    write: false, external: ['react','react/jsx-runtime','@deepseek-ai/*'] })
  const module = { exports: {} }
  vm.runInThisContext('(function(require,module,exports){'+built.outputFiles[0].text+'\n})')(require,module,module.exports)
  const React = require('react')
  const { render, fireEvent, cleanup, act } = await import('@testing-library/react')
  let reads = 0, paused = 0, writes = 0
  const pending = []
  const state = { available:true, writable:true, activeProfile:null, profiles:[], activeProfileId:'',
    wslSelected:true, runtimeApplied:true, modelsRefreshing:false, modelsRefreshStatus:'idle', cliLoading:false, dirty:false,
    cli:null, cliValues:{model:'gpt-example',effort:'high',serviceTier:'default'}, contextValues:{contextWindow:'',autoCompactTokenLimit:'',autoCompactScope:''},
    wslDistribution:'Ubuntu',wslCodexExecutable:'/bin/codex',wslCodexHome:'/home/mock/.codex',wslDefaultCwd:'/work' }
  const rpcCalls = []
  const props = { useCodexCard: select => select(state), t: key => key, loadCli:()=>{reads++},pauseRuntimeChecks:()=>{paused++},
    setLoginPending:v=>pending.push(v),saveProfile:()=>{writes++},activateProfile:()=>{writes++},removeProfile:()=>{writes++},
    accountRpc: { call: async (_channel,method) => { rpcCalls.push(method); return {ok:true,value:{available:true,signedIn:false,account:null,allowedMethods:['deviceCode'],pending:null,state:'idle',canRefresh:false,canLogout:false}} } } }
  const ui = render(React.createElement(module.exports.CodexCard, props))
  try {
    await act(async()=>{})
    assert.equal(reads,1)
    const tabs = ui.getAllByRole('tab')
    assert.deepEqual(tabs.map(tab=>tab.id), ['account','models','network','connection','import'].map(id=>'roy-relay-tab-'+id))
    assert.equal(ui.getByRole('tabpanel').id,'roy-relay-panel-account')
    assert.equal(ui.container.querySelectorAll('[role="tabpanel"]').length,5)
    for (const tab of tabs) {
      const panel = document.getElementById(tab.getAttribute('aria-controls'))
      assert.equal(panel?.getAttribute('aria-labelledby'),tab.id)
      assert.equal(tab.tabIndex,tab.getAttribute('aria-selected')==='true' ? 0 : -1)
    }
    assert.equal(ui.queryByRole('button',{name:/runtimeExpand/}),null)
    assert.ok(ui.container.querySelector('style[data-roy-relay-settings-styles]'))
    fireEvent.click(ui.getByRole('button',{name:'accountProfilesAdd'}))
    const draft = ui.getByLabelText('accountProfilesName')
    fireEvent.change(draft,{target:{value:'Unsaved account'}})
    const initialCalls = rpcCalls.length
    const accountTab = ui.getByRole('tab',{name:/^studioAccount/})
    fireEvent.keyDown(accountTab,{key:'ArrowRight'})
    assert.equal(document.activeElement.id,'roy-relay-tab-models')
    assert.equal(ui.getByRole('tabpanel').id,'roy-relay-panel-models')
    fireEvent.keyDown(document.activeElement,{key:'End'})
    assert.equal(document.activeElement.id,'roy-relay-tab-import')
    assert.equal(ui.getByRole('tabpanel').id,'roy-relay-panel-import')
    assert.equal(tabs[4].getAttribute('aria-selected'),'true')
    assert.equal(tabs[4].tabIndex,0)
    fireEvent.keyDown(document.activeElement,{key:'ArrowRight'})
    assert.equal(document.activeElement.id,'roy-relay-tab-account')
    assert.equal(ui.getByLabelText('accountProfilesName'),draft,'switching tabs must retain component identity')
    assert.equal(draft.value,'Unsaved account')
    assert.equal(writes,0)
    assert.equal(reads,1,'tab changes must not restart CLI reads')
    assert.equal(rpcCalls.length,initialCalls,'tab changes must not restart account requests')
    assert.equal(paused,0)
    state.profileActiveChanging=true
    ui.rerender(React.createElement(module.exports.CodexCard,props))
    assert.ok(ui.getByText('authSwitching'))
    assert.ok(!ui.queryByText('runtimeAwaitingApply'))
    assert.ok(!ui.queryByText('studioConnectionRequired'))
    state.profileActiveChanging=false
    state.cliDirty=true; state.dirty=true
    ui.rerender(React.createElement(module.exports.CodexCard,props))
    assert.match(ui.getByRole('tab',{name:/^studioModels/}).textContent,/runtimeUnsaved/)
    assert.match(ui.getByRole('tab',{name:/^studioConnection/}).textContent,/runtimeUnsaved/)
    state.writable=false
    ui.rerender(React.createElement(module.exports.CodexCard,props))
    assert.equal(ui.getByLabelText('accountProfilesName').disabled,true)
    assert.equal(ui.getByRole('button',{name:'accountProfilesAdd'}).disabled,true)
    ui.unmount()
    assert.equal(paused,1)
    assert.equal(ui.container.querySelector('style'),null)
    assert.equal(pending.at(-1),false)
  } finally { cleanup(); dom.window.close() }
})

test('settings stylesheet uses inspected tokens only and is scoped to its React subtree',()=>{
  const styles=fs.readFileSync(new URL('src/client/RelaySettingsStyles.tsx',root),'utf8')
  const allowed=new Set(['bg-base','bg-layer-1','bg-layer-2','border-l2','brand-primary','label-primary','label-secondary','state-success-primary','state-error-primary'])
  for(const [,token] of styles.matchAll(/var\(--dsw-alias-([\w-]+)\)/g))assert.ok(allowed.has(token),token)
  assert.doesNotMatch(styles,/#[0-9a-fA-F]{3,8}\b|rgba?\(|document\.|window\./)
  assert.match(styles,/\[hidden\].*display:none !important/)
  for(const file of ['CodexCard.tsx','CodexAccountProfiles.tsx','CodexRelayLogin.tsx','NetworkProxyPanel.tsx','AccountQuota.tsx','WorkspaceImportAction.tsx']){
    const text=fs.readFileSync(new URL('src/client/'+file,root),'utf8')
    assert.doesNotMatch(text,/import \{[^\n]+\} from '@deepseek-ai\/dsh-client/,'No runtime Harness UI imports in settings components')
    assert.doesNotMatch(text,/from '\.\/[^']+\.module\.css'/,'No factory-side stylesheet injection in settings components')
  }
})
