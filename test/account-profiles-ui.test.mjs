import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild-wasm'
import { JSDOM } from 'jsdom'

const require = createRequire(import.meta.url)
const dom = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost', pretendToBeVisual: true })
for (const key of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'MutationObserver']) globalThis[key] = dom.window[key]
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true })
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const built = await esbuild.build({
  absWorkingDir: fileURLToPath(new URL('..', import.meta.url)),
  stdin: { contents: `export { CodexAccountProfiles } from './src/client/CodexAccountProfiles.tsx'; export { zh, en } from './src/client/locales.ts';`,
    resolveDir: fileURLToPath(new URL('..', import.meta.url)), loader: 'ts' },
  bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic', write: false,
  external: ['react', 'react/jsx-runtime', '@deepseek-ai/*'],
})
const module = { exports: {} }
vm.runInThisContext('(function(require,module,exports){' + built.outputFiles[0].text + '\n})')(require, module, module.exports)
const { CodexAccountProfiles, zh, en } = module.exports
const React = require('react')
const { render, fireEvent, act, cleanup } = await import('@testing-library/react')
const fields = { wslDistribution: 'Ubuntu', wslCodexExecutable: '/bin/codex', wslCodexHome: '/accounts/one', wslDefaultCwd: '/work' }
const one = { id: 'one', name: 'One', ...fields }
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r }); return { promise, resolve } }
const flush = async () => { await act(async () => {}) }
function fixture(overrides = {}, locale = en) {
  const dirty = [], calls = []
  let props = { profiles: [one], activeId: '', current: fields, disabled: false, writable: true,
    t: key => { assert.equal(typeof locale[key], 'string', 'localized key: ' + key); return locale[key] },
    onSave: async () => ({ ok: true, id: 'two' }), onActivate: id => calls.push(['activate', id]),
    onRemove: id => calls.push(['remove', id]), onDirtyChange: value => dirty.push(value), ...overrides }
  const ui = render(React.createElement(CodexAccountProfiles, props))
  return { ui, dirty, calls, locale, rerender: changes => { props = { ...props, ...changes }; ui.rerender(React.createElement(CodexAccountProfiles, props)) },
    add: (name = 'Draft') => {
      fireEvent.click(ui.getByRole('button', { name: locale.accountProfilesAdd }))
      fireEvent.change(ui.getByLabelText(locale.accountProfilesName), { target: { value: name } })
    },
    submit: () => fireEvent.submit(ui.getByRole('form')),
    name: () => ui.getByLabelText(locale.accountProfilesName),
  }
}
test.afterEach(() => cleanup())
test.after(() => dom.window.close())

const errorKeys = {
  blocked: 'accountProfilesSaveBlocked', invalid: 'accountProfilesSaveInvalid', limit: 'accountProfilesSaveLimit',
  'duplicate-name': 'accountProfilesDuplicateName', 'duplicate-location': 'accountProfilesDuplicateLocation',
  'save-failed': 'accountProfilesSaveFailed', disposed: 'accountProfilesSaveDisposed',
}
for (const [language, locale] of [['zh', zh], ['en', en]]) for (const [error, key] of Object.entries(errorKeys))
  test(language + ': rejected ' + error + ' keeps even an identical saved-profile draft and shows an alert', async () => {
    let calls = 0
    const f = fixture({ onSave: async () => { calls++; return { ok: false, error } } }, locale)
    f.add(one.name)
    f.submit()
    await flush()
    assert.equal(calls, 1)
    assert.equal(f.name().value, one.name, 'matching a saved profile must never acknowledge this failed add')
    assert.equal(f.ui.getByRole('alert').textContent, locale[key])
    assert.equal(f.dirty.at(-1), true)
    f.rerender({ profiles: [{ ...one }] })
    assert.equal(f.name().value, one.name)
    assert.equal(f.ui.getByRole('alert').textContent, locale[key])
  })

test('accepted result clears the draft and dirty indicator without waiting for matching profiles props', async () => {
  const pending = deferred(), calls = []
  const f = fixture({ onSave: (...args) => { calls.push(args); return pending.promise } })
  f.add('  New profile  ')
  f.submit()
  assert.equal(f.name().value, '  New profile  ')
  assert.equal(f.dirty.at(-1), true)
  assert.equal(f.ui.getByRole('form').getAttribute('aria-busy'), 'true')
  assert.deepEqual(calls, [[{ name: 'New profile', ...fields }, false]])
  await act(async () => pending.resolve({ ok: true, id: 'new-profile' }))
  assert.equal(f.ui.queryByRole('form'), null)
  assert.equal(f.ui.queryByRole('alert'), null)
  assert.equal(f.dirty.at(-1), false)
})

test('publishing an identical profile while this save is pending is not success evidence', async () => {
  const pending = deferred()
  const f = fixture({ profiles: [], onSave: () => pending.promise })
  f.add('New profile')
  f.submit()
  f.rerender({ profiles: [{ id: 'new-profile', name: 'New profile', ...fields }] })
  assert.equal(f.name().value, 'New profile')
  assert.equal(f.name().disabled, true)
  await act(async () => pending.resolve({ ok: false, error: 'save-failed' }))
  assert.equal(f.name().value, 'New profile')
  assert.equal(f.ui.getByRole('alert').textContent, en.accountProfilesSaveFailed)
})

test('pending save blocks duplicate submissions, field edits and profile mutations synchronously', async () => {
  const pending = deferred(), saves = []
  const f = fixture({ onSave: (...args) => { saves.push(args); return pending.promise } })
  f.add()
  const form = f.ui.getByRole('form')
  act(() => {
    fireEvent.submit(form)
    fireEvent.submit(form)
    fireEvent.change(f.name(), { target: { value: 'Race edit' } })
  })
  assert.equal(saves.length, 1)
  assert.equal(f.name().value, 'Draft')
  assert.equal(f.name().disabled, true)
  for (const key of ['accountProfilesAdd', 'accountProfilesEdit', 'accountProfilesRemove', 'accountProfilesUse']) {
    const button = f.ui.getByRole('button', { name: en[key] })
    assert.equal(button.disabled, true)
    fireEvent.click(button)
  }
  assert.equal(f.ui.getByRole('button', { name: en.runtimeSaving }).disabled, true)
  assert.equal(f.ui.getByRole('button', { name: en.accountProfilesCancel }).disabled, false)
  assert.deepEqual(f.calls, [])
  await act(async () => pending.resolve({ ok: true, id: 'draft' }))
  assert.equal(f.ui.queryByRole('form'), null)
})

for (const oldResult of [{ ok: true, id: 'old' }, { ok: false, error: 'duplicate-name' }])
  test('canceled request cannot clear or unlock a newer pending draft: ' + JSON.stringify(oldResult), async () => {
    const first = deferred(), second = deferred()
    let saves = 0
    const f = fixture({ onSave: () => ++saves === 1 ? first.promise : second.promise })
    f.add('Old draft'); f.submit()
    // Controller-level busy may also set disabled. Dismissing a local draft must still be possible.
    f.rerender({ disabled: true })
    fireEvent.click(f.ui.getByRole('button', { name: en.accountProfilesCancel }))
    assert.equal(f.ui.queryByRole('form'), null)
    f.rerender({ disabled: false })
    f.add('New draft'); f.submit()
    await act(async () => first.resolve(oldResult))
    assert.equal(f.name().value, 'New draft')
    assert.equal(f.name().disabled, true)
    assert.equal(f.ui.getByRole('form').getAttribute('aria-busy'), 'true')
    assert.equal(f.ui.queryByRole('alert'), null)
    f.submit()
    assert.equal(saves, 2, 'old completion must not release the new request lock')
    await act(async () => second.resolve({ ok: false, error: 'limit' }))
    assert.equal(f.name().value, 'New draft')
    assert.equal(f.name().disabled, false)
    assert.equal(f.ui.getByRole('alert').textContent, en.accountProfilesSaveLimit)
  })

test('late failure from a canceled request cannot resurrect an alert after a newer save succeeds', async () => {
  const first = deferred(), second = deferred()
  let saves = 0
  const f = fixture({ onSave: () => ++saves === 1 ? first.promise : second.promise })
  f.add('Old'); f.submit()
  fireEvent.click(f.ui.getByRole('button', { name: en.accountProfilesCancel }))
  f.add('New'); f.submit()
  await act(async () => second.resolve({ ok: true, id: 'new' }))
  await act(async () => first.resolve({ ok: false, error: 'save-failed' }))
  assert.equal(f.ui.queryByRole('form'), null)
  assert.equal(f.ui.queryByRole('alert'), null)
  assert.equal(f.dirty.at(-1), false)
})

test('unmounted save cannot overwrite a remounted draft or emit late dirty changes', async () => {
  const pending = deferred()
  const first = fixture({ onSave: () => pending.promise })
  first.add('Old'); first.submit(); first.ui.unmount()
  assert.equal(first.dirty.at(-1), false)
  const oldEvents = [...first.dirty]
  const second = fixture()
  second.add('Remounted draft')
  await act(async () => pending.resolve({ ok: true, id: 'old' }))
  assert.equal(second.name().value, 'Remounted draft')
  assert.equal(second.dirty.at(-1), true)
  assert.deepEqual(first.dirty, oldEvents)
})

test('read-only controls never save, activate or remove, and keep an existing draft', async () => {
  let saves = 0
  const f = fixture({ onSave: async () => { saves++; return { ok: true, id: 'draft' } } })
  f.add('Keep me')
  f.rerender({ writable: false })
  assert.equal(f.name().disabled, true)
  assert.equal(f.ui.getByRole('status').textContent, en.accountProfilesReadOnly)
  f.submit()
  fireEvent.change(f.name(), { target: { value: 'Should not change' } })
  for (const key of ['accountProfilesAdd', 'accountProfilesEdit', 'accountProfilesRemove', 'accountProfilesUse', 'accountProfilesSave']) {
    const button = f.ui.getByRole('button', { name: en[key] })
    assert.equal(button.disabled, true)
    fireEvent.click(button)
  }
  await flush()
  assert.equal(f.name().value, 'Keep me')
  assert.equal(saves, 0)
  assert.deepEqual(f.calls, [])
})

test('invalid local fields show alerts without calling save', async () => {
  let saves = 0
  const f = fixture({ onSave: async () => { saves++; return { ok: true, id: 'draft' } } })
  f.add('')
  fireEvent.change(f.ui.getByLabelText(en.accountProfilesHome), { target: { value: 'relative/path' } })
  f.submit(); await flush()
  assert.equal(saves, 0)
  assert.deepEqual(f.ui.getAllByRole('alert').map(node => node.textContent), [en.accountProfilesInvalidName, en.accountProfilesInvalidHome])
})

test('thrown save errors remain local and safe; editing clears the prior save alert', async () => {
  const f = fixture({ onSave: () => { throw new Error('secret native /account/path') } })
  f.add(); f.submit(); await flush()
  assert.equal(f.ui.getByRole('alert').textContent, en.accountProfilesSaveFailed)
  assert.doesNotMatch(f.ui.container.textContent, /secret native/)
  fireEvent.change(f.name(), { target: { value: 'Retry draft' } })
  assert.equal(f.ui.queryByRole('alert'), null)
  assert.equal(f.name().value, 'Retry draft')
})

test('editing the active profile preserves the existing activate argument', async () => {
  const calls = []
  const f = fixture({ activeId: 'one', onSave: async (...args) => { calls.push(args); return { ok: true, id: 'one' } } })
  fireEvent.click(f.ui.getByRole('button', { name: en.accountProfilesEdit }))
  fireEvent.change(f.name(), { target: { value: 'Renamed' } })
  f.submit(); await flush()
  assert.deepEqual(calls, [[{ ...one, name: 'Renamed' }, true]])
  assert.equal(f.ui.queryByRole('form'), null)
})
