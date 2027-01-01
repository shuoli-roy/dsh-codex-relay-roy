// Offline Desktop smoke test: real Relay stream + installed Host and Session.
// Only the native transport, live agent registry/inbox and human are doubles.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as Module from 'node:module';
import { resolve } from 'node:path';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const installed = process.env.DSH_INSTALL_DIR;
const manifest = installed && resolve(installed, 'package.json');
const archive = manifest?.match(/^.*[\\/]app\.asar[\\/]/i)?.[0];
const desktop = process.versions.electron && archive && existsSync(manifest);

async function loadRelay(requireDsh) {
  // The working tree may have older peers. Resolve only the exact imports of
  // the adapter and in-memory SessionData helper, in the verified archive.
  const peers = new Map();
  for (const name of ['@deepseek-ai/dsh-llm', '@deepseek-ai/dsh-session', '@deepseek-ai/dsh-session-store', '@deepseek-ai/dsh-util-values']) {
    const path = requireDsh.resolve(name);
    assert.ok(path.startsWith(archive), `Expected Desktop peer: ${name}`);
    peers.set(name, pathToFileURL(path).href);
  }
  const hook = Module.registerHooks({ resolve(spec, ctx, next) {
    return peers.has(spec) ? { url: peers.get(spec), shortCircuit: true } : next(spec, ctx);
  } });
  try {
    const { CodexDshAdapter } = await import('../codex-adapter.js');
    const { detachedSession } = await import('./helpers/session-data-fixture.mjs');
    return { CodexDshAdapter, detachedSession };
  } finally { hook.deregister(); }
}

test('Desktop 0.4.0-rc.2: async agentMessage delivery through CodexDshAdapter', {
  skip: desktop ? false : 'Requires DSH_INSTALL_DIR and Desktop ASAR-aware Electron in Node mode',
  timeout: 10_000,
}, async t => {
  const { name, version } = JSON.parse(readFileSync(manifest, 'utf8'));
  if (name !== '@deepseek-ai/dsh' || version !== '0.4.0-rc.2') return t.skip(`Expected Desktop rc.2, found ${name} ${version}`);
  const requireDsh = Module.createRequire(manifest);
  const { Context } = requireDsh('@deepseek-ai/cordis');
  const { UserQuestionService } = requireDsh('@deepseek-ai/dsh-user-questions');
  const { buildSessionHeader } = requireDsh('@deepseek-ai/dsh-session');
  const { Session } = requireDsh('@deepseek-ai/dsh-session-store');
  const { LlmAdapter, createMessage } = requireDsh('@deepseek-ai/dsh-llm');
  const { CodexDshAdapter, detachedSession } = await loadRelay(requireDsh);

  async function open(t, sample) {
    const root = new Context();
    const route = { provider: 'relay-codex', model: 'fixture' };
    const header = buildSessionHeader('fixture', { cwd: '/fixture', agentPreset: 'relay-codex' });
    const session = detachedSession({ header, mode: 'create' });
    assert.ok(session instanceof Session);
    session.append('turn/start', { turn: 1 });
    session.append('step/start', { turn: 1, step: 1 });
    session.append('user/message', createMessage({ role: 'user', source: { kind: 'user' },
      content: [{ type: 'text', text: 'Begin' }] }), { surfaceOp: 'append' });
    const offset = session.seq;
    const followups = [], asks = [], requests = [];
    const agent = { id: session.id, ctx: root, session, model: { current: () => route },
      followup(message) { followups.push(message); } };
    root.provide('agents', { get: id => id === agent.id ? agent : undefined,
      turnBoundaryOf: s => ({ lastTurn: s.snapshotEvents().findLast(e => e.type === 'turn/start').data.turn }) });
    const answer = Promise.withResolvers(), ack = Promise.withResolvers(), opened = Promise.withResolvers();
    await root.plugin(UserQuestionService).await();
    root.on('user-questions/request', async request => {
      asks.push(request);
      opened.resolve();
      return answer.promise;
    }, { global: true });

    const threadId = 'native-thread', turnId = 'native-turn';
    const item = { type: 'agentMessage', id: 'choice', text: 'Choose an output format.', delivery: 'async',
      questions: [{ title: 'Format?', options: ['Markdown (Recommended)', 'Plain text'] }], ...sample };
    let notify;
    const runtime = {
      isNativeRuntime: () => true, listModels: () => [], status: () => ({ state: 'connected', changedAt: 1 }),
      createSession: async () => ({ id: threadId }), hasSession: id => id === threadId,
      subscribeActivity(fn) { notify = fn; return () => { notify = undefined; }; },
      async sendMessage(id) {
        assert.equal(id, threadId);
        notify({ method: 'item/completed', params: { threadId, turnId, item } });
        return { id: turnId };
      },
      request(method, params) { requests.push({ method, params }); return ack.promise; },
    };
    let adapter;
    await root.plugin({ inject: ['agents', 'userQuestions'], apply(ctx) {
      adapter = new CodexDshAdapter({ runtime, questionContext: ctx });
      return () => adapter.disposeInteractions();
    } }).await();
    const controller = new AbortController();
    t.after(async () => { controller.abort(); await root.fiber.dispose(); });
    assert.ok(adapter instanceof LlmAdapter);
    assert.equal(adapter.attachAgent(agent), true);
    const stream = Array.fromAsync(adapter.stream({ sessionId: session.id, ...route,
      messages: session.deriveMessages(), signal: controller.signal }));
    await Promise.race([opened.promise, stream]);
    assert.equal(asks[0].agent, agent);
    const pages = asks[0].questions;
    assert.deepEqual(pages.map(q=>q.question), item.questions.map(q=>q.title));
    assert.ok(pages.every(q=>!Object.hasOwn(q,'detail')), 'never copy the full fallback onto a page');
    if (!sample) assert.deepEqual(pages[0].options.map(o => o.label), item.questions[0].options);
    async function submit(answers = [{ id: pages[0].id, selected: ['Markdown'] }]) {
      answer.resolve({ answers });
      await setImmediate(); // drain the in-memory Host waterfall and delivery microtasks
    }
    async function finish() {
      notify({ method: 'turn/completed', params: { threadId, turn: { id: turnId, status: 'completed', items: [item] } } });
      const chunks = await stream;
      assert.equal(chunks.at(-1).reason.kind, 'stop');
      session.append('step/end', { turn: 1, step: 1 });
      session.append('turn/end', { turn: 1, reason: { kind: 'completed' } });
      assert.equal(asks.length, 1, 'terminal snapshot must not repeat the question');
      return chunks.filter(c=>c.type==='block-end').map(c=>c.block.text).join('\n');
    }
    const receipts = () => session.snapshotEvents(offset).filter(e => e.type === 'user/message');
    return { session, submit, finish, ack, requests, followups, receipts, threadId, turnId, pages };
  }

  await t.test('Desktop: blog pages contain only their own choices and the final page accepts typed text', async t=>{
    const questions = [
      {title:'问题一：选择前端框架',options:['Next.js (Recommended)','Vue 3','原生 HTML']},
      {title:'问题二：选择视觉风格',options:['极简白色（推荐）','暗黑科技','复古杂志']},
      {title:'问题三：网站名称是什么？（可自由输入）',options:['自行填写']},
    ];
    const text=questions.map(q=>[q.title,...q.options.map(o=>'- '+o)].join('\n')).join('\n\n');
    const f=await open(t,{text,questions});
    assert.deepEqual(f.pages.map(q=>q.options.map(o=>o.label)),[questions[0].options, questions[1].options, []]);
    assert.doesNotMatch(JSON.stringify(f.pages[0]),/视觉风格|网站名称|自行填写/);
    await f.submit([{id:'q1',selected:['Next.js']},{id:'q2',selected:['极简白色']},{id:'q3',selected:[],custom:'我的博客'}]);
    assert.equal(f.requests.length,1);
    assert.equal(f.requests[0].params.input[0].text,'1. Next.js (Recommended)\n2. 极简白色（推荐）\n3. 我的博客');
    f.ack.resolve({turnId:f.turnId});
    assert.doesNotMatch(await f.finish(),/Next\.js|复古杂志|自行填写/);
  });

  await t.test('Desktop: single fruit card has one title, three choices and one late follow-up',async t=>{
    const questions=[{title:'选择水果',options:['苹果（推荐）','香蕉','西瓜']}];
    const f=await open(t,{questions,text:'选择水果\n\n- 苹果（推荐）\n- 香蕉\n- 西瓜'});
    assert.deepEqual(f.pages[0].options.map(o=>o.label),questions[0].options);
    assert.equal(await f.finish(),'选择水果');
    await f.submit([{id:'q1',selected:['香蕉']}]);
    assert.deepEqual(f.followups.map(m=>m.content[0].text),['香蕉']);assert.equal(f.requests.length,0);
  });

  await t.test('steer targets the active turn; only a matching ACK commits one replayable user message', async t => {
    const f = await open(t);
    await f.submit();
    assert.equal(f.requests.length, 1);
    const { method, params } = f.requests[0];
    assert.equal(method, 'turn/steer');
    assert.equal(params.threadId, f.threadId);
    assert.equal(params.expectedTurnId, f.turnId);
    assert.deepEqual(params.input, [{ type: 'text', text: 'Markdown (Recommended)', text_elements: [] }]);
    assert.deepEqual(f.receipts(), []);
    f.ack.resolve({ turnId: f.turnId });
    await setImmediate();
    assert.equal(f.receipts().length, 1, 'the acknowledged answer belongs to the still-active turn');
    await f.finish();
    assert.equal(f.receipts().length, 1);
    assert.equal(f.requests.length, 1);
    const restored = detachedSession({ header: f.session.header, events: JSON.parse(JSON.stringify(f.session.snapshotEvents())) });
    const messages = restored.deriveMessages();
    assert.equal(messages.length, 2);
    assert.equal(messages[1].id, params.clientUserMessageId);
    assert.deepEqual(messages[1].content, [{ type: 'text', text: 'Markdown (Recommended)' }]);
    assert.deepEqual(f.followups, []);
  });

  await t.test('mismatched steer acknowledgement leaves no receipt or fallback followup', async t => {
    const f = await open(t);
    await f.submit();
    assert.equal(f.requests.length, 1);
    f.ack.resolve({ turnId: 'other-turn' });
    await f.finish();
    assert.equal(f.requests.length, 1);
    assert.deepEqual(f.receipts(), []);
    assert.deepEqual(f.followups, []);
  });

  await t.test('turn can finish without an answer; the late reply goes only to agent.followup', async t => {
    const f = await open(t);
    await f.finish();
    assert.deepEqual(f.followups, []);
    await f.submit();
    assert.deepEqual(f.requests, []);
    assert.deepEqual(f.receipts(), []);
    assert.equal(f.followups.length, 1);
    assert.deepEqual(f.followups[0].source, { kind: 'user' });
    assert.deepEqual(f.followups[0].content, [{ type: 'text', text: 'Markdown (Recommended)' }]);
  });
});
