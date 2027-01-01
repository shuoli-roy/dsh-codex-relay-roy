import { useCallback, useEffect, useRef, useState } from 'react'
import { Activity, ListChecks, Files, RefreshCw } from 'lucide-react'
import { sessionPreset } from '../../dsh-client-compat.mjs'
import { TurnControls } from './TurnControls.tsx'
import { TurnActivity } from './TurnActivity.tsx'
import { TurnReview } from './TurnReview.tsx'

// Equivalent to the public DSH session file-address grammar. Paths arrive
// only from a fresh review.open action, never from a diff header in the UI.
export function openReviewedFile(ctx:any,sessionId:string,path:string,line:number) {
  const root=ctx.sessions.list.getSnapshot().byId[sessionId]?.cwd?.replaceAll('\\','/').replace(/\/+$/,'')
  const file=path.replaceAll('\\','/')
  const browser=ctx.get('sidebarRight')
  if(browser?.mounted?.getSnapshot()!==sessionId||!root||!file.startsWith(root+'/')||!Number.isSafeInteger(line)||line<1||!browser?.openResource)throw invalid('REVIEW_UNAVAILABLE')
  const parts=file.slice(root.length+1).split('/')
  if(parts.some(p=>!p||p==='..'||p==='.'||p.includes(':')))throw invalid('REVIEW_UNAVAILABLE')
  const address='dsh-resource://file/session/'+encodeURIComponent(sessionId)+'/'+parts.map(p=>encodeURIComponent(p)).join('/')
  browser.openResource(address,{params:{line}})
}

const sections = ['controls','review','activity'] as const
type Section = (typeof sections)[number]
type Tab = Section | 'summary'
type Snapshot = {sessionId:string, tab:Tab, stamp:string, active:boolean, phase:string, data:any,
  summary:{mode:string,done:number,total:number,current?:string,compact:string,files:number,added:number,deleted:number,count:number,agents:number,failed:number,running:number}}
type Props = {
  sessionId:string, t:(key:string)=>string,
  useSessions:(pick:(s:any)=>any)=>any, useProjection:(name:string)=>unknown,
  rpc:(method:string,args:object,signal:AbortSignal)=>Promise<any>,
  openFile:(path:string,line:number)=>void
  openPanel?:()=>void
  useTabInfo?:()=>{tab:{visible:boolean}}
}
const invalid=(code='TURN_UNAVAILABLE')=>Object.assign(Error('Relay task unavailable'),{code})
const icons = {controls:ListChecks,review:Files,activity:Activity}

// Persisted compatibility key: workbench state is stored under this typeId in
// existing sessions. Do not rename it with the package identity.
const typeId='dsh-codex-relay-roy/workbench'
const kind='roy-codex-workbench'
export function installWorkbench(ctx:any) {
  ctx.inject(['sidebarRightTabs','sidebarRight'],(scope:any)=>{
    const t=scope.locale.bind('relay.codex')
    scope.effect(()=>scope.sidebarRightTabs.register({id:typeId,kind,keepMounted:true,
      title:()=>t('workbenchLanguage')==='zh'?'Relay 工作台':'Relay workbench'}),'relay: workbench tab')
    const inject=(sessionId:string)=>({
      rpc:(method:string,payload:object,signal:AbortSignal)=>{
        if(scope.sidebarRight.mounted.getSnapshot()!==sessionId)throw invalid('TURN_STALE')
        return scope.connection.rpc.call('/relay-codex-workbench',method,payload,signal)
      },
      openPanel:()=>{
        if(scope.sidebarRight.mounted.getSnapshot()!==sessionId)throw invalid('TURN_STALE')
        scope.sidebarRight.openTab(kind)
      },
      openFile:(path:string,line:number)=>openReviewedFile(scope,sessionId,path,line),
    })
    scope.slots.inject('sidebar.right.pane.tab',()=>scope.slots.register({name:'sidebar.right.pane.tab',key:typeId,locale:'relay.codex',inject},Panel))
    scope.slots.inject('conversation.composer.dock',()=>scope.slots.register({name:'conversation.composer.dock',id:kind,order:12,locale:'relay.codex',inject},Dock))
  })
}
function useRelay(props:Props){
  const saved=props.useSessions(state=>sessionPreset(state.byId[props.sessionId]))
  return (props.useProjection('agentPreset')??saved)==='relay-codex'
}
function Panel(props:Props){
  const {tab}=props.useTabInfo!()
  if(!useRelay(props))return null
  return <Workbench key={props.sessionId} {...props} shown={tab.visible} dock={false}/>
}
function Dock(props:Props){
  if(!useRelay(props))return null
  return <Workbench key={props.sessionId} {...props} shown={false} dock/>
}
function Workbench({sessionId,t,rpc,openFile,shown,openPanel,dock}:Props&{shown:boolean,dock:boolean}) {
  const zh=t('workbenchLanguage')==='zh'
  const [tab,setTab]=useState<Section>('controls')
  const [view,setView]=useState<Snapshot|null>(null),[bad,setBad]=useState(false)
  const [cache,setCache]=useState<Partial<Record<Section,Snapshot>>>({})
  const [refresh,tick]=useState(0),[pending,setPending]=useState(false)
  const [notice,setNotice]=useState('')
  const [notes,setNotes]=useState('')
  const [copied,setCopied]=useState('')
  const noteField=useRef<HTMLTextAreaElement>(null)
  const annotate=(location:string)=>{
    setCopied('');setNotes(previous=>`${previous}${previous?'\n':''}${location}: `)
    window.requestAnimationFrame(()=>{const el=noteField.current;if(el){el.focus();el.setSelectionRange(el.value.length,el.value.length)}})
  }
  const lock=useRef<AbortController|null>(null),generation=useRef(0)
  const target=shown?tab:'summary'
  const latest=useRef<Snapshot|null>(null)
  const label=(cn:string,en:string)=>zh?cn:en
  const tabs={controls:label('任务','Task'),review:label('文件','Files'),activity:label('执行','Activity')}
  useEffect(()=>()=>{lock.current?.abort();latest.current=null},[])
  useEffect(()=>{
    if(!dock&&!shown){latest.current=null;return}
    let stopped=false, timer:number|undefined, request:AbortController|null=null
    const serial=++generation.current
    async function load() {
      if(stopped || document.hidden || request)return
      const controller=new AbortController();request=controller
      const timeout=window.setTimeout(()=>controller.abort(),8000)
      let fast=false
      try {
        const result=await rpc('status',{sessionId,tab:target},controller.signal)
        if(stopped || serial!==generation.current)return
        const value=result?.value as Snapshot
        if(controller.signal.aborted || !result?.ok || value?.sessionId!==sessionId || value.tab!==target || !value.summary || typeof value.stamp!=='string')throw invalid()
        fast=value.active||value.phase==='starting'||value.phase==='settling'||value.summary.compact==='pending'
        latest.current=value;setBad(false);setView(value)
        setCache(prev=>{
          const next={...prev};for(const s of sections)if(s!=='controls'&&next[s]?.stamp!==value.stamp)delete next[s]
          if(target!=='summary')next[target]=value
          return next
        })
      }catch{if(!stopped && serial===generation.current){latest.current=null;setBad(true)}}
      finally {
        window.clearTimeout(timeout);request=null
        if(!stopped&&!document.hidden) timer=window.setTimeout(load,shown?(fast?750:2500):(fast?1800:6500))
      }
    }
    const visibility=()=>{window.clearTimeout(timer);if(!document.hidden)void load()}
    void load();document.addEventListener('visibilitychange',visibility)
    return ()=>{stopped=true;request?.abort();window.clearTimeout(timer);document.removeEventListener('visibilitychange',visibility)}
  },[sessionId,rpc,target,refresh,shown,dock])
  const run=useCallback(async(op:string,args:object={})=>{
    const stamp=latest.current?.stamp
    if(!stamp || lock.current)throw invalid('TURN_BUSY')
    const controller=new AbortController();lock.current=controller;setPending(true)
    const timeout=window.setTimeout(()=>controller.abort(),35000)
    const tracked=['undo','activity.stop'].includes(op)
    if(tracked)setNotice(zh?'正在核对操作结果…':'Checking result…')
    try {
      const nonce=window.crypto.randomUUID?.()??Array.from(window.crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('')
      const response=await rpc('action',{sessionId,stamp,op,args,nonce},controller.signal)
      if(controller.signal.aborted || !response?.ok)throw invalid(response?.error?.code)
      if(tracked)setNotice(op==='undo'?(zh?'文件已撤销':'File reverted'):(zh?'终端已停止':'Terminal stopped'))
      return response.value
    }catch(e){
      if(tracked)setNotice(zh?'操作结果未确认，请重新核对状态。':'Unconfirmed. Recheck the current state.')
      throw e
    }finally{window.clearTimeout(timeout);lock.current=null;setPending(false);tick(i=>i+1)}
  },[sessionId,rpc,zh])
  const s=view?.summary
  const compact=s?.compact==='pending'
  const caption=compact?label('压缩中','Compacting'):s?.total?`${s.done}/${s.total}`:view?.active?label('运行中','Running'):s?.mode==='plan'?'Plan':''
  const title=label('Relay 工作台','Relay workbench')
  if(dock)return <span className="roy-workbench">
    <style>{styles}</style>
    <button type="button" className="rw-launch" title={!bad&&s?.current||title} aria-label={title}
      onClick={()=>{try{openPanel?.();setNotice('')}catch{setNotice(label('无法打开侧栏','Sidebar unavailable'))}}}>
      <ListChecks size={15}/>{label('工作台','Tasks')}{!bad&&caption&&<span>{caption}</span>}
    </button>{notice&&<small role="alert">{notice}</small>}
  </span>
  return <section className="roy-workbench rw-page" aria-label={title}>
    <style>{styles}</style>
    <div className="rw-panel">
      <div className="rw-head">
        <strong>{title}</strong>
        <span className="rw-state" role="status">{bad?label('未连接','Offline'):view?({starting:label('准备中','Starting'),active:label('运行中','Running'),settling:label('收尾中','Finishing'),failed:label('本轮失败','Failed'),aborted:label('已停止','Stopped'),idle:label('就绪','Ready'),completed:label('已结束','Finished')} as Record<string,string>)[view.phase]:label('读取中…','Loading…')}</span>
        <button type="button" aria-label={label('重新读取','Reload')} onClick={()=>tick(i=>i+1)}><RefreshCw size={14}/></button>
      </div>
      <div role="group" className="rw-tabs" aria-label={title}>{sections.map(key=>{
        const Icon=icons[key];const count=key==='controls'?caption:key==='review'?s?.files:s?.count
        return <button key={key} type="button" aria-pressed={key===tab} disabled={pending} onClick={()=>setTab(key)}>
          <Icon size={15}/>{tabs[key]}{!bad&&!!count&&<span>{count}</span>}
        </button>
      })}</div>
      {notice&&<p role="status">{notice}</p>}
      {tab==='review'&&notes&&<div className="rw-notes">
        <label>{label('审查草稿 · 仅本标签页保留，不自动发送','Review draft · this tab only, never sent automatically')}
          <textarea ref={noteField} rows={4} value={notes} onChange={e=>{setNotes(e.target.value);setCopied('')}} />
        </label>
        <button type="button" onClick={async()=>{
          try{await window.navigator.clipboard.writeText(notes);setCopied(label('已复制，可粘贴到会话','Copied. Paste into the conversation.'))}
          catch{noteField.current?.select();setCopied(label('已选中，请手动复制','Selected. Copy manually.'))}
        }}>{label('复制审查意见','Copy feedback')}</button> <span role="status">{copied}</span>
      </div>}
      {bad&&<p role="alert">{label('未能读取当前 Relay 会话。请检查本机连接、当前配置和会话状态，然后重新读取。','Check this local Relay session, profile and connection, then reload.')}</p>}
      {!bad&&(!cache[tab]||target!==view?.tab)&&<p role="status">{label('正在读取…','Loading…')}</p>}
      {sections.map(k=>{
        const row=cache[k];if(!row?.data)return null
        const live=shown&&tab===k&&!bad&&row.stamp===view?.stamp&&view.tab===k
        if(!live && k!=='controls')return null
        const props={data:row.data,run:live?run:async()=>{throw invalid('TURN_STALE')},zh,sessionId,active:row.active,openFile}
        return <div key={k} hidden={!live} className="rw-body">
          {k==='controls'?<TurnControls {...props}/>:k==='review'?<TurnReview {...props} annotate={annotate}/>:<TurnActivity {...props}/>}
        </div>
      })}
    </div>
  </section>
}

const styles=`
.roy-workbench { display:inline-flex; min-width:0; align-items:center; font:inherit; color:var(--dsw-alias-label-secondary) }
.roy-workbench .rw-launch,.roy-workbench .rw-head button,.roy-workbench .rw-tabs button { display:inline-flex; gap:5px; align-items:center; font:inherit; font-size:12px; background:transparent; color:inherit; padding:4px 7px; border:1px solid transparent; border-radius:7px; cursor:pointer; white-space:nowrap }
.roy-workbench.rw-page {display:block;box-sizing:border-box;min-height:0;height:100%;width:100%;overflow:auto;overscroll-behavior:contain}
.roy-workbench .rw-panel { margin:0 auto; padding:14px; max-width:950px; color:var(--dsw-alias-label-primary); font-size:13px; line-height:1.45; box-sizing:border-box; text-align:left; white-space:normal }
.roy-workbench .rw-body[hidden]{display:none}
.roy-workbench .rw-launch {min-width:0;padding-inline:4px;overflow:hidden}
.roy-workbench .rw-launch svg {flex-shrink:0}
@media(max-width:660px){.roy-workbench .rw-launch span{display:none}}
.roy-workbench .rw-head,.roy-workbench .rw-tabs {display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.roy-workbench .rw-state{margin-inline-end:auto;color:var(--dsw-alias-label-secondary);font-size:12px}
.roy-workbench .rw-tabs{margin:10px 0 12px;padding:3px;background:var(--dsw-alias-bg-layer-2);border-radius:10px}
.roy-workbench .rw-tabs button{flex:1;justify-content:center;min-height:30px;font-size:13px}
.roy-workbench .rw-tabs button[aria-pressed=true]{background:var(--dsw-alias-bg-layer-1);border-color:var(--dsw-alias-border-l2);font-weight:600}
.roy-workbench :is(.rw-launch,.rw-head button,.rw-tabs button):hover {background:var(--dsw-alias-interactive-bg-hover)}
.roy-workbench :is(button,textarea,summary):focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.roy-workbench [role=alert]{color:var(--dsw-alias-state-error-primary)}
.roy-workbench .rw-body{min-width:0;overflow-wrap:anywhere}
.roy-workbench .rw-notes{padding:8px 0;font-size:12px}
.roy-workbench .rw-notes :is(textarea,button){color:inherit;font:inherit;border:1px solid var(--dsw-alias-border-l2);border-radius:7px;background:transparent;padding:5px}
.roy-workbench .rw-notes textarea{display:block;width:100%;box-sizing:border-box;resize:vertical;margin:4px 0}
.roy-workbench .rw-notes button{cursor:pointer}
`
