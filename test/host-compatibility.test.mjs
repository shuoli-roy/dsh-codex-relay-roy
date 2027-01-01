import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Context } from '@deepseek-ai/cordis';
import { SessionId, SESSION_FORMAT_VERSION } from '@deepseek-ai/dsh-session';
import { Session, SessionStore } from '@deepseek-ai/dsh-session-store';
import { PersistedSessionDataService } from '@deepseek-ai/dsh-session-data-persisted';
import { LlmRuntime, LlmAdapter } from '@deepseek-ai/dsh-llm';
import { detachedSession } from './helpers/session-data-fixture.mjs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const hostRange = '^0.4.0-rc.1';
test('Relay takes host core from optional host peers, never runtime dependencies', () => {
  assert.equal(pkg.version, '0.4.0');
  assert.equal(pkg.engines.dsh, hostRange);
  assert.equal(pkg.engines.node, '^24.22.3 || >=26.13.1');
  for (const name of ['dsh-llm', 'dsh-session', 'dsh-session-store', 'dsh-scope', 'dsh-typert-protocol']) {
    const key = '@deepseek-ai/' + name;
    assert.equal(pkg.dependencies[key], undefined);
    assert.equal(pkg.peerDependencies[key], hostRange);
    assert.equal(pkg.peerDependenciesMeta[key].optional, true);
  }
  assert.equal(pkg.dependencies['@deepseek-ai/cordis'], undefined);
  assert.equal(pkg.peerDependencies['@deepseek-ai/cordis'], '~4.3.0');
  assert.equal(pkg.peerDependencies.react, '^19.3.1');
  assert.ok(!pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-settings-plugins'), 'removed settings-plugins package is no longer injected');
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-store'), 'the host-provided snapshot store module remains available');
  assert.ok(!pkg.dsh.client.inject.includes('relay-dsh-plugin-session-import'), 'panel import does not mount the old sidebar client');
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-api-remotes'), 'the updater uses the native remote service');
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-plugin-manager'), 'Relay contributes to the Plugins page');
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-settings'), 'configForms still comes from ui-settings');
  assert.doesNotMatch(readFileSync(new URL('../cordis.patch.yml', import.meta.url),'utf8'), /relay-session-import-for-codex|vendor\/session-import/);
  // 0.4 client source must not reference removed settings-plugins types/slots,
  // and Relay 0.4.0 registers only on the Plugins page, not in Settings.
  for (const file of ['src/client/index.ts', 'src/client/CodexCard.tsx']) {
    assert.doesNotMatch(readFileSync(new URL('../' + file, import.meta.url), 'utf8'),
      /dsh-client-ui-settings-plugins|slots\.inject\(['"]settings\.plugins\.tab|name:\s*['"]settings\.plugins\.tab/, file);
  }
  const indexSource = readFileSync(new URL('../src/client/index.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(indexSource, /slots\.inject\(['"]settings\.section|name:\s*['"]settings\.section/i);
  assert.match(indexSource, /slots\.inject\('plugins\.bundle\.config'/);
  assert.match(indexSource, /key:\s*'dsh-codex-relay'/);
  assert.match(indexSource, /slots\.inject\('plugins\.row\.config'/);
  assert.match(indexSource, /key:\s*'dsh-codex-relay#relay-codex-host'/);
  assert.match(indexSource, /slots\.inject\('plugins\.bundle\.settings'/);
  assert.match(indexSource, /createGithubUpdaterToolkit\(React\)\.installGithubUpdater\(ctx, React/);
  assert.match(indexSource, /packageName:\s*'dsh-codex-relay', repo:\s*'dsh-codex-relay', repos:\s*\['dsh-codex-relay-roy'\]/);
});

const turns = [{ id: 'turn-a', status: 'completed', items: [
  { id: 'user-a', type: 'userMessage', content: [{ type: 'text', text: 'hello' }] },
  { id: 'assistant-a', type: 'agentMessage', text: 'world' },
  { id: 'command-a', type: 'commandExecution', command: 'echo ok', aggregatedOutput: 'ok', exitCode: 0 },
] }];
const requestConfig = { provider: 'relay-codex', model: 'test-model' };
const headerOf = (id, extra = {}) => ({ id, version: SESSION_FORMAT_VERSION, createdAt: 0, isSeeded: false, ...extra });

test('real host accepts imported seed, surface messages and incremental projection', async () => {
  const { buildCodexHistorySeed, projectCodexHistory, codexHistoryRebuildReason } = await import('../dsh-import-target.js');
  const { sessionEvents, sessionEventCount } = await import('../dsh-compat.mjs');
  const seed = buildCodexHistorySeed(turns, 1000, { terminalOnly: true, requestConfig });
  const session = detachedSession({ header: headerOf(SessionId('relay-compat-test')), events: seed, mode: 'create' });
  assert.equal(session.deriveMessages().length, 4);
  assert.equal(codexHistoryRebuildReason(session, turns, { requestConfig }), null);
  assert.equal(projectCodexHistory(session, turns, { terminalOnly: true }).projectedTurns, 0);
  const more = [{ id: 'turn-b', status: 'completed', items: [{ type: 'agentMessage', id: 'b', text: 'next' }] }];
  assert.equal(projectCodexHistory(session, more).projectedTurns, 1);
  assert.equal(session.deriveMessages().at(-1).content[0].text, 'next');
  assert.equal(sessionEvents(session).length, sessionEventCount(session));
  assert.equal(sessionEvents(session, seed.length).length, sessionEventCount(session) - seed.length);
});

test('persistence handle compatibility closes read/write handles and preserves rc.5 read envelopes', async () => {
  const { loadPersistedSession, appendPersistedEvents, writePersistedSession } = await import('../dsh-compat.mjs');
  const calls = [];
  const header = headerOf(SessionId('relay-compat-persist'));
  const events = [{ seq: 0, time: 0, type: 'turn/start', data: { turn: 1 } }];
  const handle = { header, inheritedEventCount: 0, read: async () => ({ eventState: 'shared-frozen', events }),
    append: async value => { assert.deepEqual(value, events); calls.push('append'); },
    flush: async () => { calls.push('flush'); }, close: async () => { calls.push('close'); } };
  const persistence = { open: async (id, mode) => { assert.equal(id, header.id); calls.push(mode); return handle; },
    create: async (value, options) => { assert.deepEqual(value, header); assert.deepEqual(options, { inheritedEventCount: 0 }); calls.push('create'); return handle; } };
  const loaded = await loadPersistedSession(persistence, header.id);
  assert.deepEqual(loaded, { meta: header, inheritedEventCount: 0, events });
  await appendPersistedEvents(persistence, header.id, events);
  await writePersistedSession(persistence, header, events);
  assert.deepEqual(calls, ['read', 'close', 'write', 'append', 'flush', 'close', 'create', 'append', 'flush', 'close']);
});

// A fake persistence service: one write handle per open id, recording each batch.
function fakePersistence({ list = () => [], openEvents = () => [] } = {}) {
  const appended = [];
  const closed = [];
  return {
    appended, closed,
    persistence: {
      list: async () => list(),
      open: async (id, mode) => {
        const events = openEvents(id);
        return { header: events.header, inheritedEventCount: events.inheritedEventCount ?? 0,
          read: async () => ({ eventState: 'shared-frozen', events: events.events }),
          append: async batch => { assert.equal(mode, 'write'); appended.push(...batch); },
          flush: async () => {}, close: async () => { closed.push(String(id)); } };
      },
      create: async (header, options) => ({ header, inheritedEventCount: options.inheritedEventCount ?? 0,
        read: async () => ({ eventState: 'shared-frozen', events: [] }),
        append: async () => {}, flush: async () => {}, close: async () => { closed.push(String(header.id)); } }),
    },
  };
}

async function hostContext(persistence) {
  const root = new Context();
  root.provide('sessionPersistence', persistence);
  await root.plugin(PersistedSessionDataService).await();
  await root.plugin(SessionStore).await();
  return root;
}

test('import target restores and syncs with the real Cordis-owned SessionStore', async () => {
  const { DshCodexImportTarget, buildCodexHistorySeed } = await import('../dsh-import-target.js');
  const id = SessionId('relay-import-restore');
  const events = buildCodexHistorySeed(turns, 1000, { requestConfig });
  const header = headerOf(id);
  const fake = fakePersistence({
    list: () => [{ header, revision: 'revision-1' }],
    openEvents: () => ({ header, inheritedEventCount: 0, events }),
  });
  const root = await hostContext(fake.persistence);
  try {
    const ctx = { sessions: root.sessions, sessionData: root.sessionData, agents: { get: () => undefined },
      sessionPersistence: fake.persistence };
    const target = new DshCodexImportTarget({ ctx });
    assert.equal((await target.loadPersistedIds()).has(id), true);
    const acquired = await target.acquireSessionForSync(id);
    assert.equal(acquired.live, false);
    assert.equal(root.sessions.get(id), undefined, 'offline replay must not publish a transient store entry');
    assert.equal(acquired.session.deriveMessages().length, 4);
    acquired.session.append('turn/start', { turn: 2 });
    await target.persistAcquiredSession(acquired);
    assert.equal(fake.appended[0].seq, events.length);
    assert.equal(fake.appended.at(-1).type, 'turn/start');
    // The opened writer belongs to the detached replay and is released after use.
    await target.releaseAcquiredSession(acquired);
    assert.deepEqual(fake.closed, [String(id)]);
    // A live Session is the writer in use; no detached data is opened for it.
    const liveId = SessionId('relay-import-live');
    const data = await root.sessionData.create(liveId, { cwd: process.cwd() });
    const live = root.sessions.prepare(data, { mode: 'create' });
    const detach = root.sessions.enter(live);
    root.sessions.announce(live);
    try {
      const liveTarget = await target.acquireSessionForSync(liveId);
      assert.equal(liveTarget.live, true);
      assert.equal(liveTarget.session, live);
      await target.persistAcquiredSession(liveTarget);
    } finally { detach(); }
  } finally { await root.fiber.dispose(); }
});

test('import target prepare creates SessionData and uses agents.createFromData with preserved metadata', async () => {
  const { DshCodexImportTarget, buildCodexHistorySeed } = await import('../dsh-import-target.js');
  const { CODEX_PRESET } = await import('../codex-adapter.js');
  const list = [];
  const root = new Context();
  try {
    await root.plugin(PersistedSessionDataService).await();
    let created;
    const ctx = {
      sessionPersistence: { list: async () => list },
      sessionData: root.sessionData,
      agents: {
        get: () => undefined,
        async createFromData(data, options) {
          created = { data, options };
          // Construction validates the seed and adds the end-seed marker.
          const session = Session.fromData(data, { mode: 'create' });
          return { agent: { session, id: session.id }, dispose: async () => {} };
        },
      },
    };
    const source = { id: 'thread', turns, cwd: '/fixture/source', createdAt: 1000, updatedAt: 2000, name: 'fixture' };
    const runtime = { readThread: async () => source, isNativeRuntime: () => true, status: () => ({ runtime: {} }) };
    const target = new DshCodexImportTarget({ ctx, runtime, logger: {} });
    const binding = { threadId: 'thread', sessionId: 'relay-import-prepare', bindingMode: 'imported',
      importState: 'committed', config: { model: requestConfig.model } };
    const result = await target.prepare({ thread: source, workspaceCwd: '/fixture/workspace', binding });
    assert.ok(created, 'agents.createFromData receives writable SessionData');
    assert.equal(created.options.agentOptions.provider, 'relay-codex');
    assert.equal(created.options.agentOptions.model, requestConfig.model);
    assert.equal(created.data.header.id, 'relay-import-prepare');
    assert.equal(created.data.header.cwd, '/fixture/workspace');
    assert.equal(created.data.header.agentPreset, CODEX_PRESET);
    assert.equal(created.data.header.isSeeded, false);
    assert.equal(created.data.header.createdAt, 1_000_000, 'createdAt (Codex seconds normalized to ms) survives the create/import metadata migration');
    const seed = buildCodexHistorySeed(turns, 1000, { terminalOnly: true, requestConfig });
    assert.deepEqual(created.data.snapshotEvents().slice(0, seed.length).map(event => event.type),
      seed.map(event => event.type));
    assert.equal(result.agent.session.id, 'relay-import-prepare');
    assert.equal(result.source, source);
  } finally { await root.fiber.dispose(); }
});

test('offline real-host sync projects and persists new history without publishing a live session', async () => {
  const { DshCodexImportTarget, buildCodexHistorySeed } = await import('../dsh-import-target.js');
  const id = SessionId('relay-offline-sync');
  const events = buildCodexHistorySeed(turns, 1000, { requestConfig });
  const header = headerOf(id, { isSeeded: true });
  const fake = fakePersistence({
    list: () => [{ header }],
    openEvents: () => ({ header, inheritedEventCount: events.length, events }),
  });
  const root = await hostContext(fake.persistence);
  try {
    let cached;
    const ctx = { sessions: root.sessions, sessionData: root.sessionData, agents: { get: () => undefined },
      sessionPersistence: fake.persistence,
      get: name => name === 'sessionProjectionCache' ? { write: async session => { cached = session; } } : undefined };
    const source = [...turns, { id: 'turn-b', status: 'completed', items: [{ type: 'agentMessage', id: 'b', text: 'next' }] }];
    const target = new DshCodexImportTarget({ ctx, runtime: { readThread: async () => ({ turns: source }) } });
    const result = await target.sync({ sessionId: id, threadId: 'offline-fixture', config: { model: 'test-model' } });
    assert.equal(result.projectedTurns, 1);
    assert.equal(fake.appended[0].seq, events.length);
    assert.equal(cached.header.isSeeded, true);
    assert.equal(cached.deriveMessages().at(-1).content[0].text, 'next');
    assert.equal(root.sessions.get(id), undefined);
  } finally { await root.fiber.dispose(); }
});

test('offline rebuild uses a detached title event because sessionTitle.rename requires a live Session', async () => {
  const { DshCodexImportTarget, rebuiltSessionId, buildCodexHistorySeed } = await import('../dsh-import-target.js');
  const oldId = SessionId('relay-title-old');
  const rebuiltId = SessionId(rebuiltSessionId('thread-title', String(oldId)));
  const rawName = 'Renamed thread ' + 'é'.repeat(50);
  const source = { id: 'thread-title', turns, cwd: '/fixture/source', createdAt: 1000, updatedAt: 2000, name: rawName };
  const requestConfig = { provider: 'relay-codex', model: 'test-model' };
  const seed = buildCodexHistorySeed(turns, 2000, { terminalOnly: true, requestConfig });
  const rebuiltHeader = headerOf(rebuiltId);
  const fake = fakePersistence({
    list: () => [{ header: rebuiltHeader }],
    openEvents: () => ({ header: rebuiltHeader, inheritedEventCount: 0, events: seed }),
  });
  const root = await hostContext(fake.persistence);
  try {
    const titles = [];
    let replacement;
    const adapter = {
      assertBindingStateDomain() {}, currentStateDomain() { return null },
      replaceImportedSession(from, to) { replacement = [from, to]; },
    };
    const ctx = {
      sessions: root.sessions, sessionData: root.sessionData,
      agents: { get: () => undefined, createFromData: () => { throw new Error('offline rebuild must not create a live Agent'); } },
      sessionPersistence: fake.persistence,
      get: name => name === 'sessionProjectionCache' ? { write: async () => {} }
        : name === 'sessionTitle' ? { config: { maxTitleBytes: 80 }, get: () => undefined,
          rename: (session, title) => { titles.push([session, title]); throw new Error('detached rename must not be called'); } }
          : undefined,
    };
    const runtime = { readThread: async () => source, isNativeRuntime: () => true, status: () => ({ runtime: {} }) };
    const target = new DshCodexImportTarget({ ctx, runtime, adapter, media: {}, logger: {} });
    const report = await target.rebuildFromCodex(
      { threadId: 'thread-title', sessionId: String(oldId), config: { model: 'test-model' } }, source, 'test');
    assert.equal(report.rebuiltSessionId, String(rebuiltId));
    assert.deepEqual(replacement, [String(oldId), String(rebuiltId)]);
    assert.equal(titles.length, 0, 'rename is never called on a detached replay');
    const written = fake.appended.filter(event => event.type === 'session/title');
    assert.equal(written.length, 1);
    let expectedTitle = '', used = 0;
    for (const character of rawName) {
      const bytes = Buffer.byteLength(character, 'utf8');
      if (used + bytes > 80) break;
      expectedTitle += character; used += bytes;
    }
    assert.ok(Buffer.byteLength(written[0].data.title, 'utf8') <= 80, 'detached title honors the title service byte budget');
    assert.notEqual(written[0].data.title, rawName);
    assert.deepEqual(written[0].data, { title: expectedTitle.trimEnd(), messageSeqs: [], source: { kind: 'user' } });
  } finally { await root.fiber.dispose(); }
});

test('real Cordis service lifecycle accepts Relay adapter and removes registered routes', async () => {
  const { CodexDshAdapter, CODEX_PROVIDER } = await import('../codex-adapter.js');
  const root = new Context();
  try {
    await root.plugin(LlmRuntime).await();
    const adapter = new CodexDshAdapter({ runtime: {}, ready: Promise.resolve() });
    assert.ok(adapter instanceof LlmAdapter, 'Relay must extend the host-owned base class');
    const unregister = root.llm.registerAdapter([CODEX_PROVIDER], adapter);
    assert.equal(root.llm.adapters.get(CODEX_PROVIDER).adapter, adapter);
    assert.throws(() => root.llm.registerAdapter([CODEX_PROVIDER], adapter), { code: 'DUPLICATE_ADAPTER' });
    unregister();
    assert.equal(root.llm.adapters.has(CODEX_PROVIDER), false);
  } finally { await root.fiber.dispose(); }
});

test('DSH 0.4 per-login owner Peers are admitted without browserPeer identity', async () => {
  const { authenticatedCodexHandler } = await import('../codex-request-authority.mjs');
  const { Readable } = await import('node:stream');
  const loginPeer = { principal: { kind: 'owner' }, interactions: 'answer', signal: new AbortController().signal };
  const browserPeer = { principal: { kind: 'owner' }, interactions: 'answer', signal: new AbortController().signal };
  let handlerPeer;
  const handler = authenticatedCodexHandler({ connection: { browserPeer, admit: () => ({ peer: loginPeer }) } },
    async (_request, response, peer) => {
      handlerPeer = peer;
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end('{"ok":true}');
    });
  const request = Readable.from([]);
  request.method = 'GET'; request.url = '/';
  request.socket = { remoteAddress: '127.0.0.1' };
  request.headers = { host: 'localhost:1234', origin: 'http://localhost:1234' };
  let status;
  await handler(request, { writeHead(code) { status = code; }, end() {} });
  assert.equal(status, 200);
  assert.equal(handlerPeer, loginPeer, 'the WebServer/connection-admitted login Peer is the authority');
  assert.notEqual(handlerPeer, browserPeer, '0.4 does not return browserPeer for a cookie-authenticated login');

  let denied = null;
  const apiHandler = authenticatedCodexHandler(
    { connection: { admit: () => ({ peer: { ...loginPeer, interactions: 'none' } }) } },
    async () => { throw new Error('an API-only owner Peer must not reach an interactive Relay route'); });
  const apiRequest = Readable.from([]);
  apiRequest.method = 'GET'; apiRequest.url = '/';
  apiRequest.socket = { remoteAddress: '127.0.0.1' };
  apiRequest.headers = { host: 'localhost:1234' };
  await apiHandler(apiRequest, { writeHead(code) { denied = code; }, end() {} });
  assert.equal(denied, 403);
});

test('compiled host loads with real host peers, not mock DSH classes', async () => {
  const host = await import('../lib/host-plugin.js');
  assert.equal(host.name, pkg.name);
  assert.equal(typeof host.apply, 'function');
  assert.equal(host.Config({}).codexCommand.get(), 'wsl');
  assert.ok(host.inject.includes('sessionData'), 'host injects the 0.4 sessionData provider');
});
