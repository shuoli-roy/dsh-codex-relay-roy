import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild-wasm'

const built = await esbuild.build({
  absWorkingDir: fileURLToPath(new URL('..', import.meta.url)),
  entryPoints: ['src/client/codex-card-controller.ts'], bundle: true, platform: 'node', format: 'cjs',
  write: false, external: ['@deepseek-ai/*'],
})
const module = { exports: {} }
vm.runInThisContext('(function(require,module,exports){' + built.outputFiles[0].text + '\n})')(name => {
  assert.equal(name, '@deepseek-ai/dsh-client-store')
  return { createSnapshotStore: initial => {
    let value = initial
    const listeners = new Set()
    return { getSnapshot: () => value, set: next => { value = next; for (const fn of listeners) fn() },
      subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn) } }
  } }
}, module, module.exports)
const { CodexCardController } = module.exports
const fields = { wslDistribution: 'Ubuntu', wslCodexExecutable: '/bin/codex', wslCodexHome: '/accounts/one', wslDefaultCwd: '/work' }
const one = { id: 'one', name: 'One', ...fields }
const input = (name = 'Two') => ({ name, ...fields, wslCodexHome: '/accounts/two' })
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r }); return { promise, resolve } }

function fixture({ profiles = [one], write = async () => true, writable = true, status = 'ready', account } = {}) {
  let listener = () => {}
  const host = { status, writable, value: { codexCommand: 'wsl', ...fields, wslAccountProfiles: profiles,
    wslActiveAccountProfileId: '', wslProxyMode: 'inherit', wslProxyUrl: 'http://127.0.0.1:7897' } }
  const mutations = [], calls = []
  const scope = { getSnapshot: () => host, subscribe: fn => { listener = fn; return () => { listener = () => {} } },
    mutate: async ops => {
      mutations.push(ops)
      const accepted = await write(ops)
      if (accepted) { for (const op of ops) host.value[op.path[0]] = op.value; listener() }
      return accepted
    } }
  const controller = new CodexCardController(scope, async () => { assert.fail('No HTTP/network is allowed in profile save tests') }, {
    call: async (...args) => {
      calls.push(args)
      assert.deepEqual(args.slice(0, 3), ['/relay-codex-account', 'switchStatus', {}])
      return account ? account(...args) : { ok: true, value: { canSwitch: true } }
    },
  })
  const face = controller.inject()
  return { controller, face, host, mutations, calls, state: () => face.hooks.codexCard.getSnapshot() }
}

for (const [label, candidate, expected] of [
  ['identical add', { name: one.name, ...fields }, 'duplicate-name'],
  ['case-insensitive trimmed name', { ...input(), name: '  oNE  ' }, 'duplicate-name'],
  ['case-insensitive distribution/home pair', { ...input(), wslDistribution: ' ubuntu ', wslCodexHome: '/ACCOUNTS/ONE' }, 'duplicate-location'],
  ['invalid id', { ...input(), id: '../two' }, 'invalid'],
  ['invalid name', { ...input(), name: '' }, 'invalid'],
  ['invalid path', { ...input(), wslCodexHome: 'C:\\accounts' }, 'invalid'],
]) test('saveProfile reports ' + label + ' without mutation', async () => {
  const f = fixture()
  try {
    const result = f.face.saveProfile(candidate, false)
    assert.ok(result instanceof Promise)
    assert.deepEqual(await result, { ok: false, error: expected })
    assert.equal(f.mutations.length, 0)
    assert.equal(f.calls.length, 0)
    assert.equal(f.state().profilesSaving, false)
  } finally { f.controller.dispose() }
})

test('thirteenth add is rejected, while editing a profile at the limit is accepted', async () => {
  const profiles = Array.from({ length: 12 }, (_, i) => ({ ...one, id: 'profile-' + i, name: 'Profile ' + i, wslCodexHome: '/accounts/' + i }))
  const f = fixture({ profiles })
  try {
    assert.deepEqual(await f.face.saveProfile(input(), false), { ok: false, error: 'limit' })
    assert.equal(f.mutations.length, 0)
    assert.deepEqual(await f.face.saveProfile({ ...profiles[0], name: 'Renamed' }, false), { ok: true, id: profiles[0].id })
    assert.equal(f.host.value.wslAccountProfiles.length, 12)
    assert.equal(f.host.value.wslAccountProfiles[0].name, 'Renamed')
  } finally { f.controller.dispose() }
})

for (const options of [{ writable: false }, { status: 'loading' }, { status: 'unavailable' }])
  test('read-only/unavailable settings explicitly block save: ' + JSON.stringify(options), async () => {
    const f = fixture(options)
    try {
      assert.deepEqual(await f.face.saveProfile(input(), false), { ok: false, error: 'blocked' })
      assert.equal(f.mutations.length, 0)
    } finally { f.controller.dispose() }
  })

test('dirty connection and pending login explicitly block save', async () => {
  const f = fixture()
  try {
    f.face.editWsl('wslDefaultCwd', '/unsaved')
    assert.deepEqual(await f.face.saveProfile(input(), false), { ok: false, error: 'blocked' })
    f.face.discard()
    f.face.setLoginPending(true)
    assert.deepEqual(await f.face.saveProfile(input(), false), { ok: false, error: 'blocked' })
    assert.equal(f.mutations.length, 0)
  } finally { f.controller.dispose() }
})

for (const write of [async () => false, async () => { throw new Error('private native message') }])
  test('refused/rejected ConfigForm writes return safe save-failed and release busy state', async () => {
    const f = fixture({ write })
    try {
      assert.deepEqual(await f.face.saveProfile(input(), false), { ok: false, error: 'save-failed' })
      assert.equal(f.state().profilesFailed, true)
      f.face.clearSwitchCheck()
      assert.equal(f.state().profileFailure, 'runtimeSaveFailed')
      assert.equal(f.state().profilesSaving, false)
      assert.equal(f.state().profileActiveChanging, false)
      assert.deepEqual(f.host.value.wslAccountProfiles, [one])
    } finally { f.controller.dispose() }
  })

test('only the accepted request succeeds; concurrent saves are blocked and unrelated settings remain intact', async () => {
  const pending = deferred()
  const f = fixture({ write: () => pending.promise })
  try {
    const saving = f.face.saveProfile({ ...input(), name: '  Two  ' }, false)
    assert.equal(f.state().profilesSaving, true)
    assert.equal(f.mutations.length, 1)
    assert.deepEqual(await f.face.saveProfile(input('Three'), false), { ok: false, error: 'blocked' })
    assert.deepEqual(f.host.value.wslAccountProfiles, [one])
    pending.resolve(true)
    assert.deepEqual(await saving, { ok: true, id: 'two' })
    assert.equal(f.state().profilesSaving, false)
    assert.equal(f.state().profilesFailed, false)
    assert.equal(f.host.value.wslAccountProfiles[1].name, 'Two')
    assert.deepEqual(f.mutations[0].map(op => op.path), [['wslAccountProfiles']])
    for (const [key, value] of Object.entries(fields)) assert.equal(f.host.value[key], value)
    assert.equal(f.host.value.wslProxyMode, 'inherit')
    assert.equal(f.host.value.wslActiveAccountProfileId, '')
    assert.equal(f.calls.length, 0, 'inactive saves do not contact the account service')
  } finally { f.controller.dispose() }
})

test('editing self can save unchanged values; activating retains the existing account-status fence', async () => {
  const f = fixture()
  try {
    assert.deepEqual(await f.face.saveProfile(one, false), { ok: true, id: 'one' })
    assert.deepEqual(await f.face.saveProfile(input(), true), { ok: true, id: 'two' })
    assert.equal(f.calls.length, 1)
    assert.equal(f.host.value.wslActiveAccountProfileId, 'two')
    assert.deepEqual(f.mutations[1].map(op => op.path), [['wslAccountProfiles'], ['wslActiveAccountProfileId']])
  } finally { f.controller.dispose() }
})

test('switches remember a named subscription or explicit default and never infer another profile', async () => {
  const api = { ...one, id: 'api', name: 'API', wslCodexHome: '/mock/.codex-relay-api' }
  const other = { ...input('Other'), id: 'other' }
  const f = fixture({ profiles: [other, one, api] })
  const use = async id => { f.face.activateProfile(id); await new Promise(r => setImmediate(r)) }
  try {
    await use('one'); await use(f.state().apiProfileId)
    assert.equal(f.state().apiSelected, true)
    assert.equal(f.state().subscriptionProfileId, 'one')
    assert.deepEqual(f.mutations.at(-1).map(op => [op.path[0], op.value]), [
      ['wslActiveAccountProfileId', 'api'], ['wslSubscriptionProfileId', 'one'], ['wslApiProfileId', 'api']])
    await use(f.state().subscriptionProfileId); assert.equal(f.state().activeProfileId, 'one')
    await use(''); await use('api'); assert.equal(f.state().subscriptionProfileId, '')
    await use(f.state().subscriptionProfileId); assert.equal(f.host.value.wslActiveAccountProfileId, '')
    assert.equal(f.host.value.wslSubscriptionProfileId, '')
    assert.equal(f.host.value.wslApiProfileId, 'api')
    assert.deepEqual(f.host.value.wslAccountProfiles, [other, one, api])
    assert.ok(f.calls.every(args => args[1] === 'switchStatus'))
  } finally { f.controller.dispose() }
})

test('explicit default restores legacy domain without deleting profiles; busy blocks switch', async () => {
  let busy = false
  const f = fixture({ account: async () => ({ ok: true, value: { canSwitch: !busy } }) })
  try {
    await f.face.saveProfile(input(), true)
    busy = true; f.face.activateProfile(''); await new Promise(r => setImmediate(r))
    assert.equal(f.host.value.wslActiveAccountProfileId, 'two')
    assert.equal(f.state().switchBusy, true)
    busy = false; f.face.activateProfile(''); await new Promise(r => setImmediate(r))
    assert.equal(f.host.value.wslActiveAccountProfileId, '')
    assert.equal(f.host.value.wslAccountProfiles.length, 2)
  } finally { f.controller.dispose() }
})

test('account-status rejection prevents active save and returns failure without changing storage', async () => {
  const f = fixture({ account: async () => ({ ok: false }) })
  try {
    assert.deepEqual(await f.face.saveProfile(input(), true), { ok: false, error: 'save-failed' })
    assert.equal(f.mutations.length, 0)
    assert.equal(f.state().profilesSaving, false)
    assert.equal(f.state().profilesFailed, true)
  } finally { f.controller.dispose() }
})

test('switch admission failure is not a settings write, and closing clears only the transient alert', async () => {
  const f = fixture({ account: async () => { throw new Error('transport failure for /relay-codex-account/switchStatus: HTTP 403') } })
  try {
    f.face.activateProfile('one')
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(f.state().profileFailure, 'authOwnerRequired')
    assert.equal(f.state().activeProfileId, '')
    assert.equal(f.mutations.length, 0)
    assert.equal(f.calls.length, 1)
    f.face.clearSwitchCheck()
    assert.equal(f.state().profileFailure, null)
    f.face.activateProfile('one')
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(f.state().profileFailure, 'authOwnerRequired')
    f.face.pauseRuntimeChecks()
    assert.equal(f.state().profileFailure, null)
    assert.equal(f.state().profilesFailed, false)
    assert.deepEqual(f.host.value.wslAccountProfiles, [one])
  } finally { f.controller.dispose() }
})

test('disposed controllers report disposed before save and after a late accepted write', async () => {
  const pending = deferred()
  const f = fixture({ write: () => pending.promise })
  const saving = f.face.saveProfile(input(), false)
  f.controller.dispose()
  assert.deepEqual(await f.face.saveProfile(input(), false), { ok: false, error: 'disposed' })
  pending.resolve(true)
  assert.deepEqual(await saving, { ok: false, error: 'disposed' })
})

test('disposing during account-status check prevents the pending write', async () => {
  const pending = deferred()
  const f = fixture({ account: () => pending.promise })
  const saving = f.face.saveProfile(input(), true)
  assert.equal(f.calls.length, 1)
  f.controller.dispose()
  pending.resolve({ ok: true, value: { canSwitch: true } })
  assert.deepEqual(await saving, { ok: false, error: 'disposed' })
  assert.equal(f.mutations.length, 0)
})
