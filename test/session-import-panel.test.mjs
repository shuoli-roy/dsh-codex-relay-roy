import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { JSDOM } from 'jsdom'
import { startClient, store } from './helpers/relay-client-fixture.mjs'

// This exercises the compiled settings entry (not a separately mounted imitation
// of the import tab). All fetches, RPCs and refreshes are offline test doubles.
const projectA = { workspaceId: 'alpha', title: 'Alpha', path: 'D:\\Mock Projects\\Alpha', sessionIds: [] }
const projectB = { workspaceId: 'beta', title: 'Beta', path: 'D:\\Mock Projects\\Beta', sessionIds: ['active'] }
const rows = [projectA, projectB]
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } })
const scan = (project = projectA) => ({ workspace: project, summary: { found: 4, existing: 1, ready: 2, recoverable: 1 },
  candidates: ['First draft', 'Second draft', 'Recovered draft'].map((title, i) => ({ id: `mock-${i}`, title, cwd: project.path,
    updatedAt: 1700000000, status: i === 2 ? 'recoverable' : 'ready' })) })
const account = { available: true, signedIn: false, account: null, allowedMethods: ['deviceCode'], pending: null, state: 'idle', canRefresh: false, canLogout: false }
const cli = { available: true, runtime: { distribution: 'Ubuntu', version: 'mock', executable: '/bin/codex', linuxHome: '/home/mock', codexHome: '/home/mock/.codex' },
  models: [], config: { model: null, effort: null, serviceTier: null, contextWindow: null, autoCompactTokenLimit: null, autoCompactScope: null } }

async function fixture(t, { items = rows, language = 'en', serve, refresh = async () => {} } = {}) {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost', pretendToBeVisual: true })
  for (const k of ['window','document','HTMLElement','Element','Node','MutationObserver']) globalThis[k] = dom.window[k]
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: dom.window.navigator }); globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const { render, fireEvent, waitFor, act, within } = await import('@testing-library/react')
  const requests = [], unexpected = [], refreshes = []
  const list = store({ items, phase:'ready', state:'idle', recentWorkspaceId: 'alpha' }); const current = store({ key: 'active' })
  const fail = (...args) => { unexpected.push(args); throw Error('Test forbids this request: '+args.join(' ')) }
  const client = startClient(dom, { workspaces: list, current, language, onRefresh: async () => { refreshes.push('sessions'); await refresh() },
    fetch: async (url, init) => {
      if (url === '/api/relay/codex/sync') return json({status:'not-imported'}) // existing open-session sync, not a scan/import
      if (url === '/api/relay/codex/status') return json({ state: 'connected', changedAt: 10,
        runtime: { source: 'wsl', distribution: 'Ubuntu', codexHome: '/home/mock/.codex', path: '/bin/codex', defaultCwd: '/work' } })
      if (url !== '/api/relay/codex/import' || init.method !== 'POST') return fail(url, init.method)
      const body = JSON.parse(init.body); requests.push(body); return serve ? serve(body) : fail(body.action)
    }, rpc: async (channel, method) => {
      if (channel === '/relay-codex-account' && method === 'status') return { ok: true, value: account }
      if (channel === '/relay-codex-cli' && method === 'read') return { ok: true, value: cli }
      return fail(channel, method)
    } })
  const entry = client.entries.find(e => e.options.name === 'plugins.bundle.config' && e.options.key === 'dsh-codex-relay')
  const face = entry.options.inject(); const props = { ...face, t: client.t }
  for (const [name, source] of Object.entries(face.hooks)) {
    props['use'+name[0].toUpperCase()+name.slice(1)] = selector => selector(React.useSyncExternalStore(source.subscribe, source.getSnapshot))
  }
  const element = () => React.createElement(entry.component, props)
  let ui = render(element())
  t.after(() => { try {
    ui.unmount(); client.dispose(); assert.deepEqual(unexpected, [])
    assert.equal(list.listenerCount, 0, 'dispose must release workspace subscriptions'); assert.equal(current.listenerCount, 0)
  } finally { dom.window.close() } })
  const settle = async () => act(async () => {})
  await settle()
  assert.deepEqual(requests, [], 'loading plugin settings (Account) cannot scan/import')
  const importTab = () => ui.getByRole('tab', { name: language === 'zh' ? /^会话导入/ : /^Session import/i })
  const open = () => fireEvent.click(importTab())
  const panel = () => within(ui.getByRole('tabpanel'))
  const dict = client.dictionaries['relay.codex'][language]
  return { get ui() { return ui }, list, client, dict, requests, refreshes, panel, importTab, open, fireEvent, waitFor, act, settle,
    remount() { ui.unmount(); ui = render(element()) }, click(name) { fireEvent.click(panel().getByRole('button', { name })) } }
}

test('built panel: opening either surface is passive; choose a workspace, scan, select exact threads, explicitly import, retain streamed feedback', async t => {
  let writer
  const f = await fixture(t, { serve: body => {
    if (body.action === 'scan') return json(scan())
    if (body.action === 'import') return new Response(new ReadableStream({ start(controller) { writer = controller } }))
    assert.fail(body.action)
  } })
  f.open(); await f.settle()
  assert.deepEqual(f.requests, [], 'opening Session import must not scan or mutate')
  const picker = f.panel().getByRole('combobox', { name: f.dict.importWorkspaceLabel })
  assert.equal(picker.value, 'beta', 'current session owner precedes recent Workspace')
  f.fireEvent.change(picker, {target:{value:'alpha'}})
  assert.ok(f.panel().getByText(projectA.path))
  assert.deepEqual(f.requests, [], 'workspace selection is not permission to scan')
  f.click(f.dict.importScanAction)
  await f.waitFor(() => assert.equal(f.panel().getAllByRole('checkbox').length, 3))
  assert.equal(f.panel().getByRole('status').textContent, f.client.t('importScanReady', {count:3}), 'announce completion without reading the entire list')
  assert.deepEqual(f.requests, [{ action:'scan', cwd:projectA.path }])
  f.click(f.dict.importClearSelection)
  const submit = () => f.panel().getByRole('button', {name: f.dict.importSelectedAction})
  assert.equal(submit().disabled, true, 'never send an empty selection as “import all”')
  for (const name of [/First draft/, /Recovered draft/]) f.fireEvent.click(f.panel().getByRole('checkbox', {name}))
  assert.equal(f.requests.length, 1)
  f.fireEvent.click(submit())
  assert.deepEqual(f.requests.at(-1), { action:'import', cwd:projectA.path, threadIds:['mock-0','mock-2'] })
  assert.deepEqual(f.refreshes, [])
  const progress = { completed:1, total:2, found:2, imported:1, existing:0, failed:0, failures:[] }
  const frame = value => writer.enqueue(new TextEncoder().encode(JSON.stringify(value)+'\n'))
  await f.act(async () => frame({ type:'progress', ...progress }))
  const meter = () => f.panel().getByRole('progressbar', { name: /.+/ })
  assert.equal(meter().value, 1); assert.equal(meter().max, 2)
  f.remount(); f.open(); await f.settle()
  assert.equal(meter().value, 1, 'leaving/reopening settings must not lose an in-flight job')
  assert.equal(f.requests.length, 2, 'reopening cannot start a second job')
  await f.act(async () => { frame({ type:'complete', result:{ found:2, imported:1, existing:0, failed:1, failures:[{thread:'mock-2', message:'Mock item unavailable'}] } }); writer.close() })
  assert.ok(f.panel().getByText(f.dict.importPartial)); assert.ok(f.panel().getByText('mock-2'))
  assert.deepEqual(f.refreshes, ['sessions'])
  assert.equal(f.requests.length, 2, 'partial import must not silently retry')
})

test('built panel: Chinese empty workspace guidance, no invented path, store updates do not trigger IO', async t => {
  const f = await fixture(t, { language:'zh', items:[] }); f.open(); await f.settle()
  assert.ok(f.panel().getByText(f.dict.importNoWorkspace))
  const scanButton = f.panel().queryByRole('button', {name:f.dict.importScanAction}); assert.ok(!scanButton || scanButton.disabled)
  await f.act(async () => f.list.set({ items:[projectA], recentWorkspaceId:'alpha' }))
  assert.equal(f.panel().getByRole('combobox', {name:f.dict.importWorkspaceLabel}).value, 'alpha'); assert.ok(f.panel().getByText(projectA.path))
  assert.deepEqual(f.requests, [])
})

test('built panel: distinguish a pending or failed workspace catalog from ready-empty, and fence stale rows', async t => {
  const f = await fixture(t, { serve: () => json(scan(projectB)) }); f.open(); await f.settle()
  await f.act(async () => f.list.set({ items:[], phase:'pending', state:'loading' }))
  assert.ok(f.panel().getByText(f.dict.importCatalogLoading)); assert.equal(f.panel().queryByText(f.dict.importNoWorkspace), null)
  assert.equal(f.panel().getByRole('button', {name:f.dict.importScanAction}).disabled, true)
  await f.act(async () => f.list.set({ items:rows, phase:'ready', state:'idle' }))
  f.click(f.dict.importScanAction); await f.panel().findByRole('button', {name:f.dict.importSelectedAction})
  await f.act(async () => f.list.set({ items:rows, phase:'ready', state:'error' }))
  assert.ok(f.panel().getByText(f.dict.importCatalogError)); assert.equal(f.panel().queryByRole('checkbox'), null)
  assert.equal(f.panel().getByRole('button', {name:f.dict.importScanAction}).disabled, true)
  await f.act(async () => f.list.set({ items:rows, phase:'ready', state:'idle' }))
  assert.equal(f.panel().queryByRole('checkbox'), null); assert.deepEqual(f.requests, [{action:'scan',cwd:projectB.path}])
})

test('built panel: announce scan errors, retry read-only, never import stale results after changing target', async t => {
  let attempt = 0, finish
  const f = await fixture(t, { serve: () => ++attempt === 1 ? json({message:'Mock scan failure'}, 503) : new Promise(resolve => { finish = resolve }) })
  f.open(); f.click(f.dict.importScanAction)
  await f.waitFor(() => assert.ok(f.panel().getByRole('alert').textContent.trim()))
  assert.deepEqual(f.requests, [{ action:'scan', cwd:projectB.path }]); assert.deepEqual(f.refreshes, [])
  f.click(f.dict.importRescanAction)
  const picker = f.panel().getByRole('combobox', {name:f.dict.importWorkspaceLabel})
  f.fireEvent.change(picker,{target:{value:'alpha'}})
  await f.act(async () => finish(json(scan(projectB))))
  assert.equal(f.panel().queryAllByRole('checkbox').length, 0, 'old Beta results must not be offered for Alpha')
  assert.deepEqual(f.requests.map(r => [r.action,r.cwd]), [['scan',projectB.path],['scan',projectB.path]])
})

test('built panel: truncated import stream reports an error, and retry only rescans', async t => {
  const f = await fixture(t, { serve: body => body.action === 'scan' ? json(scan(projectB)) : new Response('') })
  f.open(); f.click(f.dict.importScanAction)
  const submit = await f.panel().findByRole('button', {name:f.dict.importSelectedAction}); f.fireEvent.click(submit)
  await f.waitFor(() => assert.ok(f.panel().getByRole('alert').textContent.trim()))
  assert.equal(f.panel().queryByText(f.dict.importComplete), null)
  assert.deepEqual(f.requests.map(r => r.action), ['scan','import']); assert.deepEqual(f.refreshes, [])
  f.click(f.dict.importRescanAction); await f.settle()
  assert.deepEqual(f.requests.map(r => r.action), ['scan','import','scan'])
})

test('built panel: a refresh failure after a successful import preserves the outcome and does not repeat the write', async t => {
  const result = { found:3, imported:3, existing:0, failed:0, failures:[] }
  const f = await fixture(t, { serve: body => body.action === 'scan' ? json(scan(projectB)) : new Response(JSON.stringify({type:'complete', result})+'\n'),
    refresh: async () => { throw Error('Mock list refresh unavailable') } })
  f.open(); f.click(f.dict.importScanAction)
  const submit = await f.panel().findByRole('button', {name:f.dict.importSelectedAction}); f.fireEvent.click(submit)
  await f.waitFor(() => assert.ok(f.panel().getByText(f.dict.importComplete)))
  assert.ok(f.panel().getByRole('alert').textContent.trim()); assert.deepEqual(f.refreshes,['sessions'])
  assert.deepEqual(f.requests.map(r => r.action), ['scan','import'])
})
