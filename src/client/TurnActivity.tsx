import { useLayoutEffect, useRef, useState } from 'react'

type Run = (op: string, args?: Record<string, unknown>) => Promise<any>
type Row = { key: string; text: string; output: string; truncated: boolean; status: string; elapsed: number; exit?: number; reason?: string }
type Group = { key: string; kind: string; items: Row[] }
type Agent = { key: string; parent: string | null; name?: string; path?: string; status: string; elapsed: number; reason?: string; result?: string; groups: Group[] }
type Activity = { sessionId: string; threadId: string | null; turnId: string | null; groups: Group[]; agents: Agent[]; truncated: boolean; reason?: string }
type Props = { data: Activity | null; run: Run; zh: boolean; sessionId: string; active?: boolean }
type Terminal = { key: string; command: string; cwd: string; canStop: boolean }
type Text = (zh: string, en: string) => string
const words: Record<string,[string,string]> = {
  running:['运行中','Running'], completed:['已完成','Completed'], failed:['失败','Failed'], interrupted:['已中断','Interrupted'],
  pending:['等待中','Pending'], ended:['不再跟踪','No longer tracked'], closed:['已关闭','Closed'], missing:['未找到','Not found'],
  read:['读取','Read'], search:['搜索','Search'], listFiles:['列出文件','List files'], command:['命令','Command'], tool:['工具','Tool'],
  image:['查看图片','View image'], edit:['修改','Edit'], webSearch:['网页搜索','Web search'], message:['消息','Message'],
}
const word = (t: Text, key: string) => t(...(words[key] ?? words.tool))
const time = (t: Text, ms: number) => ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} ${t('秒', 's')}`
function errorText(t: Text, e: any) {
  switch (e?.code) {
    case 'ACTIVITY_STOP_FAILED': return t('未能确认终端已停止，请刷新列表。','Could not confirm that the terminal stopped. Refresh the list.')
    case 'ACTIVITY_INVALID': return t('操作参数或确认无效。','Invalid request or confirmation.')
    case 'ACTIVITY_STALE': case 'TURN_STALE': return t('绑定或目标已变更，请刷新后重试。','Binding or target changed. Refresh and try again.')
    case 'TURN_BUSY': return t('另一项操作尚未结束，请稍后重试。','Another operation is still in progress. Try again shortly.')
    default: return t('当前无法访问原生记录，请检查连接或 CLI 版本。','Native records are unavailable. Check the connection or CLI version.')
  }
}

function Output({ text }: { text: string }) {
  const ref = useRef<HTMLPreElement>(null)
  const follow = useRef(true)
  useLayoutEffect(() => {
    if (ref.current && follow.current) ref.current.scrollTop = ref.current.scrollHeight
  }, [text])
  return <pre ref={ref} tabIndex={0} onScroll={({ currentTarget: el }) => {
    follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 12
  }}>{text}</pre>
}

function Rows({ groups, t }: { groups: Group[]; t: Text }) {
  return <>{groups.map(group => {
    const title = word(t, group.kind)
    const items = group.items.map(row => <details key={row.key} data-state={row.status}>
      <summary><b>{title}</b> <bdi>{row.text}</bdi> <small>{word(t,row.status)} · {time(t,row.elapsed)}
        {row.exit != null && ` · ${t('退出码','exit')} ${row.exit}`}</small></summary>
      {row.reason && <div>{row.reason}</div>}
      {row.truncated && <small>{t('输出已截断，只保留最近片段。','Output truncated to recent text.')}</small>}
      {row.output ? <Output text={row.output}/> : !row.reason && <small>{t('暂无输出','No output yet')}</small>}
    </details>)
    if (items.length === 1) return items[0]
    const failed = group.items.filter(r => r.status === 'failed').length
    const running = group.items.filter(r => r.status === 'running').length
    return <details key={group.key + ':group'}>
      <summary><b>{title} × {items.length}</b> <small>
        {running > 0 && `${word(t,'running')} ${running} `}{failed > 0 && `${word(t,'failed')} ${failed}`}
        {!failed && !running && group.items.every(r=>r.status==='completed') && word(t,'completed')}
      </small></summary><div className="ra-indent">{items}</div>
    </details>
  })}</>
}

function Branch({ agent, agents, run, t }: { agent: Agent; agents: Agent[]; run: Run; t: Text }) {
  const [history, setHistory] = useState<{ groups: Group[]; name?: string; truncated: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const read = async () => {
    setError(''); setBusy(true); setHistory(null)
    try {
      const reply = await run('activity.child', { key: agent.key })
      if (reply.key === agent.key) setHistory(reply)
    } catch (e) { setError(errorText(t,e)) } finally { setBusy(false) }
  }
  const name = agent.name || history?.name || agent.path || `${t('子智能体','Agent')} ${agents.indexOf(agent)+1}`
  return <details data-state={agent.status}>
    <summary><bdi>{name}</bdi> <small>{word(t,agent.status)} · {time(t,agent.elapsed)}</small></summary>
    <div className="ra-indent">
      {agent.path && agent.path !== name && <small>{agent.path}</small>}
      {agent.reason && <div>{agent.reason}</div>}
      {agent.result && <Output text={agent.result}/>}
      <Rows groups={agent.groups} t={t}/>
      <button type="button" disabled={busy} onClick={read}>{busy ? t('读取中…','Reading…') : t('读取子任务记录','Read child history')}</button>
      {error && <div role="alert">{error}</div>}
      {history && <section>
        <small>{!history.groups.length ? t('没有可显示的记录','No visible history') : history.truncated ? t('最近 40 条记录','Latest 40 records') : t('子任务记录快照','Child history snapshot')}</small>
        <Rows groups={history.groups} t={t}/>
      </section>}
      {agents.filter(a => a.parent === agent.key).map(a => <Branch key={a.key} agent={a} agents={agents} run={run} t={t}/>)}
    </div>
  </details>
}

function Terminals({ run, t }: { run: Run; t: Text }) {
  const [list, setList] = useState<{terminals: Terminal[]; truncated: boolean} | null>(null)
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function request(key?: string) {
    setBusy(true); setConfirm(''); setMessage(''); setList(null)
    try {
      if (key) {
        const reply = await run('activity.stop', {key, confirmed:true})
        if (reply?.stopped !== true) throw {code:'ACTIVITY_STOP_FAILED'}
        setMessage(t('终端已停止。刷新可查看其余终端。','Terminal stopped. Refresh to see the remaining terminals.'))
      } else setList(await run('activity.list'))
    } catch (e) { setMessage(errorText(t,e)) } finally { setBusy(false) }
  }
  return <section>
    <b>{t('后台终端','Background terminals')}</b>{' '}
    <button type="button" disabled={busy} onClick={()=>request()}>{busy ? t('处理中…','Working…') : t('刷新列表','Refresh list')}</button>
    <div role="status">{message}</div>
    {list && (list.terminals.length === 0 ? <small>{t('当前线程没有后台终端。','No background terminals in this thread.')}</small> : <>
      {list.truncated && <small>{t('仅显示前 48 个终端。','Only the first 48 terminals are shown.')}</small>}
      {list.terminals.map((entry,index)=><section className="ra-indent" key={entry.key}>
        <div>#{index+1} <bdi>{entry.command}</bdi></div><small><bdi>{entry.cwd}</bdi></small>{' '}
        {!entry.canStop ? <small>{t('归属未核实，仅可查看','Ownership not verified · read-only')}</small>
          : entry.key !== confirm ? <button type="button" onClick={()=>setConfirm(entry.key)}>{t('停止','Stop')}</button>
          : <div role="group" aria-label={t('停止终端','Stop terminal')}>
            <div>{t('停止这个终端？正在运行的工作将中断。','Stop this terminal? Running work will be interrupted.')}</div>
            <button type="button" onClick={()=>setConfirm('')}>{t('取消','Cancel')}</button>{' '}
            <button type="button" onClick={()=>request(entry.key)}>{t('确认停止','Confirm stop')}</button>
          </div>}
      </section>)}
    </>)}
  </section>
}

// Only mounted for the selected workbench tab. Disclosure and streaming updates
// never start a new turn or issue additional RPCs.
export function TurnActivity({data,run,zh,sessionId,active}: Props) {
  const t: Text = (cn,en) => zh ? cn : en
  if (!data || data.sessionId !== sessionId || !data.threadId) return <small>{t('尚未绑定 Codex 线程。','No Codex thread is bound yet.')}</small>
  return <section data-relay-activity="" key={JSON.stringify([sessionId,data.threadId,data.turnId])}>
    <style>{`
      [data-relay-activity]{min-width:0;overflow-wrap:anywhere;line-height:1.6}
      [data-relay-activity] summary{cursor:pointer;padding:3px 0}
      [data-relay-activity] small{color:var(--dsw-alias-label-secondary);font-size:12px}
      [data-relay-activity] pre{white-space:pre-wrap;overflow:auto;max-height:14em;padding:8px;margin:4px 0;border-radius:6px;background:var(--dsw-alias-bg-layer-2);font:12px/1.55 monospace}
      [data-relay-activity] .ra-indent{padding-left:10px;margin:4px 0 8px;border-left:1px solid var(--dsw-alias-border-l2)}
      [data-relay-activity] [data-state=failed]>summary small{font-weight:600;color:var(--dsw-alias-state-error-primary)}
      [data-relay-activity] button{cursor:pointer;background:transparent;color:inherit;border:1px solid var(--dsw-alias-border-l2);font:inherit;border-radius:6px;padding:3px 8px}
      [data-relay-activity] button:hover{background:var(--dsw-alias-interactive-bg-hover)}
      [data-relay-activity] button:disabled{cursor:wait;opacity:.65}
      [data-relay-activity] section{margin-block:6px}
    `}</style>
    <Terminals key={String(active)} run={run} t={t}/>
    {data.agents.length > 0 && <section>
      <b>{t('子智能体','Subagents')} · {data.agents.length}</b>
      {data.agents.filter(a=>!a.parent).map(a=><Branch key={a.key} agent={a} agents={data.agents} run={run} t={t}/>)}
    </section>}
    {data.reason && <div role="status">{data.reason}</div>}
    {data.truncated && <small>{t('仅显示近期活动，完整记录请查看会话。','Showing recent activity only. See the conversation for the full log.')}</small>}
    {data.groups.length ? <Rows groups={data.groups} t={t}/> : <small>{t('暂无工具活动。','No tool activity yet.')}</small>}
  </section>
}
