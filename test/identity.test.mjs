import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { planRelayUpgrade } from '../scripts/upgrade-plan.mjs'

const read = file => fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8')
const pkg = JSON.parse(read('package.json'))

test('Relay package identity is consistent across package, host, client loader and Typert', () => {
  assert.equal(pkg.name, 'dsh-codex-relay')
  assert.equal(pkg.version, '0.4.0')
  assert.equal(pkg.displayName, 'DSH-Codex Relay')
  assert.equal(pkg.author, 'shuoli-roy')
  assert.ok(pkg.contributors.includes('yangbobo2021'), 'upstream MIT attribution stays in package metadata')
  assert.doesNotMatch(pkg.description, /\bRoy\b/)
  assert.doesNotMatch(pkg.version, /roy/)
  assert.match(read('host-plugin.js'), /export const name = "dsh-codex-relay"/)
  assert.match(read('lib/client.js'), /window\.__ModuleLoader__\.load\(\{id:'dsh-codex-relay'/)
  assert.match(read('lib/typert.host.js'), /package: ["']dsh-codex-relay["']/)
  assert.match(read('typert.host.mjs'), /package: 'dsh-codex-relay'/)
  assert.match(read('cordis.patch.yml'), /\bid: relay-codex-host\n\s+name: 'dsh-codex-relay'/)
  assert.match(read('scripts/build.mjs'), /id:'\$\{pkg\.name\}'/)
})

test('formal plugin title stays "DSH-Codex Relay"; the preset uses lowercase r; durable keys survive', () => {
  const patch = read('cordis.patch.yml')
  const locales = read('src/client/locales.ts')
  assert.equal((locales.match(/runtimeTitle: 'DSH-Codex Relay'/g) ?? []).length, 2)
  assert.doesNotMatch(locales, /DSH-Codex Relay Roy/)
  assert.match(patch, /- id: preset-relay-codex\n\s+name: '@deepseek-ai\/dsh-agent-preset'\n\s+config:\n\s+id: relay-codex\n\s+name: DSH-Codex relay\n/)
  assert.doesNotMatch(patch, /name: DSH-Codex Relay\n/)
  assert.match(read('presets/relay-codex/preset.yml'), /^name: DSH-Codex relay$/m)
  assert.match(read('icon.svg'), /<title>DSH-Codex Relay<\/title>/)
  // Persisted/compatibility identifiers are deliberately not renamed with the package.
  assert.match(read('host-plugin.js'), /export const CODEX_SETTINGS_NAMESPACE = "relay-codex-host"/)
  assert.match(read('cordis.patch.yml'), /- id: relay-codex-host\n/)
  assert.match(read('src/client/TurnWorkbench.tsx'), /const typeId='dsh-codex-relay-roy\/workbench'/)
  assert.ok(read('lib/client.js').includes('dsh-codex-relay-roy/workbench'))
  assert.match(read('lib/client.js'), /repos: \["dsh-codex-relay-roy"\]/, 'updater still accepts the previous repository name')
  assert.equal((locales.match(/statsRateRelay: 'DSH-Codex Relay（relay-codex）'/g) ?? []).length, 1)
  assert.equal((locales.match(/statsRateRelay: 'Dsh-Codex Relay \(relay-codex\)'/g) ?? []).length, 1)
  assert.doesNotMatch(locales, /Roy relay/)
})

test('upgrade replaces old relay bundles only, preserves unrelated bundles and all other manifest fields', () => {
  const manifest = {
    name: 'dsh-profile-desktop',
    dependencies: { 'dsh-codex-connect-roy': 'file:kit' },
    dsh: { profile: { bundles: ['base', 'dsh-standard-wsl-roy', 'dsh-codex-native-wsl', 'dsh-codex-relay-roy', 'voice', 'dsh-codex-connect-roy'], selectedDefault: 'standard-wsl' } },
    custom: { x: 1 },
  }
  const copy = structuredClone(manifest)
  const next = planRelayUpgrade(manifest)
  assert.deepEqual(manifest, copy)
  assert.deepEqual(next.dsh.profile.bundles, ['base', 'dsh-standard-wsl-roy', 'dsh-codex-relay', 'voice', 'dsh-codex-connect-roy'])
  assert.equal(next.dependencies, manifest.dependencies)
  assert.equal(next.custom, manifest.custom)
  assert.equal(next.dsh.profile.selectedDefault, 'standard-wsl')
  assert.deepEqual(planRelayUpgrade(next), next)
})

test('upgrade rejects uninitialized or conflicting profiles', () => {
  assert.throws(() => planRelayUpgrade({ name: 'dsh-profile-web' }))
  assert.throws(() => planRelayUpgrade({ name: 'dsh-profile-desktop', dsh: { profile: { bundles: ['relay-dsh-plugin-codex'] } } }))
})
