// One media boundary for native streams, tools, replay and imports. The transcript
// owns DSH attachment references, never local URLs, image bytes or HTML.
import { createHash, randomUUID } from 'node:crypto';
import { win32 } from 'node:path';
import { workspaceLinks } from './workspace-links.mjs';
import { createMessage, createToolResultMessage } from '@deepseek-ai/dsh-llm';
import { toolCallId } from './dsh-compat.mjs';
import { resolveMediaFile, saveMediaImage } from './media-path.mjs';

export const MEDIA_TOOL = 'relay_codex_media';
const IMAGE = /\.(?:png|jpe?g|webp|gif)$/i;
const DOCUMENT = /\.(?:pdf|docx?|xlsx?|pptx?|odt|ods|odp|csv|tsv|md|rtf|txt|tex|html?|zip|tgz|tar\.gz|7z|json|svg|mp4|webm|mp3|wav)$/i;
const REASONS = new Set(['MISSING','OUTSIDE','INVALID_PATH','ACCESS','UNSUPPORTED','TOO_LARGE','INVALID_DATA','REJECTED','UNAVAILABLE']);
const mediaType = /^data:(image\/(?:jpeg|png|webp|gif));base64,/i;
const clean = (s,max=180) => typeof s==='string' ? s.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,max) : '';
const filename = p => typeof p==='string' && p.length<=4096 ? clean(win32.basename(p)) : '';
const digest = data => createHash('sha256').update(data).digest('hex');
export const failureReason = error => REASONS.has(error?.code) ? error.code : 'REJECTED';

// Treat existing local Markdown destinations as presentation hints only. Never
// scan code, load URLs, fetch arbitrary pasted text or turn commands into links.
export function localDeliveries(markdown) {
  if (typeof markdown !== 'string' || !markdown.includes('](')) return [];
  const results=[], seen=new Set(); let fence='';
  for (let line of markdown.slice(0,262144).split(/\r?\n/)) {
    const boundary=/^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (boundary) { if (!fence) fence=boundary[1]; else if (boundary[1].startsWith(fence)) fence=''; continue; }
    if (fence || /^(?: {4}|\t)/.test(line)) continue;
    line=line.replace(/`[^`]*`/g,'');
    for (const match of line.matchAll(/(!?)\[([^\]\n]{0,300})\]\(\s*(?:<([^>\n]{1,4096})>|((?:[^()\s]|\([^()\s]{1,256}\)){1,4096}))\s*\)/g)) {
      if (results.length>=32) return results;
      let p=match[3]??match[4];
      try { p=decodeURIComponent(p); } catch { continue; }
      if (/^sandbox:\//i.test(p)) p=p.slice(8);
      if (!p || p.length>4096 || /[\x00-\x1f\x7f?#]/.test(p) || (!/^[a-z]:[\\/]/i.test(p) && /^(?:\/\/|[a-z][a-z0-9+.-]+:)/i.test(p)) || seen.has(p)) continue;
      if (!IMAGE.test(p) && !DOCUMENT.test(p)) continue;
      seen.add(p);
      results.push({type:IMAGE.test(p)?'imageView':'file',path:p,description:clean(match[2]),fromLink:true});
    }
  }
  return results;
}

// Replace only an entire local Markdown image line with its ordinary link.
// The authorized, durable gallery owns the preview instead of /api/file.
export function mediaMarkdown(text,cwd) {
  const mapped=workspaceLinks(text,cwd);
  if(mapped!==text)return mapped;
  if (typeof text!=='string' || !text.includes('![') || text.length>262144) return text;
  const admitted=new Set(localDeliveries(text).filter(s=>s.type==='imageView').map(s=>s.path));
  if (!admitted.size) return text;
  let fence='';
  return text.split('\n').map(line=>{
    const boundary=/^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (boundary) {if(!fence)fence=boundary[1];else if(boundary[1].startsWith(fence))fence='';return line;}
    if (fence || !/^ {0,3}!\[[^\]\r\n]{0,300}\]\((?:<[^>\n]+>|(?:[^()\s]|\([^()\s]+\))+)\)\s*$/.test(line))return line;
    const [item]=localDeliveries(line);
    return item && admitted.has(item.path) ? line.replace('![','[') : line;
  }).join('\n');
}

function inline(value,id,contentIndex) {
  if (typeof value!=='string') return;
  const match=mediaType.exec(value);
  if (match) return {type:'mcpImage',data:value.slice(match[0].length),mimeType:match[1].toLowerCase(),id,contentIndex};
}

// Normalize only known App Server fields. Arbitrary native data must never
// become a durable DSH reference: existing refs are accepted only via capture().
export function* mediaSources(item) {
  if (!item || typeof item!=='object') return;
  const id=typeof item.id==='string'?item.id.slice(0,160):'media';
  switch (item.type) {
    case 'imageView': yield {type:'imageView',path:item.path,id}; break;
    case 'imageGeneration':
      if (!['failed','cancelled','canceled'].includes(item.status) || item.savedPath || item.result)
        yield {type:'imageGeneration',savedPath:item.savedPath,result:item.result,id};
      break;
    case 'agentMessage':
      if (item.phase!=='commentary') yield* localDeliveries(item.text);
      break;
    case 'mcpToolCall': case 'userMessage': case 'dynamicToolCall': {
      const content=item.type==='userMessage'?item.content:item.type==='mcpToolCall'?item.result?.content:item.contentItems;
      if (Array.isArray(content)) for (const [index,c] of content.entries()) {
        if (item.type==='userMessage' && c?.type==='localImage' && typeof c.path==='string') yield {type:'imageView',path:c.path,id};
        else if (c && ['image','inputImage','input_image'].includes(c.type)) {
          const source=(c.mimeType??c.mediaType) && typeof c.data==='string' ? null : inline(c.url??c.imageUrl??c.image_url??c.data,id,index);
          if (source) yield source;
          else if (typeof c.data==='string') yield {type:'mcpImage',id,contentIndex:index,data:c.data,mimeType:c.mimeType??c.mediaType};
          else yield {type:'unavailable'};
        }
      }
      if (item.type==='dynamicToolCall' && item.tool==='present' && item.success===true && Array.isArray(item.arguments?.files)) {
        for (const f of item.arguments.files.slice(0,8)) if (typeof f?.path==='string' && (DOCUMENT.test(f.path)||IMAGE.test(f.path)))
          yield {type:IMAGE.test(f.path)?'imageView':'file',path:f.path,description:clean(f.description)};
      }
      break;
    }
  }
}

export function mediaContext(runtime,context) {
  const info=runtime?.status?.()?.runtime ?? runtime?.client?.runtimeInfo;
  const distribution=info?.distribution ?? context.distribution;
  const codexHome=info?.codexHome ?? runtime?.codexHome?.() ?? context.codexHome;
  if ((context.distribution && distribution!==context.distribution) || (context.codexHome && context.codexHome!==codexHome)) throw {code:'UNAVAILABLE'};
  return {...context,distribution,codexHome};
}

export function mergeMedia(target,batch) {
  const offset=target.images.length;
  for (const entry of batch.entries) target.entries.push(entry.index===undefined?entry:{...entry,index:entry.index+offset});
  target.images.push(...batch.images);
  return target;
}
export function emptyMedia() {return {entries:[],images:[]};}

export function mediaFingerprint(source) {
  const path=source.path??source.savedPath;
  return digest(JSON.stringify([source.type,typeof path==='string'?path:null,source.id,source.contentIndex,
    typeof path==='string'?null:typeof source.data==='string'?digest(source.data):typeof source.result==='string'?digest(source.result):null]));
}

export class RelayMedia {
  constructor({runtime,attachments,logger}) {
    this.runtime=runtime; this.attachments=attachments;this.logger=logger;
    // Short-lived fast path for retry. Never retain base64 or credentials.
    this.pending=new Map();
  }
  async collect(items,context) {
    const batch=emptyMedia();
    for (const item of items) {
      for (const source of mediaSources(item)) {
        if (!context.historical && item.type==='dynamicToolCall' && item.tool==='present' && (source.type==='file'||source.type==='imageView')) continue; // DSH present owns the live declaration and current directory.
        if (batch.entries.length>=64) {batch.entries.push({kind:'image',name:'…',reason:'TOO_LARGE'});return batch;}
        const path=source.path??source.savedPath;
        if (source.fromLink && path && context.seen?.has(path)) continue;
        if (typeof path==='string' && path.length<=4096) context.seen?.add(path);
        const {entry,image}=await this.capture(source,context);
        // Missing example document links are not file deliveries.
        if (source.fromLink && entry.kind==='file' && entry.reason) continue;
        if (image) {entry.index=batch.images.length;batch.images.push(image);}
        batch.entries.push(entry);
      }
    }
    return batch;
  }
  async capture(source,context,{retry=false}={}) {
    const file=source.type==='file';const path=source.path??source.savedPath;
    const kind=file?'file':'image';const name=filename(path) || (file?'File':'Image');
    try {
      const scoped=mediaContext(this.runtime,context);
      if (this.runtime?.isNativeRuntime?.() && !scoped.distribution) throw {code:'UNAVAILABLE'};
      if (file) {
        if (!DOCUMENT.test(path)) throw {code:'UNSUPPORTED'};
        const target=await resolveMediaFile(path,scoped);
        return {entry:{kind,name:target.name,path:target.path,bytes:target.bytes,...(source.description?{description:clean(source.description)}:{})}};
      }
      if (source.type==='unavailable' || !this.attachments?.saveImage) throw {code:'UNAVAILABLE'};
      let resolved;
      const image=await saveMediaImage(source,{...scoped,onResolved:value=>{resolved=value;}},this.attachments);
      if (!image?.attachmentId) throw {code:'REJECTED'};
      return {entry:{kind,name:clean(image.name)||name,bytes:image.bytes,...(resolved?.path?{path:resolved.path}:{}),...(source.description?{description:clean(source.description)}:{})},image};
    } catch (error) {
      const reason=source.type==='unavailable'?'UNAVAILABLE':failureReason(error);
      const entry={kind,name,reason};
      if (!retry && source.type!=='unavailable' && context.threadId && context.turnId && (!path || typeof path==='string'&&path.length<=4096)) {
        entry.retry=randomUUID();entry.fingerprint=mediaFingerprint(source);
        if (typeof path==='string' && !source.fromLink && !file && !source.result) {
          if (this.pending.size>=256) this.pending.delete(this.pending.keys().next().value);
          this.pending.set(entry.retry,{source:{type:source.type,id:source.id,...(source.path?{path}:{savedPath:path})},startedAt:context.startedAt,historical:context.historical,expires:Date.now()+15*60000});
        }
      }
      this.logger?.warn?.('Relay media unavailable',{kind,reason});
      return {entry};
    }
  }
  append(session,batch,{threadId,turnId,location}) {
    if (!batch.entries.length) return;
    const callId=toolCallId(`relay-media:${randomUUID()}`);
    const name=MEDIA_TOOL;const args=JSON.stringify({count:batch.entries.length});
    const meta={relayMedia:{v:1,threadId,turnId,entries:batch.entries}};
    const content=batch.images.map(attachment=>({type:'image',attachment}));
    content.push({type:'text',text:batch.entries.map(e=>e.reason?`${e.name} [${e.reason}]`:e.name).join('\n')});
    const events=[
      ['assistant/message',{...location,stream:[],message:createMessage({role:'assistant',source:{kind:'model',provider:'relay-codex',model:'codex'},content:[{type:'tool-call',id:callId,name,arguments:args}]})},{surfaceOp:'append'}],
      ['tool/call',{...location,callId,name,arguments:args}],
      ['tool/result',{...location,message:createToolResultMessage({callId,content,isError:false}),meta},{surfaceOp:'append'}],
    ];
    const files=batch.entries.filter(e=>e.kind==='file'&&e.path&&!e.reason).map(e=>({path:e.path,...(e.description?{description:e.description}:{})}));
    if (files.length) events.push(['deliverables/presented',{turn:location.turn,callId,files}]);
    // Current Desktop supports atomic batches; older stores accept a single event.
    if ('currentBatchPublication' in session) session.append(events);
    else for (const event of events) session.append(...event);
  }
}
