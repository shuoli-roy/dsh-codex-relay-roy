import {authenticatedCodexHandler, readmittedOwner} from './codex-request-authority.mjs';
import {keyOwner} from './codex-relay-auth-route.js';
import {readJson} from './codex-import-route.js';

const CHANNEL='/relay-codex-workbench';
const codes=new Set(['TURN_INVALID','TURN_STALE','TURN_BUSY','TURN_UNAVAILABLE','TURN_STEER_FAILED','TURN_QUEUE_FAILED','TURN_COMPACT_FAILED',
  'ACTIVITY_INVALID','ACTIVITY_STALE','ACTIVITY_UNAVAILABLE','ACTIVITY_STOP_FAILED','REVIEW_UNAVAILABLE','REVIEW_STALE','REVIEW_CONFLICT','REVIEW_INVALID','REVIEW_DENIED','REVIEW_BUSY']);
const fail=code=>({ok:false,error:{code:codes.has(code)?code:'TURN_UNAVAILABLE',message:'Relay task operation not confirmed.',details:{}}});
const exact=(obj,names)=>!!obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===names.length&&names.every(n=>Object.hasOwn(obj,n));
const invalid=()=>{throw Object.assign(Error('Invalid operation'),{code:'TURN_INVALID'});};

// No filesystem paths, executable commands, raw RPC names, native session IDs
// or policy overrides are accepted at this boundary. Only the local owner peer
// may drive a UI action. No registration as an agent-callable control tool.
export function registerWorkbenchRoutes(ctx,workbench) {
  if(typeof ctx.connection?.admit!=='function')return ()=>{};
  let closed=false;const releases=[];const seen=new Map();
  const dispose=()=>{closed=true;seen.clear();for(const release of releases.splice(0).reverse())try{release();}catch{ /* keep unregistering */ }};
  try {
    for (const method of ['status','action']) {
      const path=`${CHANNEL}/${method}`;
      const handler=authenticatedCodexHandler(ctx,async(req,res,peer)=>{
        const reply=(status,body)=>{
          if (res.destroyed||res.writableEnded)return;
          const json=JSON.stringify(body);
          if(Buffer.byteLength(json)>2*1024*1024)throw Error('Oversized task view');
          res.writeHead(status,{'cache-control':'no-store','content-type':'application/json; charset=utf-8','x-content-type-options':'nosniff'});
          res.end(json);
        };
        const owner=()=>{
          if(closed || req.socket.destroyed || !req.headers.cookie || res.destroyed || !keyOwner(ctx.connection,readmittedOwner(ctx.connection,req,peer),req)
            || !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(req.headers.host??''))throw Error('Not admitted');
        };
        let rpcId;
        try {
          owner();
          if(req.method!=='POST'||req.url!==path||req.headers['content-encoding'])return reply(400,fail('TURN_INVALID'));
          const body=await readJson(req,method==='status'?1536:65536);
          if(!exact(body,['type','rpcId','method','payload'])||body.type!=='client-request'||body.method!==method||typeof body.rpcId!=='string'||!/^[\w-]{1,128}$/.test(body.rpcId))invalid();
          rpcId=body.rpcId;const p=body.payload;
          owner();let value;
          if(method==='status') {
            if(!exact(p,['sessionId','tab'])||!['summary','controls','activity','review'].includes(p.tab))invalid();
            value=workbench.status(p.sessionId,p.tab);
          } else {
            if(!exact(p,['sessionId','stamp','op','args','nonce'])||typeof p.nonce!=='string'||!/^[a-z0-9-]{20,60}$/i.test(p.nonce)||
               typeof p.stamp!=='string'||p.stamp.length>64||typeof p.op!=='string'||p.op.length>48)invalid();
            const now=Date.now();
            for (const [id,expires] of seen){if(expires>now)break;seen.delete(id);}
            if(seen.has(p.nonce)||seen.size>=2048)invalid();
            seen.set(p.nonce,now+120000);
            value=await workbench.action(p.sessionId,p.stamp,p.op,p.args,owner);
          }
          owner();reply(200,{type:'server-response',rpcId,result:{ok:true,value}});
        }catch(error){
          if(!rpcId)return reply(403,fail('TURN_INVALID'));
          reply(200,{type:'server-response',rpcId,result:fail(error?.code)});
        }
      });
      releases.push(ctx.webServer.register({kind:'exact',path,handler}));
    }
  }catch(error){dispose();throw error;}
  return dispose;
}
