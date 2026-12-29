import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {planRoyUpgrade} from '../scripts/upgrade-plan.mjs';
test('Roy identity is consistent across package, host, client loader and Typert',()=>{
 const pkg=JSON.parse(fs.readFileSync(new URL('../package.json',import.meta.url),'utf8'));assert.equal(pkg.name,'dsh-codex-relay-roy');
 assert.match(fs.readFileSync(new URL('../host-plugin.js',import.meta.url),'utf8'),/export const name = "dsh-codex-relay-roy"/);
 assert.match(fs.readFileSync(new URL('../lib/client.js',import.meta.url),'utf8'),/id:'dsh-codex-relay-roy'/);
 assert.match(fs.readFileSync(new URL('../lib/typert.host.js',import.meta.url),'utf8'),/package: ["']dsh-codex-relay-roy["']/);
 assert.match(fs.readFileSync(new URL('../cordis.patch.yml',import.meta.url),'utf8'),/name: 'dsh-codex-relay-roy'/);
});
test('Roy suffix is package identity only; user-facing relay titles keep original product name',()=>{
 const locales=fs.readFileSync(new URL('../src/client/locales.ts',import.meta.url),'utf8');const patch=fs.readFileSync(new URL('../cordis.patch.yml',import.meta.url),'utf8');
 assert.equal((locales.match(/runtimeTitle: 'DSH-Codex Relay'/g)??[]).length,2);
 assert.doesNotMatch(locales,/DSH-Codex Relay Roy/);assert.match(patch,/        name: DSH-Codex Relay\n/);assert.doesNotMatch(patch,/name: DSH-Codex Relay Roy/);
 assert.match(fs.readFileSync(new URL('../lib/client.js',import.meta.url),'utf8'),/dsh-codex-relay-roy/);
});
test('upgrade replaces old relay only, preserves unrelated bundles and all other manifest fields',()=>{
 const manifest={name:'dsh-profile-desktop',dependencies:{'dsh-codex-connect-roy':'file:kit'},dsh:{profile:{bundles:['base','dsh-standard-wsl-roy','dsh-codex-native-wsl','voice','dsh-codex-connect-roy'],selectedDefault:'standard-wsl'}},custom:{x:1}};
 const copy=structuredClone(manifest);const next=planRoyUpgrade(manifest);assert.deepEqual(manifest,copy);assert.deepEqual(next.dsh.profile.bundles,['base','dsh-standard-wsl-roy','dsh-codex-relay-roy','voice','dsh-codex-connect-roy']);assert.equal(next.dependencies,manifest.dependencies);assert.equal(next.custom,manifest.custom);assert.equal(next.dsh.profile.selectedDefault,'standard-wsl');assert.deepEqual(planRoyUpgrade(next),next);
});
test('upgrade rejects uninitialized or conflicting profiles',()=>{assert.throws(()=>planRoyUpgrade({name:'dsh-profile-web'}));assert.throws(()=>planRoyUpgrade({name:'dsh-profile-desktop',dsh:{profile:{bundles:['relay-dsh-plugin-codex']}}}));});
