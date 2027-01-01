// Shared browser/Host recognizer for fallback blocks from releases before 0.4.0. Text alone is
// NOT a capability: the Host additionally verifies native thread and item IDs.
export function legacyGroup(event) {
  if (event?.type!=='assistant/message' || event.surfaceOp!=='append' || !Number.isSafeInteger(event.seq) || event.seq<0) return null;
  const message=event.data?.message, source=message?.source;
  const replay=source?.replayState?.response??source?.replayState;
  if (source?.kind!=='model' || source.provider!=='relay-codex' || typeof replay?.threadId!=='string' || !replay.threadId || typeof replay.turnId!=='string' || !replay.turnId || !Array.isArray(message.content))return null;
  const entries=[];
  for (const [i,block] of message.content.entries()) {
    if (block?.type!=='text' || typeof block.text!=='string' || block.text.length>300)continue;
    const name=/^Image preview unavailable: ([^\x00-\x1f\x7f\\/]{1,255})\.$/.exec(block.text)?.[1];
    if(name)entries.push({kind:'image',reason:'UNAVAILABLE',name,retry:`legacy:${event.seq}:${i}`});
  }
  return entries.length?{v:1,threadId:replay.threadId,turnId:replay.turnId,entries}:null;
}
