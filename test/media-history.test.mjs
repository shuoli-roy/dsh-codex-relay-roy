import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { join, resolve, dirname, basename } from 'node:path';
import { mkdtemp, realpath, writeFile, rm } from 'node:fs/promises';
import { CodexHistorySynchronizer } from '../codex-history-sync.mjs';
import { Session } from '@deepseek-ai/dsh-session-store';
import { detachedSession, fakeSessionData } from './helpers/session-data-fixture.mjs';

let sdk;
try { sdk = await import('@deepseek-ai/dsh-session'); }
catch (error) { if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error; }
const host = { skip: sdk ? false : 'requires DSH host peers' };
// An installed pnpm package can be hardlinked. Treat the package itself as
// read-only and exercise the real single-link rule in a disposable workspace.
const parent = await realpath(process.env.ROY_MEDIA_TEST_ROOT ?? resolve(fileURLToPath(new URL('.', import.meta.url))));
const cwd = await mkdtemp(join(parent, 'media-replay-'));
test.after(async()=>{
  assert.equal(dirname(cwd), parent);
  assert.match(basename(cwd), /^media-replay-[a-zA-Z0-9]{6}$/);
  assert.equal(await realpath(cwd), cwd);
  await rm(cwd, {recursive:true});
});
await writeFile(join(cwd,'README.md'), 'Local delivery example', {flag:'wx'});
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
const requestConfig = { provider: 'relay-codex', model: 'test-model' };
const turn = (id, ...items) => ({ id, items, status: 'completed' });
const view = path => ({ type: 'imageView', id: path, path });
const generated = { type: 'imageGeneration', id: 'gen', result: png };
const answer = text => ({ type: 'agentMessage', id: 'ans', text });
const user = (...content) => ({ type: 'userMessage', id: 'u', content });
const mcp = { type: 'mcpToolCall', id: 'mcp', server: 'fixture', tool: 'images', arguments: { n: 1 },
  result: { content: [{ type: 'text', text: 'caption' }, { type: 'image', data: png, mimeType: 'image/png' }] } };
const text = { type: 'text', text: 'question' };
const images = msg => msg.content.filter(b => b.type === 'image').map(b => b.attachment);
const cards = events => events.filter(e => e.type === 'tool/result' && e.data.meta?.relayMedia).map(e => e.data);
const json = value => JSON.parse(JSON.stringify(value));

// Real Session.fromData / deriveMessages and RelayMedia. Session data round-trips
// through JSON; all attachments and sessions stay in memory.
async function fixture(turns) {
  const { DshCodexImportTarget, buildCodexHistorySeed, codexHistoryRebuildReason, projectCodexHistory } = await import('../dsh-import-target.js');
  const { sessionEvents } = await import('../dsh-compat.mjs');
  const { RelayMedia } = await import('../relay-media.mjs');
  const id = sdk.SessionId('relay-media-history');
  const binding = { threadId: 'thread', sessionId: id, bindingMode: 'imported', importState: 'committed', config: { model: requestConfig.model, cwd } };
  const source = { id: 'thread', turns, cwd: '/untrusted/source', name: 'fixture', createdAt: 1000, updatedAt: 2000 };
  const contexts = [], writes = [], caches = [], saved = [], replacements = [];
  const runtime = { readThread: async () => source, isNativeRuntime: () => true,
    status: () => ({ runtime: { distribution: 'Mock', codexHome: join(cwd, 'fake-home') } }) };
  const media = new RelayMedia({ runtime, attachments: { async saveImage(input) {
    saved.push(input);
    return { attachmentId: `img-${saved.length}`, width: 1, height: 1, bytes: input.data.length, mediaType: input.mediaType, name: input.name };
  } } });
  const capture = media.capture.bind(media);
  media.capture = (item, ctx) => {
    contexts.push(ctx);
    // Simulate local images using the same in-memory PNG; keep actual admission
    // for missing files, malformed data, and native document deliveries.
    if (item.type === 'imageView' && ['a.png', 'b.png', 'input.png'].includes(item.path)) {
      return capture({ type: 'imageGeneration', id: item.id, result: png }, ctx);
    }
    return capture(item, ctx);
  };
  let log = [], header = { id, version: sdk.SESSION_FORMAT_VERSION, createdAt: 0, isSeeded: true }, inherited = 0;
  const open = () => detachedSession({ header, events: json(log), inheritedEventCount: inherited });
  const sessionData = fakeSessionData({
    headerOf: () => header, eventsOf: () => log, inheritedOf: () => inherited,
    createHeader: (sessionId, meta) => ({
      id: sessionId, version: sdk.SESSION_FORMAT_VERSION, createdAt: meta.createdAt ?? 0, isSeeded: false,
      ...(meta.cwd === undefined ? {} : { cwd: meta.cwd }),
      ...(meta.agentPreset === undefined ? {} : { agentPreset: meta.agentPreset }),
    }),
    onFlush: suffix => {
      assert.equal(suffix[0].seq, log.length);
      writes.push(json(suffix));
      log.push(...json(suffix));
    },
  });
  const ctx = {
    agents: { get() {}, async createFromData(data) {
      header = { ...data.header };
      log = json(data.snapshotEvents()); inherited = Number(data.inheritedEventCount);
      // Construction appends the resume/inherited marker through `data`, as the
      // real Agent factory does before entering the Session.
      return { agent: { session: Session.fromData(data, { mode: 'create' }) }, dispose: async () => {} };
    }, async resume() { return { agent: { session: open() }, dispose: async () => {} }; } },
    sessionData,
    sessions: { get() {}, messageProjections: [], async flush(session) { log = json(sessionEvents(session)); } },
    sessionPersistence: { list: async () => log.length ? [{ header }] : [] },
    get: key => ({ sessionProjectionCache: { write: async s => caches.push(json(s.deriveMessages())) }, sessionTitle: { get: () => ({ title: 'fixture' }) } })[key],
  };
  const owned = new Set();
  const adapter = { bindingForSession: () => binding, ownedTurnIdsForSession: () => owned,
    replaceImportedSession: (...args) => replacements.push(args) };
  const target = new DshCodexImportTarget({ ctx, adapter, runtime, media, logger: {} });
  const synchronizer = new CodexHistorySynchronizer({ adapter, target });
  return { binding, contexts, caches, writes, owned, media, saved, replacements, target, ctx, open, source,
    log: () => json(log), seed: events => { log = json(events); inherited = log.length; },
    legacy: () => buildCodexHistorySeed(turns, source.updatedAt, { requestConfig, terminalOnly: true }),
    reason: (session = open()) => codexHistoryRebuildReason(session, turns, { requestConfig }),
    project: session => projectCodexHistory(session, turns, { terminalOnly: true }),
    sync: () => synchronizer.syncSession(id),
    async init() {
      const tx = await target.prepare({ thread: source, workspaceCwd: cwd, binding });
      const result = await target.hydrate(tx);
      await target.finalize(tx);
      await target.release(tx);
      return result;
    },
  };
}

test('native import: user images, grouped views, generation, MCP, retries and file delivery survive reopening', host, async () => {
  const f = await fixture([turn('t', user(text, { type: 'localImage', path: 'input.png' },
    { type: 'image', url: 'https://invalid.example/never-fetch.png' }, { type: 'image', url: `data:image/png;base64,${png}` }),
    view('a.png'), view('b.png'), generated, mcp, view('missing-image.png'),
    { type: 'dynamicToolCall', id: 'file', tool: 'present', success: true, arguments: { files: [{ path: 'README.md', description: 'Guide' }] } },
    answer('Done ![image](a.png) [Guide](README.md)'))]);
  assert.equal((await f.init()).projectedTurns, 0, 'hydrate does not append the seed twice');
  const original = f.log();
  assert.ok(!JSON.stringify(original).includes(png));
  assert.ok(!JSON.stringify(original).includes('invalid.example'));
  assert.equal(f.saved.length, 6);
  assert.ok(f.contexts.every(c => c.cwd === cwd && c.historical === true && c.distribution === 'Mock'
    && c.sessionId === f.binding.sessionId && c.threadId === 'thread' && c.turnId === 't'));
  const messages = f.open().deriveMessages();
  assert.deepEqual(messages.map(m => m.role), ['user', 'assistant', 'tool', 'assistant', 'tool', 'assistant']);
  assert.equal(images(messages[0]).length, 2);
  assert.match(messages[2].content[0].text, /caption/);
  assert.equal(messages[3].content[0].name, 'relay_codex_media');
  assert.equal(images(messages[4]).length, 4);
  const [card] = cards(original);
  const meta = card.meta.relayMedia;
  assert.equal(meta.v, 1); assert.equal(meta.turnId, 't'); assert.equal(meta.threadId, 'thread');
  assert.deepEqual(meta.entries.filter(e => e.index !== undefined).map(e => e.index), [0, 1, 2, 3]);
  const failure = meta.entries.find(e => e.reason);
  assert.ok(failure.retry && failure.fingerprint);
  const delivered = original.filter(e => e.type === 'deliverables/presented');
  assert.deepEqual(delivered.map(e => e.data), [{ turn: 1, callId: card.message.toolCallId, files: [{ path: join(cwd, 'README.md'), description: 'Guide' }] }]);
  assert.equal(f.reason(), null);
  assert.equal(f.project(f.open()).projectedTurns, 0);
  f.media.collect = () => assert.fail('must not re-read deleted sources on reopen');
  await f.init();
  assert.equal((await f.sync()).projectedTurns, 0);
  assert.deepEqual(f.log(), original);
  assert.deepEqual(f.caches.at(-1), messages);
});

test('offline catch-up persists media-only turns once, respects terminal, owned and replay exclusions', host, async () => {
  const turns = [turn('base', user(text), answer('first'))];
  const f = await fixture(turns);
  const prefix = f.legacy();
  const replay = prefix.find(e => e.type === 'assistant/message');
  replay.data.message = { ...replay.data.message, source: { ...replay.data.message.source, replayState: { response: { turnId: 'replayed' } } } };
  f.seed(prefix);
  f.owned.add('live');
  turns.push(turn('live', generated), turn('replayed', generated), { ...turn('pending', generated), status: 'inProgress' }, turn('external', generated));
  const [a, b] = await Promise.all([f.sync(), f.sync()]);
  assert.deepEqual(a, b); assert.equal(a.projectedTurns, 1); assert.ok(a.projectedMessages > 0);
  assert.equal(f.writes.length, 1); assert.equal(f.caches.length, 1);
  assert.deepEqual(f.log().slice(0, prefix.length), prefix);
  assert.deepEqual(f.contexts.map(c => c.turnId), ['external']);
  assert.equal(f.reason(), null);
  assert.equal(images(f.open().deriveMessages().at(-1)).length, 1);
  assert.equal((await f.sync()).projectedTurns, 0);
  turns.push(turn('input', user({ type: 'localImage', path: 'input.png' })), turn('more', answer('continued')));
  assert.equal((await f.sync()).projectedTurns, 2);
  const messages = f.open().deriveMessages();
  assert.equal(messages.at(-2).role, 'user'); assert.equal(images(messages.at(-2)).length, 1);
  assert.equal(messages.at(-1).content[0].text, 'continued');
  assert.equal((await f.sync()).projectedTurns, 0);
  assert.equal(f.writes.length, 2); assert.deepEqual(f.replacements, []);
});

test('old projection: supplement an immutable prefix once, keep strict text, activity and partial-turn checks', host, async () => {
  const turns = [turn('old', user(text, { type: 'localImage', path: 'input.png' }), mcp, answer('old answer')),
    turn('gap', generated), turn('later', answer('later answer'))];
  const f = await fixture(turns);
  const prefix = json(f.legacy());
  const mcpResult = prefix.find(e => e.type === 'tool/result');
  mcpResult.data.message.content[0].text = JSON.stringify(mcp.result, null, 2); // pre-media run_code
  f.seed(prefix);
  assert.equal(f.reason(), null);
  assert.equal((await f.sync()).projectedTurns, 2);
  assert.deepEqual(f.log().slice(0, prefix.length), prefix);
  assert.equal(cards(f.log()).length, 2);
  assert.equal(f.reason(), null);
  assert.equal((await f.sync()).projectedTurns, 0);
  assert.equal(f.writes.length, 1);
  assert.equal(f.open().deriveMessages().filter(m => m.role === 'user').length, 1);
  turns.push(turn('next', user(text), answer('continue')));
  assert.equal((await f.sync()).projectedTurns, 1);
  assert.equal(f.reason(), null); assert.deepEqual(f.replacements, []);
  turns[0].items.at(-1).text = 'edited';
  assert.equal(f.reason(), 'codex-message-content-drift');
  turns[0].items.at(-1).text = 'old answer';
  turns[0].items[1] = { ...mcp, result: { content: [] } };
  assert.equal(f.reason(), 'codex-activity-result-drift');
  turns[0].items[1] = mcp;
  f.seed(prefix.slice(0, 3));
  assert.equal(f.reason(), 'codex-turn-partially-projected');
  assert.throws(() => f.project(f.open()), /partial Codex Turn/);
});

test('standalone Markdown is demoted only with a new gallery; legacy source and commentary stay exact', host, async () => {
  const link = '![diagram](a.png)';
  const turns = [turn('links', { ...answer(link), id: 'aside', phase: 'commentary' }, answer(link))];
  const f = await fixture(turns);
  await f.init();
  assert.equal(f.open().deriveMessages()[0].content[0].text, link);
  assert.equal(f.open().deriveMessages().at(-1).content[0].text, '[diagram](a.png)');
  assert.equal(f.reason(), null);
  const legacy = await fixture(turns);
  const prefix = legacy.legacy();
  legacy.seed(prefix);
  assert.equal((await legacy.sync()).projectedTurns, 1);
  assert.deepEqual(legacy.log().slice(0, prefix.length), prefix);
  assert.equal(legacy.open().deriveMessages()[1].content[0].text, link);
  assert.equal(legacy.reason(), null);
  turns[0].items.at(-1).text = '![different](a.png)';
  assert.equal(f.reason(), 'codex-message-content-drift');
  assert.equal(legacy.reason(), 'codex-message-content-drift');
});

test('mixed user attachments retain successful order, failure retry and original source index', host, async () => {
  const item = user({ type: 'localImage', path: 'input.png' }, { type: 'image', url: 'https://invalid.example' },
    { type: 'image', url: 'data:image/png;base64,broken' }, { type: 'inputImage', imageUrl: `data:image/png;base64,${png}` });
  const f = await fixture([turn('mixed', item)]);
  const { mediaFingerprint, mediaSources } = await import('../relay-media.mjs');
  await f.init();
  assert.deepEqual(images(f.open().deriveMessages()[0]).map(i => i.attachmentId), ['img-1', 'img-2']);
  const [failure] = cards(f.log())[0].meta.relayMedia.entries;
  assert.ok(failure.reason && failure.retry);
  assert.equal(failure.fingerprint, mediaFingerprint([...mediaSources(item)].find(s => s.contentIndex === 2)));
  assert.equal((await f.sync()).projectedTurns, 0);
  assert.equal(f.reason(), null);
});

test('a late document in an older turn appends a new supplement, not a reordered prefix', host, async () => {
  const f = await fixture([turn('earlier', answer('[guide](README.md)')), turn('later', generated, answer('preview'))]);
  f.seed(f.legacy());
  const capture = f.media.capture;
  f.media.capture = (src, ctx) => src.type === 'file' ? { entry: { kind: 'file', reason: 'MISSING' } } : capture(src, ctx);
  assert.equal((await f.sync()).projectedTurns, 1);
  f.media.capture = capture;
  assert.equal((await f.sync()).projectedTurns, 1);
  assert.deepEqual(cards(f.log()).map(e => e.meta.relayMedia.turnId), ['later', 'earlier']);
  assert.equal(f.reason(), null);
  assert.equal((await f.sync()).projectedTurns, 0);
  assert.deepEqual(f.replacements, []);
});

test('a newly opened writer prevents committing stale media; next sync flushes the live session', host, async () => {
  const turns = [turn('before', answer('first'))];
  const f = await fixture(turns);
  f.seed(f.legacy());
  const live = f.open();
  turns.push(turn('after', generated));
  const capture = f.media.capture;
  f.media.capture = (src, ctx) => { f.ctx.sessions.get = () => live; return capture(src, ctx); };
  await assert.rejects(f.sync(), /session changed/);
  assert.equal(f.writes.length, 0);
  assert.equal((await f.sync()).projectedTurns, 1);
  assert.equal(f.writes.length, 0);
  assert.deepEqual(live.deriveMessages(), f.open().deriveMessages());
  assert.equal(cards(f.log()).length, 1);
  assert.equal(f.reason(), null);
});

test('missing-session rebuild binds media to the replacement ID and writes a valid seed', host, async () => {
  const f = await fixture([turn('t', user(text), generated, answer('restored'))]);
  const result = await f.sync();
  assert.equal(result.rebuildReason, 'dsh-session-not-found');
  assert.notEqual(result.rebuiltSessionId, f.binding.sessionId);
  assert.deepEqual(f.replacements, [[f.binding.sessionId, result.rebuiltSessionId]]);
  assert.deepEqual(f.contexts.map(c => c.sessionId), [result.rebuiltSessionId]);
  assert.equal(f.reason(), null); assert.equal(cards(f.log()).length, 1);
});
