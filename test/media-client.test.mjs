import test, { after, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild-wasm'
import { JSDOM } from 'jsdom'

// Exercise the actual entry/handlers offline. The native Factory is an observed
// boundary, not a second implementation of its UI or attachment authority.
const require = createRequire(import.meta.url)
const { outputFiles } = await esbuild.build({ entryPoints: [fileURLToPath(new URL('../src/client/RelayMedia.tsx', import.meta.url))],
  bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic', write: false, external: ['react', 'react/jsx-runtime', 'lucide-react'] })
const mod = { exports: {} }
vm.runInThisContext('(function(require,module,exports){' + outputFiles[0].text + '\n})')(require, mod, mod.exports)
const dom = new JSDOM('<!doctype html><html><body></body></html>')
for (const name of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'MutationObserver', 'navigator']) {
  Object.defineProperty(globalThis, name, { value: dom.window[name], configurable: true })
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createElement } = require('react')
const { render, fireEvent, waitFor, act, cleanup, within } = await import('@testing-library/react')
afterEach(cleanup)
after(() => dom.window.close())

const key = 'relay_codex_media'
const token1 = '00000000-0000-4000-b000-000000000001'
const token2 = '00000000-0000-4000-b000-000000000002'
const image = id => ({ attachmentId: id, mediaType: 'image/png', width: 640, height: 480, bytes: 2030 })
const success = { kind: 'image', name: 'lake.png', index: 0, path: 'C:\\demo\\lake.png' }
const failed = (retry, name = 'missing.png') => ({ kind: 'image', name, retry, reason: 'MISSING' })
const restored = (name, preview = 'data:image/png;base64,QQ==') => ({ ok: true, value: { entry: { kind: 'image', name }, image: image(name), preview } })

function fixture(entries, images = [], options = {}) {
  const calls = [], displays = [], actions = [], locales = {}, rows = [], cleanup = []
  const ctx = {
    locale: { register(ns, labels) { locales[ns] = labels; return () => { delete locales[ns] } } },
    slots: {
      inject(name, register) { assert.ok(['tool.call.toolview', 'conversation.chat.node'].includes(name)); cleanup.push(register()) },
      register(options, component) { rows.push({ options, component }); return () => rows.pop() },
    },
    effect(fn) { cleanup.push(fn()) }, get(name) { return this[name] },
    connection: { rpc: { call(channel, method, payload, signal) {
      calls.push([channel, method, payload]); return options.rpc?.(method, payload, signal)
    } } },
    fileActions: { canSaveAs: options.canSaveAs ?? true,
      async save(source, mode) { actions.push(['save', source, mode]); return { status: mode === 'download' ? 'requested' : 'saved' } },
      async copyImage(source) { actions.push(['copy', source]); if (options.failCopy) throw Error('not for display') } },
    remote: { desktopFiles: { async open(arg) { actions.push(['reveal', arg]); return { ok: true } } } },
  }
  let definition
  if (options.modern) ctx.uiConversation = { events: { register(d) { definition = d } } }
  mod.exports.installRelayMedia(ctx)
  assert.equal(rows.length, options.modern ? 2 : 1)
  const { options: slot, component } = rows.find(row => row.options.name === 'tool.call.toolview')
  assert.deepEqual([slot.name, slot.key, slot.children], ['tool.call.toolview', key, undefined])
  const labels = locales[slot.locale]
  assert.deepEqual(Object.keys(labels.en).sort(), Object.keys(labels.zh).sort())
  const props = { ...slot.inject('demo'), toolName: key, sessionId: 'demo', callId: 'call-1', phase: 'result',
    t: id => { assert.ok(labels.en[id], id); return labels[options.locale ?? 'en'][id] },
    block: { meta: { relayMedia: { v: 1, entries } }, content: images.flatMap(attachment => [{ type: 'text', text: 'ordinary text' }, { type: 'image', attachment }]) },
    openFile(path) { actions.push(['open', path]) },
    loadImage: options.loader ?? (async ref => `blob:fixture/${ref.attachmentId}`),
    renderFactorySlot(name, props) { assert.equal(name, 'conversation.images.content'); displays.push(props); return null },
    ...options.props,
  }
  const element = overrides => createElement(component, { ...props, ...overrides })
  const ui = render(element())
  return { ui, displays, calls, actions, props, rows, locales, definition, rerender: overrides => ui.rerender(element(overrides)),
    dispose: () => cleanup.reverse().forEach(fn => fn()) }
}

const button = (ui, name) => ui.getByRole('button', { name })
const click = (ui, name) => fireEvent.click(button(ui, name))
test('Relay alone uses the stock Factory, retaining ordinal, authenticated loader, file preview and file actions', async () => {
  const file = { name: 'notes.md', kind: 'file', path: 'C:\\demo\\notes.md', bytes: 34, description: 'Read me' }
  const first = { ...image('first'), originalDimensions: { width: 1280, height: 960 } }
  const second = image('second')
  const { ui, displays, actions, props, calls, rerender, dispose, rows, locales } = fixture([
    success, file, { name: 'two.png', kind: 'image', index: 1 },
  ], [first, second])
  assert.deepEqual(displays, [{ align: 'start', loadImage: props.loadImage, images: [
    { attachment: first, label: 'lake.png' }, { attachment: second, label: 'two.png' },
  ] }])
  assert.equal(displays[0].images[0].attachment, first)
  assert.match(ui.container.textContent, /640 × 480 · Original 1280 × 960/)
  assert.match(ui.container.textContent, /34 B/)
  assert.equal(ui.getAllByText('Read me').length, 1)
  assert.deepEqual(calls, [])
  click(ui, 'Open in sidebar: notes.md')
  click(ui, 'Show in folder: lake.png')
  await waitFor(() => ui.getByText('Folder opened'))
  const row = within(button(ui, 'Open in sidebar: lake.png').parentElement)
  click(row, 'Save as'); await waitFor(() => row.getByText('Saved'))
  click(row, 'Copy image'); await waitFor(() => row.getByText('Image copied'))
  const source = { name: 'lake.png', url: 'blob:fixture/first', mediaType: 'image/png' }
  assert.deepEqual(actions, [['open', file.path], ['reveal', { path: success.path, action: 'reveal' }],
    ['save', source, 'saveAs'], ['copy', source]])
  rerender({ toolName: 'read_image' }); assert.equal(ui.container.childElementCount, 0)
  rerender({ phase: 'preparing' }); assert.equal(ui.getByRole('status').textContent, 'Loading attachments…')
  dispose(); assert.deepEqual(rows, []); assert.deepEqual(locales, {})
})

test('collection keys zoom and cycle over pictures only, clear stale loads, return to single picture', async () => {
  const slow = Promise.withResolvers()
  const { ui, rerender, props } = fixture([success, failed(), { ...success, index: 1, name: 'other.png' }], [image('slow'), image('ready')], {
    loader: ref => ref.attachmentId === 'slow' ? slow.promise : Promise.resolve('blob:ready'),
  })
  click(ui, 'Browse and zoom · 2')
  const dialog = ui.getByRole('dialog'), slide = within(dialog)
  fireEvent.keyDown(dialog, { key: '+' }); assert.ok(slide.getByText('125%'))
  fireEvent.keyDown(dialog, { key: 'ArrowRight' })
  await waitFor(() => slide.getByAltText('other.png')); assert.ok(slide.getByText('100%'))
  await act(async () => slow.resolve('blob:late'))
  assert.equal(slide.getByRole('img').src, 'blob:ready')
  click(slide, 'Zoom out'); assert.ok(slide.getByText('75%'))
  fireEvent.keyDown(dialog, { key: '0' }); assert.ok(slide.getByText('100%'))
  fireEvent.keyDown(dialog, { key: 'ArrowLeft' }); await waitFor(() => slide.getByAltText('lake.png'))
  fireEvent.keyDown(dialog, { key: 'Escape' }); assert.equal(ui.queryByRole('dialog'), null)
  rerender({ callId: 'single', block: { ...props.block, meta: { relayMedia: { v: 1, entries: [success] } } } })
  click(ui, 'Enlarge image: lake.png'); assert.equal(ui.queryByLabelText('Next image'), null)
  click(ui, 'Close'); assert.equal(ui.queryByRole('dialog'), null)
})

test('failed rows restore only requested cache hits; explicit retry is per-token and wins a cache race', async () => {
  const cache = Promise.withResolvers(), manual = Promise.withResolvers()
  const { ui, displays, calls, actions } = fixture([failed(token1), failed(token2, 'cached.png')], [], {
    rpc: (method, { token }) => method === 'restored' ? { ok: true, value: { tokens: [token1, token2, 'other'] } }
      : method === 'cached' ? token === token1 ? cache.promise : restored('cached.png') : manual.promise,
  })
  await waitFor(() => assert.equal(calls.length, 2))
  assert.deepEqual(calls[0], ['/relay-codex-media', 'restored', { sessionId: 'demo', tokens: [token1, token2] }])
  assert.deepEqual(calls[1], ['/relay-codex-media', 'cached', { sessionId: 'demo', token: token1 }])
  click(ui, 'Retry: missing.png'); assert.ok(button(ui, 'Retry: missing.png').disabled)
  assert.deepEqual(calls[2], ['/relay-codex-media', 'retry', { sessionId: 'demo', token: token1 }])
  await act(async () => manual.resolve(restored('repaired.png')))
  await act(async () => cache.resolve(restored('stale.png')))
  await waitFor(() => assert.equal(displays.at(-1).images.length, 2))
  assert.deepEqual(displays.at(-1).images.map(entry => entry.preview.name), ['repaired.png', 'cached.png'])
  assert.equal(calls.length, 4); assert.deepEqual(calls[3].slice(1), ['cached', { sessionId: 'demo', token: token2 }])
  assert.equal(ui.queryByText('stale.png'), null)
  click(within(ui.getByText('repaired.png').parentElement), 'Copy image')
  await waitFor(() => ui.getByText('Image copied'))
  assert.equal(actions[0][1].url, 'data:image/png;base64,QQ==')
})

test('cache miss, transport failure, hostile preview and reason allowlist keep recovery user-driven and localized', async () => {
  let attempts = 0
  const { ui, calls, displays } = fixture([failed(token1)], [], { locale: 'zh', rpc(method) {
    if (method === 'restored') return { ok: true, value: { tokens: [] } }
    if (++attempts === 1) return { ok: false, reason: 'ACCESS' }
    if (attempts === 2) return restored('bad', 'https://invalid.example/secret')
    throw Error('private details')
  } })
  await act(async () => {}); assert.equal(calls.length, 1)
  assert.ok(ui.getByText('找不到文件')); click(ui, '重试: missing.png')
  await waitFor(() => ui.getByText('无法读取文件')); assert.ok(ui.getByText('ACCESS'))
  click(ui, '重试: missing.png'); await waitFor(() => ui.getByText('数据无效'))
  click(ui, '重试: missing.png'); await waitFor(() => ui.getByText('附件暂不可用'))
  assert.equal(ui.getByRole('alert').textContent, '重试失败')
  assert.doesNotMatch(ui.container.textContent, /private details|secret/); assert.deepEqual(displays, [])
})

test('malformed metadata cannot pair another image, authorize paths, leak failure text or call arbitrary tokens', () => {
  const unsafe = ['C:\\demo\\..\\other', 'C:\\x:stream', 'file:///raw', '\\\\server\\share\\remote', 'C:\\aux.txt']
  const { ui, calls, displays } = fixture([...unsafe.map(path => ({ kind: 'file', name: 'bad', path })),
    { ...failed('leaked-token'), path: success.path, reason: 'private details' },
    { ...success, preview: 'https://invalid.example', path: '/etc/passwd' },
    { kind: 'image', name: 'safe.png', index: 1 },
  ], [{ ...image('bad'), width: 0 }, image('good')])
  assert.equal(ui.queryByRole('button', { name: /Open in sidebar|Show in folder|Retry/ }), null)
  assert.doesNotMatch(ui.container.textContent, /leaked-token|private details|passwd/)
  assert.deepEqual(displays[0].images, [{ attachment: image('good'), label: 'safe.png' }]); assert.deepEqual(calls, [])
})

test('failed load retries only the authorized loader, download is not a save confirmation, clipboard errors are redacted', async () => {
  let attempts = 0
  const { ui, calls } = fixture([success], [image('a')], { canSaveAs: false, failCopy: true, loader: async () => {
    if (++attempts === 1) throw Error('not for display'); return 'blob:ok'
  } })
  click(ui, 'Enlarge image: lake.png')
  const dialog = within(ui.getByRole('dialog'))
  await waitFor(() => click(dialog, 'Retry')); await waitFor(() => dialog.getByAltText('lake.png'))
  click(dialog, 'Download'); await waitFor(() => dialog.getByText('Download requested'))
  click(dialog, 'Copy image'); await waitFor(() => dialog.getByText('Action failed. Try again.'))
  assert.doesNotMatch(ui.container.textContent, /not for display/); assert.deepEqual(calls, [])
})

function result(callId, entries, images, turn = 1) {
  return { type: 'tool/result', seq: 3, surfaceOp: 'append', data: { turn,
    meta: { relayMedia: { v: 1, threadId: 'thread', turnId: 'turn', entries } },
    message: { source: { kind: 'tool', callId }, content: images.map(attachment => ({ type: 'image', attachment })) } } }
}
function turnFixture(options = {}) {
  const f = fixture([success], [image('first')], { ...options, modern: true,
    props: { ...options.props, callId: 'relay-media:one', block: { ...result('relay-media:one', [success], [image('first')]).data, content: [{ type: 'image', attachment: image('first') }] } } })
  assert.deepEqual(f.displays, [], 'the tool summary must not duplicate the standalone Turn gallery')
  const seat = f.rows.find(s => s.options.name === 'conversation.chat.node')
  const d = f.definition
  assert.equal(d.kind, 'relay-codex-media'); assert.equal(d.kind, seat.options.key)
  const location = { kind: 'step', turn: { turn: 1 }, step: { step: 1 } }
  let context
  function append(event) {
    const match = d.match(event)
    assert.equal(match.role, 'start'); assert.equal(match.exclusive, undefined)
    const entry = { ...match, event, location }
    if (!context) context = { id: match.id, key: `test-${match.id}`, start: entry, state: d.start({}, entry) }
    else { assert.equal(match.id, context.id); context.state = d.update(context, entry) }
    const node = d.buildViewNode(context)
    assert.equal(node.visibility, 'visible'); assert.equal(node.groupTree, 'turn'); assert.equal(node.location, location)
    const { sessionId, openFile, loadImage, renderFactorySlot, t } = f.props
    f.ui.rerender(createElement(seat.component, { sessionId, openFile, loadImage, renderFactorySlot, t, node, ...seat.options.inject(sessionId) }))
    return node
  }
  return { ...f, append }
}

test('Turn node remains outside process folds; appended batches retain their own indexes and one expandable gallery', async () => {
  const { ui, append, definition: d, displays, actions } = turnFixture()
  const webp = { ...image('first'), mediaType: 'image/webp' }
  const one = result('relay-media:one', [success], [webp])
  assert.equal(d.match(result('some-other-call', [success], [webp])), null)
  assert.equal(d.match({ ...one, surfaceOp: { op: 'replace' } }), null)
  assert.notEqual(d.match(one).id, d.match(result('relay-media:two', [success], [webp], 2)).id)
  append(one); append(one)
  const rest = Array.from({ length: 12 }, (_, i) => ({ kind: 'image', index: i, name: `${i}.png` }))
  append(result('codex:turn:media:call', rest, rest.map(e => image(e.name))))
  assert.equal(displays.at(-1).images.length, 4)
  assert.equal(displays.at(-1).images[1].label, '0.png')
  click(ui, 'Show all · 13'); assert.equal(displays.at(-1).images.length, 13)
  click(ui, 'Show fewer · 13'); assert.equal(displays.at(-1).images.length, 4)
  click(ui, 'Browse and zoom · 13'); const dialog = within(ui.getByRole('dialog'))
  click(dialog, 'Save as'); await waitFor(() => dialog.getByText('Saved'))
  assert.equal(actions[0][1].name, 'lake.webp'); assert.ok(dialog.getByText('lake.png'))
  click(dialog, 'Previous image'); const pic = await waitFor(() => dialog.getByAltText('11.png'))
  assert.equal(fireEvent.wheel(pic, { deltaY: -30 }), false)
  assert.ok(dialog.getByText('110%'))
  const pointer = (type, id, x) => fireEvent(pic, Object.assign(new dom.window.Event(type, { bubbles: true }), { pointerId: id, button: 0, clientX: x, clientY: 0 }))
  pointer('pointerdown', 1, 80); pointer('pointermove', 1, 20)
  assert.equal(pic.parentElement.scrollLeft, 60)
  pointer('pointerdown', 2, 60); pointer('pointermove', 2, 100)
  assert.ok(dialog.getByText('220%')); pointer('pointerup', 1, 20); pointer('pointerup', 2, 100)
})

test('legacy preview is isolated, explicit and unchanged; live appends do not recheck previous repair tokens', async () => {
  const { ui, append, definition: d, calls, displays } = turnFixture({ rpc: (method) => method === 'restored'
    ? { ok: true, value: { tokens: [] } } : restored('fixed.png') })
  const legacy = { type: 'assistant/message', seq: 80, surfaceOp: 'append', data: { turn: 1, message: {
    source: { kind: 'model', provider: 'relay-codex', replayState: { response: { threadId: 'thread', turnId: 'turn' } } },
    content: [{ type: 'text', text: 'Image preview unavailable: folder/private.png.' }, { type: 'text', text: 'Image preview unavailable: missing.png.' }],
  } } }
  const copy = structuredClone(legacy)
  const other = structuredClone(legacy); other.data.message.source.provider = 'other'; assert.equal(d.match(other), null)
  append(legacy); await act(async () => {})
  assert.deepEqual(calls.map(c => c.slice(1)), [['restored', { sessionId: 'demo', tokens: ['legacy:80:1'] }]])
  click(ui, 'Retry: missing.png'); await waitFor(() => ui.getByText('Restored'))
  assert.deepEqual(calls[1].slice(1), ['retry', { sessionId: 'demo', token: 'legacy:80:1' }])
  append(result('codex-media:turn:call', [success], [image('other')]))
  assert.equal(displays.at(-1).images.length, 2); assert.equal(calls.length, 2); assert.deepEqual(legacy, copy)
})

test('repair probes split 129 tokens into bounded batches and suppress duplicate reads', async () => {
  const { append, calls } = turnFixture({ rpc: () => ({ ok: true, value: { tokens: [] } }) })
  const entries = Array.from({ length: 129 }, (_, i) => failed(`00000000-0000-4000-b000-${String(i).padStart(12, '0')}`))
  append(result('relay-media:one', entries, []))
  await act(async () => {})
  append(result('relay-media:two', [entries[0]], []))
  assert.deepEqual(calls.map(c => c[2].tokens.length), [128, 1])
})
