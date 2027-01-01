// Adapt native questions to the Host's existing blocking interaction surface.
// Do not treat an empty answer, a custom answer or a failed provider as consent.
const record=v=>v!==null && typeof v==='object'&&!Array.isArray(v);
const clean=(value,n=2000)=>typeof value==='string'?value.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'').slice(0,n).toWellFormed():'';
const masked=value=>clean(value,8192).replace(/\b(?:sk-[\w-]{12,}|bearer\s+[\w.+/=-]{5,})/gi,'[redacted]').replace(/((?:api[_-]?key|token|password|secret)\s*[=:]\s*)[^\s,;]+/gi,'$1[redacted]');
const valid=ok=>{if(!ok)throw Error('Unsupported or expired Codex interaction');};
function json(value) {try{return masked(JSON.stringify(value,null,2));}catch{return '';}}

export function approvalPreview(request,runtime) {
  const p=request.params??{};
  const parts=[];
  const command=Array.isArray(p.command)?p.command.join(' '):p.command;
  if (command)parts.push(masked(command));
  if (p.cwd)parts.push(`Working directory: ${masked(p.cwd)}`);
  if (p.reason)parts.push(masked(p.reason));
  if (p.grantRoot)parts.push(`Requested write root: ${masked(p.grantRoot)}`);
  for (const [key,label] of [['networkApprovalContext','Network'],['additionalPermissions','Additional permissions'],['permissions','Requested permissions']]) {
    if (p[key])parts.push(label+': '+json(p[key]));
  }
  if(request.method==='item/fileChange/requestApproval'||request.method==='applyPatchApproval') {
    const turn=runtime.getSession?.(p.threadId)?.turns?.find(t=>t.id===p.turnId);
    const edits=turn?.items?.find(i=>i.id===p.itemId&&i.type==='fileChange')?.changes??p.fileChanges;
    if(Array.isArray(edits))parts.push(`Files: ${edits.length}${edits.length>8?' (first 8 shown)':''}`);
    if(Array.isArray(edits)) for(const file of edits.slice(0,8)) {
      const move=file.kind?.move_path??file.kind?.movePath;
      parts.push(masked(`${file.kind?.type??'change'}: ${file.path??''}${move?' → '+move:''}`));
      if(file.diff)parts.push(masked(file.diff));
    } else if(record(edits))parts.push(json(edits));
    else parts.push('Codex did not include a patch preview.');
  }
  const text=parts.join('\n')||'Codex requires permission to continue.';
  return text.length>6000?text.slice(0,5970)+'\n… [preview truncated]':text;
}

// DSH rc.2 QuestionComposer.submittedLabel drops one recommendation suffix,
// except where an exact option already owns the shorter label.
const recommendedSuffix=/\s*(?:\((?:recommended|推荐)\)|（(?:recommended|推荐)）)\s*$/i;
function selectionLabels(options,restoreRecommended) {
  const labels=new Map(options.map(({label})=>[label,label]));
  valid(labels.size===options.length);
  if(restoreRecommended)for(const {label} of options){
    const short=label.replace(recommendedSuffix,'');
    if(!short || labels.get(short)===short)continue;
    // Two shortened labels can collide. Never infer which the user chose.
    labels.set(short,labels.has(short)?null:label);
  }
  return labels;
}

export async function askCodexQuestions(input,ask) {
  return askQuestions(input,ask,{restoreRecommended:true});
}

async function askQuestions(input,ask,{restoreRecommended=false}={}) {
  valid(Array.isArray(input)&&input.length>0 && input.length<=24);
  const seen=new Set();
  const questions=Array.from(input,q=>{
    valid(record(q) && typeof q.id==='string' && q.id.length>0 && q.id.length<=160 && q.id.trim()===q.id
      && !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(q.id) && !['constructor','__proto__','prototype'].includes(q.id)
      && !seen.has(q.id) && !q.isSecret);
    seen.add(q.id);
    const question=clean(q.question??q.prompt,4096);valid(question.trim());
    const detail=clean(q.detail,4096);
    valid(q.options==null || (Array.isArray(q.options)&&q.options.length<=32));
    const options=Array.from(q.options??[],o=>{
      const label=typeof o==='string'?o:o?.label;
      valid(typeof label==='string'&&label.trim()&&label.length<=512 && clean(label)===label);
      return {label,description:clean(o?.description)};
    });
    const labels=selectionLabels(options,restoreRecommended);
    const id=q.id,multiSelect=q.multiSelect===true;
    const dto={id,header:clean(q.header,60)||'Codex',question,...(detail.trim()?{detail}:{}),options,multiSelect};
    return {id,multiSelect,labels,optionCount:options.length,dto};
  });
  const results=[];
  for(let i=0;i<questions.length;i+=3){
    const batch=questions.slice(i,i+3);
    const answers=(await ask(batch.map(q=>q.dto)))?.answers;
    valid(Array.isArray(answers)&&answers.length===batch.length);
    for(const q of batch){
      const a=answers.find(v=>record(v)&&v.id===q.id);
      valid(a && Array.isArray(a.selected) && a.selected.length<=q.optionCount);
      const values=Array.from(a.selected,s=>{const label=q.labels.get(s);valid(label);return label;});
      valid(new Set(values).size===values.length);
      if(a.custom!=null)valid(typeof a.custom==='string'&&a.custom.length<=8192);
      if(a.custom?.trim())values.push(a.custom);
      valid(q.multiSelect||values.length<=1);
      results.push([q.id,values]);
    }
  }
  return Object.fromEntries(results);
}

const forbidden=/(?:passw(?:or)?d|passwd|secret|credential|token|authorization|auth[_ -]?code|api[_ -]?key|private[_ -]?key|验证码|密码|密钥|口令)/i;
function field(key,spec,required) {
  valid(/^[\w.-]{1,80}$/.test(key)&&!['constructor','__proto__','prototype'].includes(key)&&record(spec));
  valid(!forbidden.test([key,spec.title,spec.description,spec.format].join(' '))&&!spec.writeOnly);
  const kind=spec.type;
  valid(['string','boolean','number','integer'].includes(kind));
  let choices=spec.enum;
  if(kind==='boolean')choices=['true','false'];
  if(choices!==undefined)valid(Array.isArray(choices)&&choices.length>0&&choices.length<=16&&choices.every(v=>typeof v==='string' && v.trim() && v.length<=256));
  valid(!spec.pattern&&!spec.oneOf&&!spec.anyOf&&!spec.format);
  return {q:{id:key,header:'MCP',question:[clean(spec.title,180)||key,required?'(required)':'(optional)',clean(spec.description,600)].filter(Boolean).join(' '),options:choices?.map(label=>({label}))},
    decode(values){
      if(!values.length && !required)return undefined;
      valid(values.length===1);const [s]=values;valid(!choices||choices.includes(s));
      if(kind==='boolean')return s==='true';
      if(kind==='string'){valid(s.length>=(spec.minLength??0)&&s.length<=(spec.maxLength??8192));return s;}
      valid(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(s));const n=Number(s);
      valid(Number.isFinite(n)&&(kind==='number'||Number.isSafeInteger(n))&&n>=(spec.minimum??-Infinity)&&n<=(spec.maximum??Infinity));return n;
    }};
}

export async function askMcpForm(p,ask) {
  const schema=p.requestedSchema;
  if(p.mode!=='form'||schema?.type!=='object'||!record(schema.properties)||forbidden.test(p.message))return {action:'decline'};
  try {
    const keys=Object.keys(schema.properties),required=schema.required??[];
    valid(keys.length<=12&&Array.isArray(required)&&required.every(k=>keys.includes(k)));
    const fields=keys.map(k=>field(k,schema.properties[k],required.includes(k)));
    const answers=fields.length?await askQuestions(fields.map(({q})=>({...q,question:`${clean(p.serverName,80)} · ${clean(p.message,400)}\n${q.question}`})),ask):{};
    const values={};for(const {q,decode} of fields){const v=decode(answers[q.id]);if(v!==undefined)values[q.id]=v;}
    // Never submit opaque or truncated answers. The complete payload must
    // fit the final independent confirmation before anything leaves DSH.
    valid(typeof p.serverName==='string' && !!p.serverName.trim() && p.serverName===clean(p.serverName,80));
    valid(JSON.stringify(values,null,2)===json(values) && json(values).length<=6000);
    const yes='Send / 发送',no='Decline / 拒绝';
    const decision=await ask([{id:'relay-mcp-submit',question:`Send these answers to MCP · ${clean(p.serverName,80)}?`,detail:`${clean(p.message,512)}\n${json(values)}`,
      options:[{label:no},{label:yes}],intent:{kind:'approval',approve:yes,reject:no}}]);
    const response=decision?.answers?.[0];
    return response?.id==='relay-mcp-submit' && response.selected?.length===1 && response.selected[0]===yes && !response.custom ? {action:'accept',answers:values}:{action:'decline'};
  }catch{return {action:'cancel'};}
}
