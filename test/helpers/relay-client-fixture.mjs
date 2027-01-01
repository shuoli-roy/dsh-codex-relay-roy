// Offline harness for the actual exported browser factory. No real fetch,
// session controller, navigation, or config mutation is available in the VM.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
export const root = new URL('../../', import.meta.url)
export const pkg = JSON.parse(fs.readFileSync(new URL('package.json', root), 'utf8'))
export function store(value) {
  const listeners = new Set()
  return { getSnapshot: () => value, subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn) },
    set(next) { value = next; for (const fn of listeners) fn() }, get listenerCount() { return listeners.size } }
}
const denied = () => { throw Error('Unexpected operation on a mocked host') }
export function startClient(dom, { fetch = denied, rpc = denied, onRefresh = denied,
  workspaces = store({ items: [] }), current = store({ key: undefined }), language = 'en',
  directoryFor = denied, stockEntries = [], sidebarRight, sidebarRightTabs, sessionRows = {},
  // Supplying the optional remote/pluginManager pair lets the bundled GitHub
  // updater install its Plugins-page slots. Without it the updater must no-op.
  remote } = {}) {
  let loaded
  dom.window.__ModuleLoader__ = { load(entry) {
    assert.equal(entry.id, pkg.name)
    loaded = entry.factory(id => id === '@deepseek-ai/dsh-client-store' ? { createSnapshotStore: store } :
      // The real rc.5 runtime still exposes Tooltip. A passthrough is enough
      // for these functional tests; do not synthesize missing primitive exports.
      id === '@deepseek-ai/dsh-client-ui-primitives' ? { Tooltip: ({ children }) => children } : require(id))
  } }
  vm.runInNewContext(fs.readFileSync(process.env.ROY_CLIENT_ARTIFACT ?? new URL(pkg.exports['./client'], root), 'utf8'), {
    window: dom.window, document: dom.window.document, localStorage: dom.window.localStorage, fetch,
    console, setTimeout, clearTimeout, AbortController, TextDecoder, URL, Intl,
  }, { filename: 'exported-relay-client.js' })
  assert.equal(dom.window.document.head.querySelectorAll('style').length, 0, 'module evaluation must not leak styles')
  assert.equal(typeof loaded.apply, 'function'); assert.ok(loaded.inject.includes('configForms'))
  const effects = [], entries = [], injectedSlots = [], events = [], definitions = new Map(), forms = [], dictionaries = {}
  // Just enough of the public list ledger to activate the optional stats
  // bridge with a supplied stock row. This does not emulate Slot rendering.
  const listeners = new Map()
  const ledger = name => [...stockEntries, ...entries].filter(row => row.options.name === name)
  const notify = name => { for (const listener of listeners.get(name) ?? []) listener() }
  const form = store({ status: 'ready', writable: true, revision: '1', base: {}, user: {}, value: { codexCommand: 'wsl',
    wslDistribution: 'Ubuntu', wslCodexExecutable: '/bin/codex', wslCodexHome: '/home/mock/.codex', wslDefaultCwd: '/work' } })
  form.mutate = denied
  const translate = ns => (key, args = {}) => { const text = dictionaries[ns]?.[language]?.[key]; assert.equal(typeof text, 'string', key)
    return text.replace(/\{(\w+)\}/g, (_, name) => args[name] ?? `{${name}}`) }
  const ctx = { sidebarRight, sidebarRightTabs, remote, 'remote:pluginManager': remote?.pluginManager,
    sessions: { list: store({ byId: sessionRows }), refresh: onRefresh }, workspaces: { list: workspaces },
    uiSession: { adapter: { current } }, uiWorkspace: { openSession: denied }, connection: { rpc: { call: rpc } },
    configForms: { get: ns => { forms.push(ns); return form } }, modelDirectories: { directoryFor },
    uiConversation: { events: { register(definition) { events.push(definition.kind); definitions.set(definition.kind,definition); return () => definitions.delete(definition.kind) } } },
    locale: { register(ns, value) { dictionaries[ns] = value; return () => {} }, bind: translate },
    slots: { inject(name, fn) { injectedSlots.push(name); const dispose = fn(); if (typeof dispose === 'function') effects.push(dispose); return () => {} },
      register(options, component) {
        const row = { options, component, locale: options.locale, inject: options.inject }
        entries.push(row); notify(options.name)
        return () => { const index = entries.indexOf(row); if (index >= 0) { entries.splice(index, 1); notify(options.name) } }
      }, entries: ledger,
      entriesOfSlot(name) {
        const ordered = ledger(name).sort((a, b) => (a.options.priority ?? 0) - (b.options.priority ?? 0))
        return ordered.filter((row, index) => ordered.findIndex(candidate => candidate.options.id === row.options.id) === index)
      },
      subscribe(name, listener) {
        const set = listeners.get(name) ?? new Set(); listeners.set(name, set); set.add(listener)
        return () => { set.delete(listener); if (set.size === 0) listeners.delete(name) }
      },
    },
    get(name) { return this[name] }, effect(fn) { const dispose = fn(); if (typeof dispose === 'function') effects.push(dispose) },
    inject(names, fn) { const dispose = names.every(name => this[name]) ? fn(this) : undefined; return { dispose() { if (typeof dispose === 'function') dispose() } } },
  }
  const dispose = loaded.apply(ctx)
  return { entries, injectedSlots, forms, events, definitions, dictionaries, form, t: translate('relay.codex'),
    dispose() { dispose?.(); for (const fn of effects.reverse()) fn() } }
}
