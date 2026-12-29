import { useEffect, useRef, useState } from 'react'

type Row = { text: string; token: string }
type Plan = {
  steps: { step: string; status: 'pending' | 'inProgress' | 'completed' }[]
  done: number; total: number; inProgress: number; pending: number
  current: string | null; explanation: string | null; ended: boolean
}
type Data = {
  mode: 'default' | 'plan'; plan: Plan | null; proposal: string
  compact: 'idle' | 'pending' | 'completed' | 'failed' | 'timeout'
  canCompact: boolean; canQueue: boolean; canSteer: boolean; busy: boolean
  queue: Row[]; receipts: { at: number; text: string }[]; inputToken: string | null; compactToken: string | null
}
type Props = {
  data: Data; sessionId: string; zh: boolean
  run: (op: string, args?: Record<string, unknown>) => Promise<unknown>
}

const styles = `
.roy-turn { display:grid; gap:10px; min-width:0; grid-template-columns:minmax(0,1fr); overflow-wrap:anywhere; line-height:1.5; color:var(--dsw-alias-label-primary) }
.roy-turn .rt-line { display:flex; flex-wrap:wrap; align-items:center; gap:6px }
.roy-turn .rt-note { color:var(--dsw-alias-label-secondary) }
.roy-turn .rt-body { white-space:pre-wrap; max-height:12em; overflow:auto; margin:4px 0 }
.roy-turn .rt-message { flex:1 1 140px; max-height:5em; overflow:auto; white-space:pre-wrap }
.roy-turn .rt-field { display:grid; gap:6px; min-width:0 }
.roy-turn button,.roy-turn textarea { font:inherit; background:transparent; color:inherit; padding:4px 9px; border:1px solid var(--dsw-alias-border-l1); border-radius:8px; box-sizing:border-box }
.roy-turn button:not(:disabled),.roy-turn summary { cursor:pointer }
.roy-turn button:is(:hover:not(:disabled),[aria-pressed=true]),.roy-turn .rt-active { color:var(--dsw-alias-state-business-primary); border-color:currentColor }
.roy-turn button[aria-pressed=true] { font-weight:600 }
.roy-turn button:disabled { opacity:.55; cursor:not-allowed }
.roy-turn :is(button,textarea,summary):focus-visible { outline:2px solid var(--dsw-alias-state-business-primary); outline-offset:1px }
.roy-turn textarea { width:100%; resize:vertical; min-height:52px }
.roy-turn progress { margin:0 6px; width:64px; height:6px; vertical-align:middle; accent-color:var(--dsw-alias-state-business-primary) }
.roy-turn ol { margin:4px 0; padding-inline-start:22px; max-height:12em; overflow:auto }
.roy-turn .rt-compact { border-top:1px solid var(--dsw-alias-border-l1); padding-top:8px }
`

export function TurnControls(props: Props) {
  return <SessionControls key={props.sessionId} {...props} />
}

function SessionControls({ data, run, zh }: Props) {
  const t = (cn: string, en: string) => zh ? cn : en
  const [draft, setDraft] = useState<Row | null>(null)
  const [edit, setEdit] = useState<Row | null>(null)
  const [remove, setRemove] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<string | null>(null)
  const [pending, setPending] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState(false)
  const lock = useRef(false)
  const progress = useRef<HTMLDetailsElement>(null)
  const complete = !!data?.plan && data.plan.done === data.plan.total
  // Leave native disclosure state alone on ordinary polling and after a
  // manual re-open. Only the transition into completion folds it once.
  useEffect(() => {
    if (complete && progress.current) progress.current.open = false
  }, [complete])
  if (!data) return null
  const { plan, compact, inputToken, compactToken } = data
  const busy = !!pending || data.busy || compact === 'pending'
  // The panel can stay mounted across turn/queue changes. Never substitute a
  // fresh token under text that was authored against a previous snapshot.
  const staleDraft = draft && draft.token !== inputToken
  const staleEdit = edit && !data.queue.some(row => row.token === edit.token)
  const preserved = (text: string, clear: () => void) => <div className="rt-field">
    <span role="status">{t('回合或消息已变化。旧草稿不会发送，可复制后再清除。', 'Turn or message changed. Copy this draft before discarding; it will not be sent.')}</span>
    <textarea readOnly rows={2} value={text} aria-label={t('旧草稿', 'Previous draft')} onFocus={e => e.target.select()} />
    <div><button type="button" disabled={busy} onClick={clear}>{t('清除草稿', 'Discard draft')}</button></div>
  </div>
  const compactLabel = {
    idle: data.canCompact ? t('仅压缩当前 Codex 上下文', 'Only the current Codex context') : t('需要空闲且已连接的线程', 'Requires an idle, connected thread'),
    pending: t('正在压缩，等待 Codex 确认…', 'Compacting · waiting for Codex…'),
    completed: t('Codex 已完成压缩', 'Codex confirmed compaction'),
    failed: t('压缩失败或未获完成确认', 'Compaction failed or was not confirmed'),
    timeout: t('确认超时，结果未知。未自动重试。', 'Timed out. Outcome unknown; not retried.'),
  }[compact]
  const act = async (op: string, args: Record<string, unknown>, success = '') => {
    if (busy || lock.current) return
    lock.current = true
    setPending(op); setNotice(''); setError(false)
    try {
      await run(op, args)
      if (op === 'queue' || op === 'steer') setDraft(null)
      if (op === 'edit') setEdit(null)
      if (op === 'remove') setRemove(null)
      setNotice(success)
    } catch (e) {
      const code = (e as { code?: string })?.code
      setError(true)
      setNotice(code === 'TURN_BUSY' ? t('任务正忙，请稍后操作。', 'Task busy. Try again later.')
        : code === 'TURN_UNAVAILABLE' ? t('当前会话暂不支持此操作。', 'Action unavailable in this session.')
        : code === 'TURN_INVALID' ? t('请检查输入内容。', 'Check the input.')
        : op === 'queue' || op === 'steer' ? t('未确认送达。请先查看会话或队列，避免重复发送。', 'Delivery unconfirmed. Check the chat or queue before resending.')
        : op === 'compact' ? t('未确认压缩请求，请查看下方状态。', 'Request unconfirmed. Check the compaction status below.')
        : t('操作未确认，请检查当前状态。', 'Action unconfirmed. Check the current state.'))
    } finally {
      lock.current = false
      setPending(''); setConfirm(null)
    }
  }
  const stages = { completed: t('完成', 'Done'), inProgress: t('进行中', 'In progress'), pending: t('待开始', 'Pending') }
  return <div className="roy-turn">
    <style>{styles}</style>
    <div className="rt-line" role="group" aria-label={t('下一回合模式', 'Next turn mode')}>
      <span>{t('下一回合', 'Next turn')}</span>
      {(['default', 'plan'] as const).map(mode => <button key={mode} type="button" disabled={busy}
        aria-pressed={data.mode === mode} onClick={() => void act('mode', { mode })}>
        {mode === 'plan' ? t('计划 Plan', 'Plan') : t('默认', 'Default')}
      </button>)}
      {data.mode === 'plan' && <span className="rt-note">{t('仅规划，切换模式不会发送消息。', 'Plan only. Switching modes does not send a message.')}</span>}
    </div>
    {plan && <details ref={progress}>
      <summary>{plan.ended ? t('上次步骤', 'Last steps') : t('步骤进度', 'Progress')} {plan.done}/{plan.total}
        <progress aria-label={t('完成步骤', 'Completed steps')} max={plan.total} value={plan.done} />
        {plan.inProgress > 0 && <span>{stages.inProgress} {plan.inProgress} </span>}
        {plan.pending > 0 && <span>{stages.pending} {plan.pending} </span>}
        {!plan.ended && plan.current}</summary>
      {plan.explanation && <div className="rt-note">{plan.explanation}</div>}
      <ol>{plan.steps.map(({ status, step }, i) => <li key={i} className={status === 'inProgress' ? 'rt-active' : ''}>
        <span>{stages[status]} · </span>{step}
      </li>)}</ol>
      {plan.total > plan.steps.length && <span className="rt-note">{t('仅显示前 64 步', 'Showing the first 64 steps')}</span>}
    </details>}
    {data.proposal && <details><summary>{t('Codex 计划草案', 'Proposed Codex plan')}</summary>
      <div className="rt-body">{data.proposal}</div>
    </details>}
    {staleDraft && draft ? preserved(draft.text, () => setDraft(null)) : inputToken && (data.canSteer || data.canQueue) ? <div className="rt-field">
      <textarea rows={2} maxLength={8192} value={draft?.text ?? ''} disabled={busy}
        onChange={e => setDraft(e.target.value ? { text: e.target.value, token: inputToken } : null)}
        aria-label={t('补充指令', 'Follow-up instructions')} placeholder={t('追加到当前回合，或排到下一回合', 'Steer this turn or queue for the next one')} />
      <div className="rt-line">
        <button type="button" disabled={busy || !draft?.text.trim() || !data.canSteer}
          onClick={() => draft && void act('steer', { ...draft }, t('Codex 已接收追加指令', 'Codex accepted the instruction'))}>{t('追加到当前回合', 'Steer now')}</button>
        <button type="button" disabled={busy || !draft?.text.trim() || !data.canQueue}
          onClick={() => draft && void act('queue', { ...draft }, t('已交给 DSH 队列', 'Accepted by DSH'))}>{t('排到下一回合', 'Queue next')}</button>
      </div>
    </div> : <div className="rt-note">{t('回合运行时，可在此追加指令或排队。', 'Steer or queue messages here during a turn.')}</div>}
    {data.receipts?.map(({ at, text }, i) => <div className="rt-line" key={`${at}-${i}`}>
      <span className="rt-note">{t('已追加', 'Accepted')} · {new Date(at).toLocaleTimeString()}</span>
      <div className="rt-message">{text}</div>
    </div>)}
    {staleEdit && edit && preserved(edit.text, () => setEdit(null))}
    {data.queue.length > 0 && <div className="rt-field"><span>{t('DSH 待发送文本', 'DSH queued texts')}</span>
      {data.queue.map(row => <div key={row.token} className="rt-line">
        {edit?.token === row.token ? <>
          <textarea rows={2} aria-label={t('编辑排队消息', 'Edit queued text')} disabled={busy} maxLength={8192}
            value={edit.text} onChange={e => setEdit({ ...edit, text: e.target.value })} />
          <button type="button" disabled={busy || !edit.text.trim()} onClick={() => void act('edit', { ...edit }, t('已保存', 'Saved'))}>{t('保存', 'Save')}</button>
          <button type="button" disabled={busy} onClick={() => setEdit(null)}>{t('取消', 'Cancel')}</button>
        </> : <>
          <div className="rt-message">{row.text}</div>
          {remove === row.token ? <>
            <button type="button" disabled={busy} onClick={() => void act('remove', { token: row.token }, t('已从队列移除', 'Removed from queue'))}>{t('确认移除', 'Confirm removal')}</button>
            <button type="button" disabled={busy} onClick={() => setRemove(null)}>{t('取消', 'Cancel')}</button>
          </> : <>
            <button type="button" disabled={busy || !!edit} onClick={() => { setRemove(null); setEdit(row) }}>{t('编辑', 'Edit')}</button>
            <button type="button" disabled={busy} onClick={() => setRemove(row.token)}>{t('移除', 'Remove')}</button>
          </>}
        </>}
      </div>)}
    </div>}
    <div className="rt-line rt-compact">
      {confirm && confirm === compactToken ? <>
        <span>{t('将请求 Codex 压缩上下文，可能消耗额度。', 'Ask Codex to compact? This may use quota.')}</span>
        <button type="button" disabled={busy || !data.canCompact} onClick={() => void act('compact', { token: confirm })}>{t('确认压缩', 'Confirm compaction')}</button>
        <button type="button" disabled={busy} onClick={() => setConfirm(null)}>{t('取消', 'Cancel')}</button>
      </> : <>
        <button type="button" disabled={busy || !data.canCompact} onClick={() => setConfirm(compactToken)}>{t('压缩上下文', 'Compact context')}</button>
        <span role="status" className="rt-note">{compactLabel}</span>
      </>}
    </div>
    {(notice || pending) && <div role={error ? 'alert' : 'status'}>{pending ? t('正在提交…', 'Submitting…') : notice}</div>}
  </div>
}
