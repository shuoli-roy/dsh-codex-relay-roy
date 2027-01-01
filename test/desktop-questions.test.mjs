// Offline: installed Desktop Host and composer submission logic, no browser,
// profile, network, or Codex process. Run with its Electron in Node mode.
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import * as Module from 'node:module';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { handleCodexServerRequest } from '../codex-tools.js';
import { CodexSessionRuntime } from '../session-runtime.mjs';

const installed = process.env.DSH_INSTALL_DIR;
const manifest = installed && resolve(installed, 'package.json');
const desktop = process.versions.electron && manifest && /[\\/]app\.asar[\\/]/i.test(manifest) && existsSync(manifest);

// These are private TSX helpers, not a Client API. Extract only their top-level
// declarations from this specific release, never the UI or its dependencies.
async function loadSubmission(requireDsh) {
  const pkg = requireDsh.resolve('@deepseek-ai/dsh-client-ui-user-questions/package.json');
  const source = readFileSync(resolve(dirname(pkg), 'src/client/QuestionComposer.tsx'), 'utf8');
  const declarations = ['parseRecommendedLabel', 'submittedLabel', 'submittedAnswer'].map(name => {
    const match = source.match(new RegExp(`^(?:export )?(function ${name}\\([\\s\\S]*?^})`, 'm'));
    assert.ok(match, `Expected Desktop QuestionComposer.tsx to define ${name}`);
    return match[1];
  });
  const js = Module.stripTypeScriptTypes(declarations.join('\n') + '\nexport { submittedAnswer }');
  return (await import(`data:text/javascript,${encodeURIComponent(js)}`)).submittedAnswer;
}

function question(id, ...labels) {
  return { id, header: id, question: `Choose ${id}`, options: labels.map(label => ({ label, description: '' })) };
}

test('Desktop 0.4.0-rc.2: native Codex questions via scoped UserQuestionService', {
  skip: desktop ? false : 'Requires DSH_INSTALL_DIR and Desktop ASAR-aware Electron in Node mode',
  timeout: 10_000,
}, async t => {
  const { name, version } = JSON.parse(readFileSync(manifest, 'utf8'));
  if (name !== '@deepseek-ai/dsh' || version !== '0.4.0-rc.2') {
    return t.skip(`QuestionComposer source fixture targets @deepseek-ai/dsh 0.4.0-rc.2, found ${name} ${version}`);
  }
  const requireDsh = Module.createRequire(manifest);
  const { Context } = requireDsh('@deepseek-ai/cordis');
  const { UserQuestionService, UserQuestionError } = requireDsh('@deepseek-ai/dsh-user-questions');
  const submittedAnswer = await loadSubmission(requireDsh);
  const root = new Context();
  t.after(() => root.fiber.dispose());
  const agent = { id: 'test', ctx: root, session: { id: 'test', header: {} } };
  root.provide('agents', { get: id => id === agent.id ? agent : undefined });
  await root.plugin(UserQuestionService).await();
  let ctx;
  await root.plugin({ inject: ['agents', 'userQuestions'], apply(scoped) { ctx = scoped; } }).await();

  function dispatch(t, questions, answer) {
    const calls = [], replies = [], errors = [];
    const client = new EventEmitter();
    client.respond = (id, result) => replies.push({ id, result });
    client.respondError = (id, code, message) => errors.push({ id, code, message });
    const runtime = new CodexSessionRuntime({ client });
    const turn = new AbortController();
    const adapter = {
      dshSessionForInteractionThread: id => id === 'thread' ? agent.id : undefined,
      signalForInteractionThread: () => turn.signal,
      captureRequestOwnership: () => ({}), assertRequestOwnership() {},
    };
    const paused = [], resumed = [];
    const offPause = root.on('agent/paused', event => { paused.push(event.id); }, { global: true });
    const offResume = root.on('agent/resumed', event => { resumed.push(event); }, { global: true });
    const off = root.on('user-questions/request', async request => {
      calls.push(request);
      return answer(request.questions);
    }, { global: true });
    t.after(() => { off(); offPause(); offResume(); });
    const request = { id: 7, method: 'item/tool/requestUserInput', params: {
      threadId: 'thread', turnId: 'turn', itemId: 'item', questions,
    } };
    runtime.handleServerRequest(request);
    const done = handleCodexServerRequest(ctx, { runtime, adapter, request }).then(() => {
      assert.equal(runtime.pendingRequests.size, 0);
      assert.ok(calls.length > 0, 'must reach the installed Host answerer waterfall');
      assert.equal(paused.length, calls.length);
      assert.deepEqual(resumed.map(event => event.id), paused, 'each Host pause must end');
      for (const call of calls) {
        assert.equal(call.agent, agent);
        assert.equal(call.wait, undefined, 'native server RPC must remain blocking');
      }
    });
    return { done, calls, replies, errors, runtime, turn, resumed };
  }

  await t.test('restore recommended labels while preserving plain, custom and skipped answers across batches', async t => {
    const questions = [
      question('plain', 'One', 'Two'), question('custom', 'Another (Recommended)'), question('skip', 'Default (Recommended)'),
      question('english', 'Fast (Recommended)', 'Slow'), question('chinese', '本地（推荐）', '远程'),
      question('collision', 'Same (Recommended)', 'Same')];
    const drafts = { plain: { selected: ['Two'] }, custom: { custom: '  Another  ' }, skip: { skipped: true } };
    const submissions = [];
    const rpc = dispatch(t, questions, batch => {
      const answers = batch.map(q => submittedAnswer(q, {
        selected: [q.options[0].label], custom: '', skipped: false, ...drafts[q.id],
      }));
      submissions.push(...answers);
      return { answers };
    });
    await rpc.done;
    assert.deepEqual(rpc.calls.map(c => c.questions.length), [3, 3]);
    assert.deepEqual(submissions.map(a => a.selected), [['Two'], [], [], ['Fast'], ['本地'], ['Same (Recommended)']]);
    assert.deepEqual(rpc.errors, []);
    assert.deepEqual(rpc.replies, [{ id: 7, result: { answers: {
      plain: { answers: ['Two'] }, custom: { answers: ['Another'] }, skip: { answers: [] },
      english: { answers: ['Fast (Recommended)'] }, chinese: { answers: ['本地（推荐）'] },
      collision: { answers: ['Same (Recommended)'] },
    } } }]);
  });

  await t.test('closing a blocking Desktop question rejects the RPC, not a skip', async t => {
    const rpc = dispatch(t, [question('choice', 'Default')], () => {
      throw new UserQuestionError('Dismissed', 'ASK_CANCELLED');
    });
    await rpc.done;
    assert.deepEqual(rpc.replies, []);
    assert.equal(rpc.errors.length, 1);
    assert.equal(rpc.errors[0].id, 7);
    assert.match(rpc.errors[0].message, /cancelled by user/i);
  });

  await t.test('server withdrawal aborts only the pending question and ignores a late submission', async t => {
    const opened = Promise.withResolvers();
    const late = Promise.withResolvers();
    const rpc = dispatch(t, [question('choice', 'Default')], () => {
      opened.resolve();
      return late.promise;
    });
    await Promise.race([opened.promise, rpc.done]);
    rpc.runtime.handleNotification({ method: 'serverRequest/resolved', params: { requestId: 7, threadId: 'thread' } });
    const aborted = rpc.calls[0].signal?.aborted;
    late.resolve({ answers: [{ id: 'choice', selected: ['Default'] }] });
    await rpc.done;
    assert.equal(aborted, true);
    assert.equal(rpc.resumed[0].cancelled, true);
    assert.equal(rpc.turn.signal.aborted, false);
    assert.deepEqual(rpc.replies, []);
    assert.deepEqual(rpc.errors, []);
  });
});
