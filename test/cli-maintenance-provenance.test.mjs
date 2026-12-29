import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import path from 'node:path';
import { CodexCliMaintenance, NPM_PROVENANCE_NODE, NPM_PROVENANCE_SCRIPT, NPM_UPGRADE_SCRIPT } from '../codex-cli-maintenance.mjs';

// Run the exact fixed provenance program with an entirely synthetic filesystem.
function proof(options = {}) {
  const prefix = '/home/mock/.npm', root = prefix + '/lib/node_modules', bin = root + '/@openai/codex/bin/codex.js';
  const npm = '/usr/lib/node_modules/npm/bin/npm-cli.js', alias = prefix + '/bin/codex';
  const files = {
    [root + '/@openai/codex/package.json']: { name: '@openai/codex', version: '0.100.0', bin: { codex: 'bin/codex.js' }, ...options.pkg },
    '/usr/lib/node_modules/npm/package.json': { name: 'npm', bin: { npm: 'bin/npm-cli.js' }, ...options.manager },
  };
  let output = '';
  const process = { argv: ['node', options.exe ?? bin, options.alias ?? alias, npm, options.prefix ?? prefix, options.root ?? root, '0.100.0', options.expected ?? ''],
    getuid: () => options.uid ?? 1000, env: options.env ?? {}, stdout: { write: value => { output += value; } } };
  const fs = { constants: { W_OK: 2 },
    realpathSync: p => p === alias ? options.symlinkTarget ?? bin : p,
    readFileSync: p => { if (!files[p]) throw Object.assign(Error('missing'), { code: 'ENOENT' }); return JSON.stringify(files[p]); },
    lstatSync: () => ({ isSymbolicLink: () => options.symlink !== false }),
    statSync: () => ({ uid: options.owner ?? 1000, dev: 1, ino: 2, size: 64, mtimeMs: 123 }),
    accessSync: () => { if (options.readOnly) throw Object.assign(Error('denied'), { code: 'EACCES' }); },
  };
  vm.runInNewContext(NPM_PROVENANCE_NODE, { process, require: id => id === 'node:fs' ? fs : path.posix });
  return { result: JSON.parse(output), exitCode: process.exitCode };
}
test('exact provenance program proves same user-owned npm bin/prefix; custom/non-npm/root/unwritable fail closed', () => {
  assert.equal(proof().result.supported, true);
  for (const options of [{ exe: '/home/mock/custom-codex' }, { alias: '/home/mock/wrapper' }, { symlink: false }, { symlinkTarget: '/other/bin' },
    { pkg: { name: 'other' } }, { pkg: { version: '0.99.0' } }, { pkg: { bin: { codex: 'wrapper.js' } } }, { prefix: '/other' }, { root: '/other' }]) {
    assert.equal(proof(options).result.supported, false, JSON.stringify(options));
  }
  for (const manager of ['bun', 'cargo']) assert.equal(proof({ manager: { name: manager } }).result.reason, 'manager');
  assert.equal(proof({ uid: 0 }).result.reason, 'root');
  assert.equal(proof({ env: { SUDO_USER: 'other' } }).result.reason, 'root');
  assert.equal(proof({ owner: 0 }).result.reason, 'permissions'); assert.equal(proof({ readOnly: true }).result.reason, 'permissions');
  assert.equal(proof({ expected: 'different' }).exitCode, 42);
  assert.equal(proof({ expected: JSON.stringify(proof().result) }).exitCode, undefined);
});
test('uncertain installer cleanup latches mutation lease instead of permitting another installer', async () => {
  let installs = 0, releases = 0, locked = false;
  const launch = { distribution: 'Ubuntu', executable: '/home/mock/codex', homeDirectory: '/home/mock', env: {},
    argsPrefix: ['--exec', '/usr/bin/env', '/home/mock/codex'] };
  const provenance = { supported: true, reason: 'supported', prefix: '/home/mock/.npm', npm: '/npm', alias: '/home/mock/codex', identity: [] };
  const service = new CodexCliMaintenance({
    runtime: { maintenanceContext: () => ({ launch, fingerprint: 'mock', fence() {} }), acquireMaintenance: () => {
      if (locked) throw Object.assign(Error('locked'), { code: 'CODEX_MAINTENANCE_BUSY' }); locked = true; return () => { locked = false; releases++; };
    } },
    run: async (_command, args, options) => {
      if (args.includes('dsh-codex-maintenance-cleanup')) { assert.equal(options.signal, undefined); throw Error('Linux cleanup unavailable'); }
      if (args.at(-1) === '--version') return { stdout: 'codex-cli 0.100.0', code: 0 };
      if (args.includes(NPM_PROVENANCE_SCRIPT)) return { stdout: JSON.stringify(provenance), code: 0 };
      if (args.includes(NPM_UPGRADE_SCRIPT)) { installs++; throw Error('timeout'); }
      throw Error('unexpected');
    },
    fetchImpl: async () => Response.json({ name: '@openai/codex', version: '0.170.0' }),
  });
  const first = await service.check({}, { browser: true });
  await assert.rejects(service.upgrade({ intent: first.intent.token, confirmed: true }, { browser: true }), { code: 'CODEX_MAINTENANCE_CLEANUP' });
  assert.equal(releases, 0); assert.equal(locked, true);
  await assert.rejects(service.check({}, { browser: true }), { code: 'CODEX_MAINTENANCE_CLEANUP' });
  await assert.rejects(service.read(), { code: 'CODEX_MAINTENANCE_CLEANUP' });
  assert.equal(installs, 1); assert.equal(releases, 0); service.dispose(); assert.equal(locked, true);
});
