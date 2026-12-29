// No socket, DSH instance, disk history or actual sessions: exercise the real
// request/response contract behind the relocated controls with in-memory IO.
import test from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { createCodexImportHandler, CODEX_IMPORT_PATH } from '../codex-import-route.js'
import { scanCodexWorkspace, importCodexWorkspace } from '../src/client/workspace-import-client.mjs'

test('panel scan is read-only; only selected IDs reach import and its progress stream', async () => {
  // DSH 0.4: a workspace has no path; its default environment names the main directory.
  const workspace = { title: 'Test space', defaultEnvironmentId: 'environment-1' }
  const workspacePath = '/fixture/project'
  const workspaceRegistry = {
    resolveByPath: async p => p === workspacePath ? workspace : null,
    environments: {
      mainDirectory: id => { assert.equal(id, workspace.defaultEnvironmentId); return workspacePath },
    },
  }
  const ops = []
  const result = { found: 1, imported: 1, failed: 0, existing: 0, failures: [] }
  const handler = createCodexImportHandler({
    workspaceRegistry,
    importer: {
      async scanWorkspace(cwd) {
        ops.push(['scan',cwd]); return { summary: { found: 3, ready: 2, existing: 1, recoverable: 0 }, entries: ['a','b','c'].map((id,i) => ({ status: i === 2 ? 'existing' : 'ready', thread: { id, cwd, name: `Thread ${id}` } })) }
      },
      async importWorkspace(cwd, {threadIds,onProgress}) {
        ops.push(['import',cwd,threadIds]); onProgress({...result,completed:1,total:1}); return result
      }
    }
  })
  async function inMemoryFetch(url, options) {
    assert.equal(url,CODEX_IMPORT_PATH)
    const request = Object.assign(Readable.from([Buffer.from(options.body)]), {method:options.method,headers:options.headers,socket:{ remoteAddress:'127.0.0.1' }})
    const lines=[]; let status,headers
    await handler(request,{writeHead(code,value){status=code;headers=value}, write(s){lines.push(s)}, end(s){if(s)lines.push(s)}})
    return new Response(lines.join(''), {status,headers})
  }
  const scan = await scanCodexWorkspace(workspacePath,inMemoryFetch)
  assert.deepEqual(scan.workspace,{title:'Test space',path:workspacePath}); assert.deepEqual(scan.candidates.map(c => c.id),['a','b'])
  assert.deepEqual(ops,[['scan',workspacePath]])
  const frames=[]
  assert.deepEqual(await importCodexWorkspace(workspacePath,{threadIds:['b'],onProgress:f=>frames.push(f)},inMemoryFetch),result)
  assert.deepEqual(ops,[['scan',workspacePath],['import',workspacePath,['b']]])
  assert.equal(frames.length,1); assert.equal(frames[0].completed,1)
  await assert.rejects(importCodexWorkspace('/fixture/missing',{threadIds:['a']},inMemoryFetch), /not registered/)
  assert.equal(ops.length,2)
})
