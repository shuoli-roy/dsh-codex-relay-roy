import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { JSDOM } from 'jsdom'
import { pkg, root, startClient } from './helpers/relay-client-fixture.mjs'

// The shared hub owns the actual footer. Checking only Roy's registered slots
// would miss a patch that continued to activate that separate client module.
test('active bundle neither mounts nor requires the shared sidebar import hub', () => {
  const patch = fs.readFileSync(new URL(pkg.dsh.bundle.patch, root), 'utf8').replace(/^\s*#.*$/gm, '')
  assert.match(patch, /\bid:\s*relay-codex-host\b/)
  assert.doesNotMatch(patch, /relay-session-import-for-codex|relay-dsh-plugin-session-import|vendor[\\/]session-import/)
  assert.ok(!pkg.dsh.client.inject.includes('relay-dsh-plugin-session-import'))
})

test('complete browser artifact loads and applies official slot/config contracts without extra requests', () => {
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: 'http://localhost' })
  const calls = []
  const deny = (...args) => { calls.push(args); throw Error('unexpected activation IO') }
  const f = startClient(dom, { fetch: deny, rpc: deny })
  try {
    assert.deepEqual(calls, [])
    assert.deepEqual(f.forms, ['relay-codex-host']); assert.ok(f.dictionaries['relay.codex'])
    const opts = f.entries.map(e => e.options)
    const dock = opts.find(o => o.name === 'conversation.composer.dock'); assert.ok(dock)
    assert.equal(dock.order, 10); assert.equal(dock.id, 'roy-codex-context')
    assert.deepEqual(opts.filter(o => o.name === 'settings.section').map(o => o.id).sort(),
      ['relay-codex-advanced-debug', 'relay-codex-host'])
    for (const slot of ['sidebar.footer.action', 'relay.session-import.provider']) {
      assert.equal(f.injectedSlots.includes(slot), false, `Roy must not inject the old global ${slot}`)
      assert.equal(opts.some(o => o.name === slot), false, `Roy must not register or shadow ${slot}`)
    }
    assert.equal(opts.some(o => o.id === 'relay-session-import-hub'), false)
    assert.equal(f.events.includes('relay-codex-process'), false, 'private process ownership must not be registered')
    assert.ok(f.events.includes('relay-codex-activity'))
    assert.ok(f.events.includes('relay-codex-media'))
    const definition=f.definitions.get('relay-codex-media')
    const event=(seq,callId)=>({type:'tool/result',seq,surfaceOp:'append',data:{turn:4,step:1,message:{source:{callId},content:[{type:'image',attachment:{attachmentId:'mock-'+seq}}]},meta:{relayMedia:{v:1,threadId:'codex-thread',turnId:'codex-turn',entries:[{kind:'image',name:'figure',index:0}]}}}})
    const a=event(1,'relay-media:one'),b=event(2,'relay-media:two')
    assert.equal(definition.match(event(0,'other')),null)
    const id=definition.match(a).id;assert.equal(definition.match(b).id,id)
    const start={event:a,location:{kind:'step'}}
    const state=definition.update({state:definition.start({},start)},{event:b})
    const node=definition.buildViewNode({key:'media',id,start,state});assert.equal(node.groupTree,'turn');assert.equal(node.visibility,'visible');assert.equal(node.data.blocks.length,2)
    assert.ok(definition.match(event(0,'codex:example:media:call')));assert.ok(definition.match(event(0,'codex-media:example:call')))
    const legacy={type:'assistant/message',seq:55,surfaceOp:'append',data:{turn:1,message:{role:'assistant',source:{kind:'model',provider:'relay-codex',replayState:{response:{threadId:'t',turnId:'u'}}},content:[{type:'text',text:'Image preview unavailable: reg0.png.'}]}}}
    assert.ok(definition.match(legacy));assert.equal(definition.start({},{event:legacy}).blocks[0].meta.relayMedia.entries[0].retry,'legacy:55:0')
    assert.equal(opts.filter(o=>o.name==='conversation.chat.node' && o.key==='relay-codex-media').length,1)
    assert.equal(opts.filter(o=>o.name==='tool.call.toolview' && o.key==='relay_codex_media').length,1)
    assert.equal(opts.some(o=>o.name==='tool.call.images'||o.name==='tool.call.toolview'&&['read_image','present'].includes(o.key)),false)
    assert.equal(opts.some(o => o.name === 'conversation.chat.node' && ['assistant-step','context','relay-codex-process'].includes(o.key)), false, 'official message/context renderers must not be shadowed')
    assert.equal(opts.some(o => o.name === 'conversation.composer.bar'), false, 'must not replace official composer')
    assert.equal(opts.some(o => o.id === 'stats'), false, 'must not shadow official stats')
  } finally { f.dispose(); dom.window.close() }
})
