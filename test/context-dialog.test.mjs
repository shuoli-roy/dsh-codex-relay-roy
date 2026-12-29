import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { JSDOM } from 'jsdom'
import { startClient, store } from './helpers/relay-client-fixture.mjs'

// Offline functional test: use the existing fixture to load package.exports['./client']
// (or ROY_CLIENT_ARTIFACT), not a separately bundled source component. JSDOM
// checks DOM/state/CSS contracts only; it does not measure browser placement.
const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', {
  url: 'http://localhost', pretendToBeVisual: true,
})
const globals = new Map()
for (const key of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'MutationObserver', 'navigator', 'IS_REACT_ACT_ENVIRONMENT']) {
  globals.set(key, Object.getOwnPropertyDescriptor(globalThis, key))
  Object.defineProperty(globalThis, key, {
    value: key === 'IS_REACT_ACT_ENVIRONMENT' ? true : dom.window[key], configurable: true, writable: true,
  })
}
const { createElement: h } = createRequire(import.meta.url)('react')
const { act, render, cleanup, fireEvent, waitFor } = await import('@testing-library/react')
after(async () => {
  cleanup()
  // Let React's deferred scheduler callbacks settle before removing window.
  await act(async () => { await new Promise(resolve => setImmediate(resolve)) })
  dom.window.close()
  for (const [key, descriptor] of globals) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor)
    else delete globalThis[key]
  }
})

const DOCK = 'conversation.composer.dock'
const nativeMarker = '[data-roy-codex-context-dock]'
const placementStyle = '[data-roy-relay-anchored-dialog-style]'
const stockPressure = Object.freeze({ contextWindow: 100_000, projectedTokens: 8_300_000 })
const measured = Object.freeze({ kind: 'measured', usedTokens: 80_000, contextWindow: 100_000, percent: 80 })
const estimated = Object.freeze({ kind: 'estimated', source: 'codex-compaction-recompute', usedTokens: 15_000, contextWindow: 100_000, percent: 15 })
const oversized = Object.freeze({ kind: 'measured', usedTokens: 150_000, contextWindow: 100_000, percent: 100 })
const stockUsage = Object.freeze({ uncachedInputTokens: 4000, cacheReadTokens: 12_000, outputTokens: 1000 })
const stockStats = Object.freeze({ turns: 2, steps: 3, decodeMs: 100, decodeTokens: 548 })
const nativeRate = Object.freeze({ state: 'available', outputTokens: 3000, durationMs: 60_000, tokensPerSecond: 50 })

// rc.5 InputBar.tsx places the stock ContextMeter span directly after the
// list slot within [data-composer-dock]. Its actual trigger has dialog ARIA,
// a 14px SVG and radius 5.5; statistics have separate non-meter controls.
function StockRing() {
  return h('span', { 'data-stock-ring': '' }, h('button', { 'aria-haspopup': 'dialog', 'aria-label': '100% stock context' },
    h('svg', { viewBox: '0 0 14 14', 'aria-hidden': true }, h('circle', { r: 5.5 }), h('circle', { r: 5.5 })),
    h('span', null, '100%')))
}
function StockStats(props) {
  assert.equal(props.useProjection('contextPressure'), stockPressure)
  assert.equal(props.useProjection('tokenUsage'), stockUsage)
  const stats = props.useProjection('sessionStats')
  return h('div', { 'data-composer-stats': '' },
    h('button', { 'aria-haspopup': 'dialog' }, '2 turns · 3 steps'),
    h('button', { 'aria-haspopup': 'dialog' }, '17K tok · cache 75%'),
    stats.decodeTokens > 0 && h('span', null, 'Stock historical speed'))
}
const makeStockEntry = () => ({
  options: { name: DOCK, id: 'stats', order: 0 }, locale: 'chat', inject: () => ({}), component: StockStats,
})
const contextResponse = (sessionId, context) => ({ sessionId, context, hasNativeHistory: true, model: 'actual-cli-model' })
const json = value => ({ ok: true, json: async () => value })
const directoryFor = id => ({ store: store({ current: { provider: id === 'connect' ? 'openai-codex' : 'external-provider', model: 'selected-model' } }) })
function renderEntry(entry, fixture, props) {
  return h(entry.component, { ...props, t: fixture.t, ...entry.options.inject?.(props.sessionId) })
}
function isVisible(element) {
  for (let el = element; el; el = el.parentElement) {
    if (window.getComputedStyle(el).display === 'none') return false
  }
  return true
}
function assertPanelContract(panel, button) {
  assert.equal(panel.parentElement, document.body, 'popover escapes the clipping/transform context')
  assert.equal(button.getAttribute('aria-controls'), panel.id)
  assert.equal(button.getAttribute('aria-expanded'), 'true')
  assert.equal(document.activeElement, panel, 'focus enters the open nonmodal dialog')
  assert.equal(panel.getAttribute('tabindex'), '-1')
  assert.ok(panel.hasAttribute('data-roy-relay-anchored-dialog'))
  const anchorName = panel.style.positionAnchor || panel.style.getPropertyValue('position-anchor')
  assert.match(anchorName, /^--roy-relay-/)
  let anchor = button.parentElement
  while (anchor && !anchor.style.anchorName && !anchor.style.getPropertyValue('anchor-name')) anchor = anchor.parentElement
  assert.ok(anchor, 'trigger has an anchor container')
  assert.equal(anchor.style.anchorName || anchor.style.getPropertyValue('anchor-name'), anchorName)
  return anchorName
}

// Keep the original theme/spacing intent under test independently of browser layout.
test('context popup CSS keeps an opaque DSH surface and blue progress fill', () => {
  const css = fs.readFileSync(new URL('../src/client/DshCodexContextMeter.module.css', import.meta.url), 'utf8')
  const panel = css.match(/\.JOjdMa_panel\{([^}]+)\}/)[1]
  for (const rule of ['z-index:1100', 'background:var(--dsw-alias-bg-layer-1)', 'border-radius:var(--dsw-radius-lg)',
    'box-shadow:var(--dsw-elevation-prominent)', 'padding:16px', 'line-height:18px']) assert.ok(panel.includes(rule), rule)
  assert.doesNotMatch(panel, /position:absolute|gradient/)
  assert.match(css, /\.JOjdMa_segment\{background:var\(--dsw-static-blue-450\)/)
})

test('compiled registered context dock: one Relay ring, real telemetry states, accessible anchored popup', async () => {
  const context = store(measured)
  let holdFirst
  const firstRead = new Promise(resolve => { holdFirst = resolve })
  const reads = []
  const f = startClient(dom, { directoryFor, fetch: async (url, options) => {
    reads.push({ url, options })
    const body = contextResponse('relay', context.getSnapshot())
    if (reads.length === 1) await firstRead
    return json(body)
  } })
  const row = f.entries.find(e => e.options.name === DOCK && e.options.id === 'roy-codex-context')
  assert.ok(row, 'package registers the actual context dock')
  assert.equal(row.options.order, 10, 'registered after order-0 stock stats')
  assert.ok(f.entries.every(({ options }) => options.name === DOCK || options.id !== row.options.id))
  const billing = store(stockUsage)
  const sessions = { byId: { relay: { projectionValues: { agentPreset: 'relay-codex' } }, normal: { agentPreset: 'standard' } } }
  const props = id => ({ sessionId: id, useSessions: pick => pick(sessions),
    useProjection: (key, pick) => {
      const value = key === 'agentPreset' ? (id === 'normal' ? 'standard' : undefined)
        : key === 'tokenUsage' ? (id === 'relay' ? billing.getSnapshot() : stockUsage)
          : key === 'contextPressure' ? stockPressure : key === 'sessionStats' ? stockStats : undefined
      return pick ? pick(value) : value
    },
  })
  const tree = showRelay => h('main', null, h('button', { 'data-outside': '' }, 'Outside'),
    h('div', { 'data-case': 'relay', 'data-composer-dock': '', style: { transform: 'translateX(0)', overflow: 'hidden' } },
      h(StockStats, { useProjection: props('normal').useProjection }),
      showRelay && h('span', { 'data-slot-wrapper': '' }, renderEntry(row, f, props('relay'))), h(StockRing)),
    h('div', { 'data-case': 'normal', 'data-composer-dock': '' },
      h(StockStats, { useProjection: props('normal').useProjection }), renderEntry(row, f, props('normal')), h(StockRing)))
  try {
    const ui = render(tree(true))
    const relay = ui.container.querySelector('[data-case=relay]')
    const normal = ui.container.querySelector('[data-case=normal]')
    const button = relay.querySelector(`${nativeMarker} button`)
    const panel = () => document.querySelector('[role=dialog]')
    const progress = () => panel().querySelector('[role=progressbar]')
    const assertExclusiveRing = () => {
      assert.equal(relay.querySelectorAll(nativeMarker).length, 1)
      assert.ok(isVisible(button))
      assert.equal(isVisible(relay.querySelector('[data-stock-ring]')), false, 'hide only the competing stock ring')
      assert.equal(relay.querySelector('[data-stock-ring]').textContent, '100%', 'do not rewrite stock data')
      assert.ok(isVisible(relay.querySelector('[data-slot-wrapper]')))
      assert.ok(isVisible(relay.querySelector('[data-composer-stats] button')))
      assert.match(relay.querySelector('[data-composer-stats]').textContent, /17K tok · cache 75%/)
      assert.equal(normal.querySelector(nativeMarker), null)
      assert.ok(isVisible(normal.querySelector('[data-stock-ring]')))
      assert.ok(isVisible(normal.querySelector('[data-composer-stats] button')))
    }
    assert.match(button.getAttribute('aria-label'), /^Checking Codex context/)
    assertExclusiveRing()
    assert.equal(reads.length, 1, 'only the Relay context component reads telemetry')
    await act(async () => { holdFirst() })
    await waitFor(() => assert.equal(button.getAttribute('aria-label'), '80% of context used'))
    assert.equal(button.getAttribute('aria-expanded'), 'false')
    assert.equal(button.getAttribute('aria-haspopup'), 'dialog')
    assert.equal(button.querySelector('svg').getAttribute('viewBox'), '0 0 14 14')
    assert.equal(button.querySelectorAll('circle').length, 2)

    fireEvent.click(button)
    assertPanelContract(panel(), button)
    assert.equal(panel().getAttribute('aria-label'), 'Context usage')
    assert.match(panel().textContent, /80%.*~80K \/ 100K/)
    assert.doesNotMatch(panel().textContent, /8\.3M|System|Tools|Messages/)
    assert.equal(progress().getAttribute('aria-valuenow'), '80')
    const css = [...document.querySelectorAll(placementStyle)].map(style => style.textContent).join('\n')
    assert.match(css, /position\s*:\s*fixed/)
    assert.match(css, /anchor\(top\)[^;]*8px/)
    assert.match(css, /12px/)
    assert.match(css, /position-try-fallbacks\s*:/)
    assert.match(css, /overflow(?:-y)?\s*:\s*auto/)

    const refresh = async (next, label) => {
      context.set(next)
      billing.set({ ...billing.getSnapshot(), outputTokens: billing.getSnapshot().outputTokens + 1 })
      ui.rerender(tree(true))
      await waitFor(() => assert.match(button.getAttribute('aria-label'), label))
      assertExclusiveRing()
    }
    const assertUnknown = text => {
      assert.match(panel().textContent, text)
      assert.match(panel().textContent, /\?.*~— \/ —/)
      assert.doesNotMatch(panel().textContent, /\d+%|80K|15K|8\.3M/)
      assert.equal(button.querySelector('svg text').textContent, '?')
      assert.match(button.querySelectorAll('circle')[1].getAttribute('stroke-dasharray'), /^0 /)
      assert.equal(progress().getAttribute('aria-valuenow'), null)
      assert.equal(progress().childElementCount, 0)
    }
    await refresh({ kind: 'pending' }, /Codex is compacting context and waiting for a new usage reading/)
    assertUnknown(/Codex is compacting context and waiting for a new usage reading/)
    await refresh(estimated, /Post-compaction context estimate: ~15%/)
    assert.match(panel().textContent, /~15%.*~15K \/ 100K/)
    assert.match(panel().textContent, /Post-compaction estimate/)
    assert.match(button.getAttribute('aria-description'), /not a measured prompt/)
    assert.equal(progress().getAttribute('aria-valuenow'), '15')
    assert.equal(progress().firstElementChild.style.width, '15%')
    await refresh({ kind: 'unavailable' }, /No valid context sample/)
    assertUnknown(/No valid context sample/)
    await refresh(oversized, /^100% of context used$/)
    assert.match(panel().textContent, /100%.*~150K \/ 100K/, 'over-window figure is retained, not clamped')
    assert.equal(progress().getAttribute('aria-valuenow'), '100')
    assert.equal(progress().getAttribute('aria-valuemax'), '100')
    assert.equal(progress().firstElementChild.style.width, '100%')
    const [fill, circumference] = button.querySelectorAll('circle')[1].getAttribute('stroke-dasharray').split(' ').map(Number)
    assert.equal(fill, circumference, 'ring visual saturates at 100%')

    fireEvent.pointerDown(panel())
    assert.ok(panel(), 'interacting inside does not close the portal')
    fireEvent.keyDown(panel(), { key: 'Escape' })
    assert.equal(panel(), null)
    assert.equal(document.activeElement, button)
    assert.equal(button.getAttribute('aria-expanded'), 'false')
    assert.equal(button.getAttribute('aria-controls'), null)
    fireEvent.click(button)
    const outside = ui.container.querySelector('[data-outside]')
    outside.focus()
    fireEvent.pointerDown(outside)
    assert.equal(panel(), null)
    assert.equal(document.activeElement, outside, 'outside dismissal does not take focus back')
    fireEvent.click(button); assert.ok(panel())
    fireEvent.pointerDown(button); assert.ok(panel(), 'trigger is inside the anchored control')
    fireEvent.click(button); assert.equal(panel(), null, 'second click toggles closed')
    fireEvent.click(button); assert.ok(panel())
    ui.rerender(tree(false))
    assert.equal(panel(), null, 'unmount removes the open portal')
    assert.ok(isVisible(relay.querySelector('[data-stock-ring]')), 'stock visible again once Relay entry is removed')
    assert.equal(document.querySelector(placementStyle), null, 'component disposes render-owned placement style')
    assert.equal(reads.length, 5)
    for (const { url, options } of reads) {
      assert.equal(url, '/api/relay/codex/telemetry?view=context&sessionId=relay')
      assert.equal(options.method, 'GET')
    }
  } finally { holdFirst(); cleanup(); f.dispose() }
})

test('compiled registered stats bridge retains stock counts and opens both native and Connect dialogs', async () => {
  const reads = []
  const f = startClient(dom, { directoryFor, stockEntries: [makeStockEntry()], fetch: async (url, options) => {
    reads.push({ url, method: options.method })
    return json({ sessionId: 'relay', model: 'actual-cli-model', throughput: nativeRate })
  } })
  const row = f.entries.find(e => e.options.name === DOCK && e.options.id === 'stats')
  assert.ok(row, 'actual compiled artifact must activate the official-stats wrapper when its stock row exists')
  assert.equal(row.options.priority, -1)
  const tree = id => renderEntry(row, f, {
    sessionId: id, useChat: pick => pick({ order: [], nodes: { values: () => [] } }),
    useProjection: key => key === 'agentPreset' ? (id === 'relay' ? 'relay-codex' : 'standard')
      : key === 'sessionStats' ? stockStats : key === 'tokenUsage' ? stockUsage
        : key === 'contextPressure' ? stockPressure : undefined,
  })
  try {
    const ui = render(h('main', null, tree('relay'), tree('connect')))
    assert.equal(ui.container.querySelectorAll('[data-composer-stats]').length, 2)
    assert.match(ui.container.textContent, /2 turns · 3 steps17K tok · cache 75%/)
    assert.doesNotMatch(ui.container.textContent, /Stock historical speed/)
    const native = ui.container.querySelector('[data-native-turn-rate] button')
    await waitFor(() => assert.match(native.textContent, /Turn throughput 50 tok\/s/))
    fireEvent.click(native)
    const nativeDialog = document.querySelector('[role=dialog]')
    const nativeAnchor = assertPanelContract(nativeDialog, native)
    assert.match(nativeDialog.textContent, /actual-cli-model/)
    assert.doesNotMatch(nativeDialog.textContent, /selected-model/)
    fireEvent.keyDown(nativeDialog, { key: 'Escape' })
    assert.equal(document.activeElement, native)
    assert.equal(document.querySelector('[role=dialog]'), null)

    const connect = ui.getByText('DSH statistical rate pending').closest('button')
    fireEvent.click(connect)
    const connectDialog = document.querySelector('[role=dialog]')
    assert.notEqual(assertPanelContract(connectDialog, connect), nativeAnchor, 'anchors are unique across popups')
    assert.match(connectDialog.textContent, /Codex Connect.*selected-model/)
    fireEvent.pointerDown(document.body)
    assert.equal(document.querySelector('[role=dialog]'), null)
    assert.deepEqual(reads, [{ url: '/api/relay/codex/telemetry?view=performance&sessionId=relay', method: 'GET' }])
    assert.equal(stockStats.decodeTokens, 548, 'published projection still contains original stats')
  } finally { cleanup(); f.dispose() }
})
