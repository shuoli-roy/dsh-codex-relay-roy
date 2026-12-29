import test from 'node:test';
import assert from 'node:assert/strict';
import { CodexCliMaintenance, stableCodexVersion, parseCodexVersion, compareCodexVersions, fetchLatestCodex,
  CODEX_REGISTRY_URL, NPM_PROVENANCE_SCRIPT, NPM_PROVENANCE_NODE, NPM_UPGRADE_SCRIPT } from '../codex-cli-maintenance.mjs';
import { CodexRuntimeController } from '../plugin.mjs';

const tick = () => new Promise(resolve => setImmediate(resolve));
function fixture(options = {}) {
  let current = '0.100.0', fingerprint = 'runtime-1', busy = false, released = 0;
  const calls = [], registry = [];
  const launch = { distribution: 'Ubuntu', executable: '/home/mock/.npm/lib/node_modules/@openai/codex/bin/codex.js', homeDirectory: '/home/mock', env: {},
    argsPrefix: ['--distribution', 'Ubuntu', '--cd', '/home/mock', '--exec', '/usr/bin/env', 'HOME=/home/mock', 'DSH_CODEX_WSL_INSTANCE=LIVE-DO-NOT-KILL', '/home/mock/.npm/lib/node_modules/@openai/codex/bin/codex.js'] };
  const provenance = () => options.provenance ?? { supported: true, reason: 'supported', prefix: '/home/mock/.npm', npm: '/usr/lib/node_modules/npm/bin/npm-cli.js', alias: '/home/mock/.npm/bin/codex', identity: ['mock', current] };
  const runtime = {
    maintenanceContext: () => { const captured = fingerprint; return { launch, fingerprint, selectedExecutable: '/home/mock/.npm/bin/codex', fence() {
      if (captured !== fingerprint) throw Object.assign(Error('private'), { code: 'CODEX_MAINTENANCE_STALE' });
    } }; },
    acquireMaintenance: () => { if (busy) throw Object.assign(Error('busy'), { code: 'CODEX_MAINTENANCE_BUSY' }); busy = true; return () => { busy = false; released++; }; },
  };
  const run = async (_cmd, args, opts) => {
    calls.push({ args, opts });
    if (args.includes('dsh-codex-maintenance-cleanup')) {
      if (options.cleanupError) throw Error('cleanup inaccessible');
      return { stdout: '', code: 0 };
    }
    if (args.at(-1) === '--version') {
      if (options.versionError) throw Error('secret token path');
      return { stdout: options.versionOutput ?? `codex-cli ${current}\n`, code: 0 };
    }
    if (args.includes(NPM_PROVENANCE_SCRIPT)) return { stdout: JSON.stringify(provenance()), code: 0 };
    if (args.includes(NPM_UPGRADE_SCRIPT)) {
      if (options.install) await options.install(args, opts);
      if (options.installError) throw Error('npm private token');
      if (!options.noVersionChange) current = args.at(-1);
      return { stdout: 'never expose npm output', code: 0 };
    }
    throw Error('Unexpected mock command');
  };
  const service = new CodexCliMaintenance({ runtime, run, uuid: () => 'mock-intent', now: () => options.now ?? 1000,
    fetchImpl: async (url, init) => { registry.push([url, init]); if (options.registryError) throw Error('private'); return Response.json({ name: '@openai/codex', version: options.latest ?? '0.170.0' }); } });
  return { service, calls, registry, runtime, setFingerprint: value => { fingerprint = value; }, setVersion: value => { current = value; }, setBusy: value => { busy = value; }, released: () => released };
}

test('strict versions reject prereleases, whitespace, injection, leading zeros and overflow', () => {
  for (const value of ['latest', 'v1.2.3', '01.2.3', '1.2.3-rc.1', '1.2.3+build', '1.2.3\n', '1.2.3;id', '100000000.1.1', null]) assert.equal(stableCodexVersion(value), null);
  assert.equal(stableCodexVersion('0.170.0'), '0.170.0');
  assert.equal(parseCodexVersion('codex-cli 0.170.0\n'), '0.170.0');
  for (const value of ['random 1.2.3', 'codex 1.2.3 secret', 'codex-cli 1.2.3-beta', 'secret\ncodex-cli 1.2.3']) assert.equal(parseCodexVersion(value), null);
  assert.equal(compareCodexVersions('0.9.0', '0.10.0'), -1);
  assert.equal(compareCodexVersions('1.0.0', '0.170.0'), 1);
  assert.equal(compareCodexVersions('0.170.0', '0.170.0'), 0);
});

test('read probes actual selected executable; visiting never contacts registry or installs', async () => {
  const f = fixture(); const result = await f.service.read();
  assert.equal(result.current, '0.100.0'); assert.equal(result.comparison, 'unchecked'); assert.equal(result.intent, null);
  assert.match(result.runtime.executable, /@openai\/codex/); assert.equal(result.runtime.distribution, 'Ubuntu');
  assert.equal(f.registry.length, 0); assert.equal(f.calls.length, 2);
  assert.ok(f.calls.every(call => call.opts.shell === false && call.opts.timeout <= 15000 && call.opts.maxBuffer === 65536));
  assert.ok(f.calls.every(call => call.args.some(arg => arg.startsWith('DSH_CODEX_MAINTENANCE_INSTANCE='))));
  assert.ok(f.calls.every(call => !call.args.some(arg => arg.includes('LIVE-DO-NOT-KILL'))));
});

test('check reports update/current/newer without downgrades or mutation and only browser gets intent', async () => {
  for (const [current, comparison] of [['0.100.0', 'update'], ['0.170.0', 'current'], ['1.0.0', 'newer']]) {
    const f = fixture(); f.setVersion(current);
    const agent = await f.service.check(); assert.equal(agent.comparison, comparison); assert.equal(agent.intent, null);
    const browser = await f.service.check({}, { browser: true });
    assert.equal(Boolean(browser.intent), comparison === 'update');
    assert.equal(browser.registry, 'https://registry.npmjs.org'); assert.equal(f.registry[0][0], CODEX_REGISTRY_URL);
    assert.equal(f.registry[0][1].redirect, 'error'); assert.ok(!f.calls.some(call => call.args.includes(NPM_UPGRADE_SCRIPT)));
  }
});

for (const [name, options, expected] of [
  ['missing', { versionError: true }, 'unavailable'], ['malformed', { versionOutput: 'codex-cli latest' }, 'unparseable'],
]) test('unknown actual version (' + name + ') is never current', async () => {
  const f = fixture(options); const value = await f.service.check({}, { browser: true });
  assert.equal(value.current, null); assert.equal(value.probe, expected); assert.equal(value.comparison, 'unknown'); assert.equal(value.intent, null);
});

test('registry failure is unknown, never up-to-date or installable', async () => {
  const f = fixture({ registryError: true }); const value = await f.service.check({}, { browser: true });
  assert.equal(value.current, '0.100.0'); assert.equal(value.comparison, 'registry-unavailable'); assert.equal(value.latest, null); assert.equal(value.intent, null);
});

for (const reason of ['manual', 'manager', 'root', 'permissions']) test('unsupported installation ' + reason + ' has no automatic upgrade', async () => {
  const f = fixture({ provenance: { supported: false, reason } });
  const value = await f.service.check({}, { browser: true });
  assert.equal(value.current, '0.100.0'); assert.equal(value.comparison, 'update'); assert.equal(value.upgrade.reason, reason); assert.equal(value.intent, null);
});

test('separate browser confirmation pins exact target and reprobes actual executable after npm', async () => {
  const f = fixture(); const checked = await f.service.check({}, { browser: true });
  await assert.rejects(f.service.upgrade({ intent: checked.intent.token, confirmed: true }), { code: 'CODEX_MAINTENANCE_FORBIDDEN' });
  const value = await f.service.upgrade({ intent: checked.intent.token, confirmed: true }, { browser: true });
  assert.equal(value.upgraded, true); assert.equal(value.runningRuntimeUnchanged, true); assert.equal(value.current, checked.intent.target); assert.equal(f.released(), 1);
  const install = f.calls.find(call => call.args.includes(NPM_UPGRADE_SCRIPT));
  assert.equal(install.args.at(-1), '0.170.0'); assert.equal(install.opts.timeout, 120000); assert.equal(install.opts.shell, false);
  assert.equal(install.args[install.args.indexOf(NPM_UPGRADE_SCRIPT) + 1], 'dsh-codex-maintenance');
  assert.match(NPM_UPGRADE_SCRIPT, /--prefix "\$prefix" --registry=https:\/\/registry.npmjs.org --@openai:registry=https:\/\/registry.npmjs.org --strict-ssl=true --ignore-scripts/);
  assert.doesNotMatch(NPM_UPGRADE_SCRIPT, /\bsudo\b(?!,)/); // comment has 'No sudo,' only
  assert.ok(f.calls.slice(f.calls.indexOf(install) + 1).some(call => call.args.at(-1) === '--version'));
  await assert.rejects(f.service.upgrade({ intent: checked.intent.token, confirmed: true }, { browser: true }), { code: 'CODEX_MAINTENANCE_STALE' });
});

test('explicit confirmation and exact DTO are required, arbitrary package/version/repo refused', async () => {
  const f = fixture(); const value = await f.service.check({}, { browser: true });
  for (const input of [{ intent: value.intent.token }, { intent: value.intent.token, confirmed: false }, { intent: value.intent.token, confirmed: true, target: 'evil' }]) {
    await assert.rejects(f.service.upgrade(input, { browser: true }), { code: 'CODEX_MAINTENANCE_INPUT' });
  }
  assert.ok(!f.calls.some(call => call.args.includes(NPM_UPGRADE_SCRIPT)));
});

test('server revalidates runtime, version, provenance and busy state before mutation', async () => {
  for (const change of ['runtime', 'version', 'busy']) {
    const f = fixture(); const value = await f.service.check({}, { browser: true });
    if (change === 'runtime') f.setFingerprint('other'); else if (change === 'version') f.setVersion('0.101.0'); else f.setBusy(true);
    await assert.rejects(f.service.upgrade({ intent: value.intent.token, confirmed: true }, { browser: true }), { code: change === 'busy' ? 'CODEX_MAINTENANCE_BUSY' : 'CODEX_MAINTENANCE_STALE' });
    assert.ok(!f.calls.some(call => call.args.includes(NPM_UPGRADE_SCRIPT)));
  }
});

test('expired or changed-provenance confirmations cannot install, even with the same executable path', async () => {
  const options = { now: 1000 };
  const f = fixture(options); const checked = await f.service.check({}, { browser: true });
  options.now += 120001;
  await assert.rejects(f.service.upgrade({ intent: checked.intent.token, confirmed: true }, { browser: true }), { code: 'CODEX_MAINTENANCE_STALE' });
  assert.ok(!f.calls.some(call => call.args.includes(NPM_UPGRADE_SCRIPT)));
  const other = fixture(); const result = await other.service.check({}, { browser: true });
  other.service.run = async (_command, args) => ({ stdout: args.at(-1) === '--version' ? 'codex-cli 0.100.0' : JSON.stringify({ supported: false, reason: 'manual' }), code: 0 });
  await assert.rejects(other.service.upgrade({ intent: result.intent.token, confirmed: true }, { browser: true }), { code: 'CODEX_MAINTENANCE_STALE' });
  assert.equal(other.released(), 1);
});

test('failed/partial install and unchanged post-install version never claim success', async () => {
  for (const options of [{ installError: true }, { noVersionChange: true }]) {
    const f = fixture(options); const value = await f.service.check({}, { browser: true });
    await assert.rejects(f.service.upgrade({ intent: value.intent.token, confirmed: true }, { browser: true }), { code: options.installError ? 'CODEX_MAINTENANCE_INSTALL' : 'CODEX_MAINTENANCE_VERIFY' });
    assert.equal(f.released(), 1);
    if (options.installError) {
      const cleanup = f.calls.filter(call => call.args.includes('dsh-codex-maintenance-cleanup'));
      assert.deepEqual(cleanup.map(call => call.args.at(-1)), ['TERM', 'KILL', 'CHECK']);
      assert.ok(cleanup.every(call => !call.args.includes('LIVE-DO-NOT-KILL')));
    }
  }
});

test('duplicate upgrade while npm is pending is refused and lease always released', async () => {
  let finish;
  const f = fixture({ install: () => new Promise(resolve => { finish = resolve; }) });
  const value = await f.service.check({}, { browser: true });
  const pending = f.service.upgrade({ intent: value.intent.token, confirmed: true }, { browser: true });
  await tick();
  await assert.rejects(f.service.check(), { code: 'CODEX_MAINTENANCE_BUSY' });
  await assert.rejects(f.service.upgrade({ intent: value.intent.token, confirmed: true }, { browser: true }), { code: 'CODEX_MAINTENANCE_STALE' });
  finish(); await pending; assert.equal(f.released(), 1);
});

test('browser receipt outlives HTTP response, does not duplicate installs, expires and cannot leak through a tool read', async () => {
  let finish; const options={now:1234,install:()=>new Promise(resolve=>{finish=resolve})};
  const f=fixture(options); const agent=await f.service.check(); assert.equal(agent.backgroundSupported,undefined);
  const checked=await f.service.check({}, {browser:true}); assert.equal(checked.backgroundSupported,true);
  const input={intent:checked.intent.token,confirmed:true,background:true}; const request=new AbortController();
  const receipt=await f.service.upgrade(input,{browser:true,signal:request.signal});request.abort();await tick();
  assert.deepEqual(Object.keys(receipt).sort(),['jobId','pending']);assert.match(receipt.jobId,/^[a-f\d-]{36}$/);
  const query={jobId:receipt.jobId}; const status=()=>f.service.status(query,{browser:true});
  assert.deepEqual(await status(),receipt); await assert.rejects(f.service.status(query),{code:'CODEX_MAINTENANCE_FORBIDDEN'});
  await assert.rejects(f.service.status({jobId:'no-such-job'},{browser:true}),{code:'CODEX_MAINTENANCE_STALE'});
  await assert.rejects(f.service.read(),{code:'CODEX_MAINTENANCE_BUSY'});
  await assert.rejects(f.service.check(),{code:'CODEX_MAINTENANCE_BUSY'});
  await assert.rejects(f.service.upgrade(input,{browser:true}),{code:'CODEX_MAINTENANCE_STALE'});
  finish();await tick(); const done=await status(); assert.equal(done.upgraded,true);assert.equal(done.current,checked.latest);
  assert.deepEqual(await status(),done); assert.equal(f.calls.filter(c=>c.args.includes(NPM_UPGRADE_SCRIPT)).length,1);
  assert.equal(f.released(),1); assert.equal((await f.service.read()).jobId,undefined);
  options.now+=300001; await assert.rejects(status(),{code:'CODEX_MAINTENANCE_STALE'}); assert.equal(f.service.job,null);
});

test('job disposal cancels an active installer, stale selection never receives another runtime result', async () => {
  let onAbort; const f=fixture({install:(_args,opts)=>new Promise((_resolve,reject)=>{
    onAbort=false;opts.signal.addEventListener('abort',()=>{onAbort=true;reject(Error('private'))},{once:true});
  })});
  const accept=async f=>{const checked=await f.service.check({},{browser:true});return f.service.upgrade({intent:checked.intent.token,confirmed:true,background:true},{browser:true})};
  const receipt=await accept(f);await tick();assert.equal(onAbort,false);f.service.dispose();await tick();
  assert.equal(onAbort,true);assert.equal(f.released(),1);assert.equal(f.service.job,null);
  await assert.rejects(f.service.status({jobId:receipt.jobId},{browser:true}),{code:'CODEX_MAINTENANCE_CANCELLED'});
  const g=fixture();const first=await accept(g);await tick();g.setFingerprint('different');
  await assert.rejects(g.service.status({jobId:first.jobId},{browser:true}),{code:'CODEX_MAINTENANCE_STALE'});
  g.setVersion('0.100.0');const next=await accept(g);assert.notEqual(next.jobId,first.jobId);
  await assert.rejects(g.service.status({jobId:first.jobId},{browser:true}),{code:'CODEX_MAINTENANCE_STALE'});
  await tick();assert.equal((await g.service.status({jobId:next.jobId},{browser:true})).upgraded,true);g.service.dispose();
});

test('registry enforces official name, strict stable version, status and byte limit', async () => {
  for (const response of [Response.json({ name: 'evil', version: '1.2.3' }), Response.json({ name: '@openai/codex', version: '1.2.3-beta' }),
    new Response('private', { status: 502 }), new Response('x'.repeat(256)), new Response('{}', { headers: { 'content-length': '9999999' } })]) {
    await assert.rejects(fetchLatestCodex({ fetchImpl: async () => response, maxBytes: 128 }), { code: 'CODEX_MAINTENANCE_REGISTRY' });
  }
});

test('registry timeout and service disposal abort pending network work', async () => {
  let aborted = false;
  await assert.rejects(fetchLatestCodex({ timeoutMs: 10, fetchImpl: (_url, { signal }) => new Promise((_resolve, reject) => signal.addEventListener('abort', () => { aborted = true; reject(Error('abort')); })) }), { code: 'CODEX_MAINTENANCE_REGISTRY' });
  assert.equal(aborted, true);
  const f = fixture(); let seenSignal;
  f.service.fetchImpl = (_url, { signal }) => { seenSignal = signal; return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(Error('abort')))); };
  const pending = f.service.check(); await tick(); f.service.dispose();
  await assert.rejects(pending, { code: 'CODEX_MAINTENANCE_CANCELLED' }); assert.equal(seenSignal.aborted, true);
});

test('provenance proof fixes package, bin symlink, same npm prefix and uid/writability; never sudo', () => {
  for (const fragment of ["pkg.name !== '@openai/codex'", "manager.name !== 'npm'", "process.getuid() === 0", "fs.constants.W_OK", "fs.statSync(p).uid !== uid", "!fs.lstatSync(prefixBin).isSymbolicLink()", "real(alias) !== real(expectedBin)", "path.join(prefix, 'lib/node_modules')"]) assert.ok(NPM_PROVENANCE_NODE.includes(fragment));
  assert.ok(NPM_UPGRADE_SCRIPT.includes('"$expected" >/dev/null'));
});

test('global mutation lease fences every known controller and blocks new operations/start', async () => {
  const a = new CodexRuntimeController(), b = new CodexRuntimeController();
  for (const controller of [a, b]) {
    controller.started = true; controller.desiredCommand = 'wsl';
    controller.current = { command: 'wsl', runtime: { isReloadSafe: () => true, status: () => ({ state: 'connected' }) } };
  }
  try {
    b.current.runtime.isReloadSafe = () => false;
    assert.throws(() => a.acquireMaintenance(), { code: 'CODEX_MAINTENANCE_BUSY' });
    b.current.runtime.isReloadSafe = () => true;
    const login = b.acquireReloadLock('login');
    assert.throws(() => a.acquireMaintenance(), { code: 'CODEX_MAINTENANCE_BUSY' }); login();
    const release = a.acquireMaintenance();
    assert.throws(() => b.acquireReloadLock('login'), { code: 'CODEX_MAINTENANCE_BUSY' });
    assert.throws(() => b.request('account/login/start'), { code: 'CODEX_MAINTENANCE_BUSY' });
    await assert.rejects(b.sendMessage('s', {}), { code: 'CODEX_MAINTENANCE_BUSY' });
    await assert.rejects(new CodexRuntimeController().start('wsl'), { code: 'CODEX_MAINTENANCE_BUSY' });
    release(); assert.equal(a.reloadLocks.size, 0); assert.equal(b.reloadLocks.size, 0);
  } finally { a.closed = true; b.closed = true; }
});
