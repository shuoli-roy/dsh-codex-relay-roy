// Coalesce simultaneous toolbar/dock reads without sharing a consumer's cancellation.
// Not a cache: completed responses are removed, so explicit post-turn reads remain fresh.
export function createSharedTelemetryReads(fetchImpl = (...args) => fetch(...args)) {
 const pending=new Map();
 return function read(url,options={}) {
  let entry=pending.get(url);
  if(!entry){
   const controller=new AbortController();entry={controller,users:0,promise:null};
   entry.promise=fetchImpl(url,{...options,signal:controller.signal}).then(async response=>({ok:response.ok,body:response.ok?await response.json():null})).finally(()=>{if(pending.get(url)===entry)pending.delete(url);});
   pending.set(url,entry);
  }
  entry.users++;
  return new Promise((resolve,reject)=>{
   let settled=false;
   const finish=(callback,value)=>{if(settled)return;settled=true;options.signal?.removeEventListener('abort',abort);entry.users--;callback(value);};
   const abort=()=>{finish(reject,new Error('Telemetry read aborted'));if(entry.users===0){if(pending.get(url)===entry)pending.delete(url);entry.controller.abort();}};
   if(options.signal?.aborted){abort();return;}
   options.signal?.addEventListener('abort',abort,{once:true});
   entry.promise.then(v=>finish(resolve,v),e=>finish(reject,e));
  });
 };
}
