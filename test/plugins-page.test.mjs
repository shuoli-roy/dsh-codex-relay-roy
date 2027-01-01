// Behavioral tests against the real built client artifact. The optional remote
// is a small in-memory double: no network, profile, plugin install or real
// GitHub request is performed. These are not screenshots or visual acceptance.
import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { JSDOM } from 'jsdom'
import { startClient } from './helpers/relay-client-fixture.mjs'

const SHA = 'a'.repeat(40)
const NEXT = 'b'.repeat(40)
const TAGS_URL = 'https://api.github.com/repos/shuoli-roy/dsh-codex-relay/tags?per_page=100'
const RELAY = { kind: 'bundle', pkg: { name: 'dsh-codex-relay' } }

function makeDom() {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost', pretendToBeVisual: true })
  for (const key of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'MutationObserver']) globalThis[key] = dom.window[key]
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true })
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  return dom
}

function createRemote(version = '0.4.0') {
  const calls = []
  return {
    calls,
    pluginManager: {
      async listBundles(options) {
        calls.push(['listBundles', options])
        return {
          ok: true,
          value: [{
            name: 'dsh-codex-relay', version, installed: true, availability: 'readable', enabled: true,
            update: 'git', source: `git+https://github.com/shuoli-roy/dsh-codex-relay.git#${SHA}`, official: false,
          }],
        }
      },
      async updateBundle(...args) {
        calls.push(['updateBundle', ...args])
        return { ok: true, value: { step: 'install', result: { application: 'applied', changed: true } } }
      },
    },
    $on() { return () => {} },
  }
}

test('Relay registers its settings page on the Plugins page and no longer in Settings', () => {
  const dom = makeDom()
  const f = startClient(dom)
  try {
    const opts = f.entries.map(entry => entry.options)
    assert.equal(opts.some(option => option.name === 'settings.section'), false, 'no Settings section may be registered')
    const bundle = f.entries.find(entry => entry.options.name === 'plugins.bundle.config')
    const row = f.entries.find(entry => entry.options.name === 'plugins.row.config')
    assert.equal(bundle.options.key, 'dsh-codex-relay')
    assert.equal(row.options.key, 'dsh-codex-relay#relay-codex-host')
    assert.equal(bundle.options.locale, 'relay.codex')
    assert.equal(row.options.locale, 'relay.codex')
    assert.equal(bundle.component, row.component, 'the bundle page and the row page render the same CodexCard')
    const sections = f.entries.filter(entry => entry.options.name === 'plugins.bundle.settings')
    assert.deepEqual(sections.map(entry => [entry.options.id, entry.options.order]), [['dsh-codex-relay-advanced-debug', 90]])
    // Without a remote/pluginManager the updater must no-op; Relay still loads.
    assert.equal(opts.some(option => option.name === 'plugins.detail.actions'), false)
    assert.equal(sections.some(entry => entry.options.id.includes('github-update-panel')), false)
    // Header guard and the hidden utility action keep their existing behavior.
    assert.ok(opts.some(option => option.name === 'conversation.session.header.actions' && option.id === 'relay-codex-advanced-debug-guard'))
    assert.ok(opts.some(option => option.name === 'conversation.session.header.utilities' && option.id === 'session-log-download'))
  } finally {
    f.dispose()
    dom.window.close()
  }
})

test('advanced debug is a bundle settings section rendered only for the Relay plugin page', async () => {
  const dom = makeDom()
  const f = startClient(dom, { fetch: () => new Promise(() => {}) })
  const { render, fireEvent, cleanup } = await import('@testing-library/react')
  try {
    const entry = f.entries.find(candidate => candidate.options.id === 'dsh-codex-relay-advanced-debug')
    assert.ok(entry)
    const face = entry.options.inject()
    const source = face.hooks.advancedDebug
    const props = {
      ...face,
      t: f.t,
      useAdvancedDebug: selector => selector(React.useSyncExternalStore(source.subscribe, source.getSnapshot, source.getSnapshot)),
    }
    // Other bundles never see Relay's section. The row page does not render
    // plugins.bundle.settings, but must not render the section either.
    let ui = render(React.createElement(entry.component, { ...props, subject: { kind: 'bundle', pkg: { name: 'another-plugin' } } }))
    assert.equal(ui.container.innerHTML, '')
    ui.unmount()
    ui = render(React.createElement(entry.component, { ...props, subject: { kind: 'row', pkg: { name: 'dsh-codex-relay' }, row: { rowId: 'relay-codex-host' } } }))
    assert.equal(ui.container.innerHTML, '')
    ui.unmount()
    // The Relay bundle page shows the real switch, injected hooks and copy.
    ui = render(React.createElement(entry.component, { ...props, subject: RELAY }))
    const toggle = ui.getByRole('switch', { name: f.t('advancedDebug') })
    assert.equal(toggle.checked, false)
    fireEvent.click(toggle)
    assert.equal(source.getSnapshot(), true)
    assert.equal(toggle.checked, true)
    ui.unmount()
  } finally {
    cleanup()
    f.dispose()
    dom.window.close()
  }
})

test('the native Git updater registers Plugins slots wired to dsh-codex-relay only', async () => {
  const dom = makeDom()
  const remote = createRemote()
  const tags = [{ name: 'v0.4.0', sha: SHA }, { name: 'v0.5.0', sha: NEXT }]
  const fetches = []
  const f = startClient(dom, {
    remote,
    fetch: async (url, init) => {
      fetches.push([url, init])
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => tags }
    },
  })
  const { render, fireEvent, waitFor, cleanup, act } = await import('@testing-library/react')
  try {
    const action = f.entries.find(entry => entry.options.name === 'plugins.detail.actions')
    assert.equal(action.options.id, 'dsh-codex-relay-github-update-action')
    assert.equal(action.options.order, 35)
    const panel = f.entries.find(entry => entry.options.name === 'plugins.bundle.settings' && entry.options.id === 'dsh-codex-relay-github-update-panel')
    assert.equal(panel.options.order, 5)
    const sectionIds = f.entries.filter(entry => entry.options.name === 'plugins.bundle.settings').map(entry => entry.options.id).sort()
    assert.deepEqual(sectionIds, ['dsh-codex-relay-advanced-debug', 'dsh-codex-relay-github-update-panel'])
    assert.ok(f.injectedSlots.includes('plugins.detail.actions'))
    assert.ok(f.injectedSlots.includes('plugins.bundle.settings'))

    // A different package's page must not trigger a check or render a control.
    let ui = render(React.createElement(action.component, { subject: { kind: 'bundle', pkg: { name: 'dsh-codex-connect' } } }))
    await act(async () => {})
    assert.equal(ui.container.textContent, '')
    assert.deepEqual(remote.calls, [])
    assert.equal(fetches.length, 0)
    ui.unmount()

    // The Relay page checks the tagged GitHub releases and can install the
    // newest stable tag through DSH's native plugin manager. The detail action
    // offers the same update at the head of the page.
    ui = render(React.createElement(action.component, { subject: RELAY }))
    await waitFor(() => assert.match(ui.container.textContent, /Update to v0\.5\.0/))
    assert.equal(remote.calls[0][0], 'listBundles')
    assert.equal(remote.calls[0][1].names.length, 1)
    assert.equal(remote.calls[0][1].names[0], 'dsh-codex-relay')
    assert.equal(fetches[0][0], TAGS_URL)
    ui.unmount()
    ui = render(React.createElement(panel.component, { subject: RELAY }))
    await waitFor(() => assert.match(ui.container.textContent, /Plugin updates/))
    fireEvent.click(ui.getByRole('button', { name: 'Update to v0.5.0' }))
    await waitFor(() => assert.equal(remote.calls.length, 2))
    assert.equal(remote.calls[1][0], 'updateBundle')
    assert.equal(remote.calls[1][1], 'dsh-codex-relay')
    assert.equal(remote.calls[1][2], '0.5.0')
    assert.equal(remote.calls[1][3].spec, `git+https://github.com/shuoli-roy/dsh-codex-relay.git#${NEXT}`)
    assert.equal(typeof remote.calls[1][3].requestId, 'string')
    await waitFor(() => assert.match(ui.container.textContent, /Updated to v0\.5\.0/))
    ui.unmount()
  } finally {
    cleanup()
    f.dispose()
    dom.window.close()
  }
})
