import * as React from 'react'

type FileEntry = {
  id: string; path: string; from?: string; kind: string; added: number; deleted: number
  origin: 'item' | 'turn' | 'workspace'; workspace: boolean; series: boolean
  reviewed: boolean; canUndo: boolean; conflict: boolean; undone: boolean
}
type Row = { mark: string; oldLine?: number; newLine?: number; text: string; noLF?: boolean }
type Comparison = { rows: Row[]; kind: string; unavailable?: boolean; coarse?: boolean; workspace?: boolean }
type Preview = Comparison & { token: string; expires: number; path: string }
type Props = {
  sessionId: string; zh: boolean
  data?: { turnId?: string; total: number; added: number; deleted: number; files: FileEntry[]; active: boolean; partial: boolean }
  run: (op: string, args?: Record<string, unknown>) => Promise<any>
  openFile?: (path: string, line: number) => unknown
  annotate?: (location: string) => void
}

const style = `
.roy-review { min-width:0; color:var(--dsw-alias-label-primary); font-size:13px; line-height:1.5; }
.roy-review .rr-tools { display:flex; align-items:center; flex-wrap:wrap; gap:4px 8px; padding:5px 0; }
.roy-review .rr-note { color:var(--dsw-alias-label-secondary); font-size:12px; overflow-wrap:anywhere; }
.roy-review details { margin-top:5px; border:1px solid var(--dsw-alias-border-l2); border-radius:8px; min-width:0; }
.roy-review summary { display:flex; align-items:center; gap:6px; cursor:pointer; padding:6px 8px; list-style:none; }
.roy-review summary::-webkit-details-marker { display:none; }
.roy-review summary::before { content:'›'; line-height:1; font-size:16px; }
.roy-review details[open]>summary::before { transform:rotate(90deg); }
.roy-review summary:hover,.roy-review button:hover:not(:disabled) { background:var(--dsw-alias-interactive-bg-hover); }
.roy-review .rr-path { flex:1; min-width:0; overflow-wrap:anywhere; unicode-bidi:isolate; }
.roy-review .rr-count { font-variant-numeric:tabular-nums; white-space:nowrap; }
.roy-review .rr-body { padding:0 8px 8px; }
.roy-review button { font:inherit; color:inherit; cursor:pointer; border:1px solid var(--dsw-alias-border-l3); border-radius:6px; padding:3px 7px; background:transparent; }
.roy-review button:disabled { opacity:.6; cursor:default; }
.roy-review .rr-add,.roy-review [data-sign="+"] b { color:var(--dsw-alias-file-diff-added-marker,var(--dsw-alias-state-success-primary)); }
.roy-review .rr-del,.roy-review [data-sign="-"] b,.roy-review [role=alert] { color:var(--dsw-alias-file-diff-deleted-marker,var(--dsw-alias-state-error-primary)); }
.roy-review .rr-code { border-radius:5px; overflow:auto; max-height:min(38vh,380px); font:12px/1.55 ui-monospace,monospace; background:var(--dsw-alias-markdown-code-block); }
.roy-review .rr-code>div { display:grid; grid-template-columns:5ch 5ch 2ch minmax(0,1fr); padding:0 4px; }
.roy-review .rr-code [data-sign="+"] { background:var(--dsw-alias-file-diff-added-bg,var(--dsw-alias-code-diff-added)); }
.roy-review .rr-code [data-sign="-"] { background:var(--dsw-alias-file-diff-deleted-bg,var(--dsw-alias-code-diff-deleted)); }
.roy-review .rr-code [data-sign="@"] { display:block; color:var(--dsw-alias-label-secondary); padding:3px 5px; }
.roy-review .rr-code .rr-num { border:0; text-align:right; padding:0 1ch 0 0; font-variant-numeric:tabular-nums; user-select:none; color:var(--dsw-alias-label-secondary); }
.roy-review .rr-code button.rr-num:hover { text-decoration:underline; }
.roy-review .rr-code code { font:inherit; white-space:pre-wrap; overflow-wrap:anywhere; tab-size:2; unicode-bidi:plaintext; }
.roy-review .rr-confirm { padding:7px; border:1px solid var(--dsw-alias-state-warn-primary); border-radius:7px; overflow-wrap:anywhere; }
`
function Counts({added, deleted}: {added: number; deleted: number}) {
  return <span className="rr-count"><span className="rr-add">+{added}</span> <span className="rr-del">−{deleted}</span></span>
}
function Diff({view, zh, open, annotate}: {view: Comparison; zh: boolean; open?: (line: number) => void; annotate?: (hunk:string)=>void}) {
  if (!view.rows.length) return <div className="rr-note">{view.unavailable || ['binary','oversized'].includes(view.kind)
    ? zh ? '二进制、过大或缺少可靠文本差异。' : 'Binary, too large, or no reliable text comparison.'
    : zh ? '没有文本行变化。' : 'No changed text lines.'}</div>
  return <>{view.coarse && <div className="rr-note">{zh ? 'DSH 以整份文件比较。' : 'DSH compared the entire file.'}</div>}
    <div className="rr-code" dir="ltr" tabIndex={0}>
      {view.rows.map((row, i) => row.mark === '@' ? <div key={i} data-sign="@">{row.text} {annotate && <button type="button" onClick={()=>annotate(row.text)}>{zh?'评论此段':'Comment on hunk'}</button>}</div> :
        <div key={i} data-sign={row.mark}>
          <span className="rr-num">{row.oldLine}</span>
          {open && row.newLine ? <button type="button" className="rr-num" aria-label={zh ? `打开第 ${row.newLine} 行` : `Open line ${row.newLine}`}
            onClick={() => open(row.newLine!)}>{row.newLine}</button> : <span className="rr-num">{row.newLine}</span>}
          <b>{row.mark}</b><code>{row.text}{row.noLF && <span className="rr-note">{zh ? ' ⏎ 无末尾换行' : ' ⏎ No final newline'}</span>}</code>
        </div>)}
    </div></>
}
function kindLabel(kind: string, zh: boolean) {
  const labels: Record<string,string[]> = { add:['新增','Added'], update:['修改','Modified'], delete:['删除','Deleted'], move:['移动','Moved'],
    binary:['二进制','Binary'], oversized:['过大','Large'], change:['变更','Changed'] }
  return (labels[kind] ?? labels.change)[zh ? 0 : 1]
}
function FileReview({ file, zh, run, openFile, data, selected, select, annotate }: Props & {
  file: FileEntry; selected: string | null; select: (id: string | null) => void
}) {
  const [view, setView] = React.useState<Comparison>()
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState('')
  const [reviewed, setReviewed] = React.useState(file.reviewed)
  const [undone, setUndone] = React.useState(file.undone)
  const [ticket, setTicket] = React.useState<Preview>()
  const [confirmed, setConfirmed] = React.useState(false)
  const mounted = React.useRef(false), pending = React.useRef(false)
  React.useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  React.useEffect(() => setReviewed(file.reviewed), [file.reviewed])
  React.useEffect(() => setUndone(file.undone), [file.undone])
  const preview = selected === file.id && file.canUndo && !undone ? ticket : undefined
  React.useEffect(() => {
    setConfirmed(false)
    if (!preview) { setTicket(undefined); return }
    const timer = setTimeout(() => { setTicket(undefined); setError(zh ? '确认已过期，请重新预览。' : 'Confirmation expired. Preview again.') }, Math.max(0, preview.expires - Date.now()))
    return () => clearTimeout(timer)
  }, [preview, zh])
  function perform(op: string, args: Record<string, unknown>, use: (result: any) => unknown) {
    if (pending.current) return
    pending.current = true; setBusy(true); setError('')
    void (async () => {
      try {
        const value = await run(op, { id:file.id, ...args })
        if (mounted.current) await use(value)
      } catch {
        if (mounted.current) setError(['preview', 'undo'].includes(op)
          ? zh ? '未能安全确认撤销。请核对工作区文件，勿重复提交。' : 'Undo not verified. Check the workspace before continuing.'
          : zh ? '操作不可用，请检查本轮和文件状态。' : 'Unavailable. Check the turn and file state.')
      } finally { pending.current = false; if (mounted.current) setBusy(false) }
    })()
  }
  function load(workspace = false) { perform('diff', { workspace }, setView) }
  const kind = file.origin === 'workspace' ? view?.kind ?? file.kind : file.kind
  const open = openFile && (undone ? kind !== 'add' : kind !== 'delete') ? (line: number) => perform('open', { line }, async value => {
    if (await openFile(value.path, value.line) === false) throw new Error('OPEN')
  }) : undefined
  return <details onToggle={event => {
    if (event.currentTarget.open) { if (!view) load() }
    else if (selected === file.id) select(null)
  }}>
    <summary>
      <span className="rr-note">{kindLabel(kind, zh)}</span>
      <span className="rr-path" dir="ltr">{file.from && `${file.from} → `}{file.path}</span>
      {undone ? <span className="rr-note">{zh ? '已撤销' : 'Undone'}</span> : reviewed && <span className="rr-add" aria-label={zh ? '已审查' : 'Reviewed'}>✓</span>}
      <Counts {...file}/>
    </summary>
    <div className="rr-body" aria-busy={busy}>
      <div className="rr-tools">
        {open && <button type="button" disabled={busy} onClick={() => open(1)}>{zh ? '在工作区打开' : 'Open in workspace'}</button>}
        {file.workspace && file.origin !== 'workspace' && <button type="button" disabled={busy || !!preview} onClick={() => load(!view?.workspace)}>
          {view?.workspace ? zh ? '查看 Codex 差异' : 'Codex diff' : zh ? '查看 DSH 差异' : 'DSH diff'}</button>}
        {!undone && <label><input type="checkbox" disabled={busy || !!preview} checked={reviewed} onChange={() => perform('review', {reviewed: !reviewed}, value => setReviewed(value.reviewed))}/>{zh ? '已审查' : 'Reviewed'}</label>}
        {file.canUndo && !preview && !undone && <button type="button" disabled={busy} onClick={() => {
          select(file.id); perform('preview', {}, setTicket)
        }}>{zh ? '预览撤销' : 'Preview undo'}</button>}
      </div>
      {busy && <div role="status" className="rr-note">{zh ? '正在核对…' : 'Checking…'}</div>}
      {error && <div role="alert">{error}</div>}
      {preview ? <div className="rr-confirm">
        <strong>{zh ? '撤销预览 · ' : 'Undo preview · '}{preview.path}</strong>
        <div>{kind === 'add' ? zh ? '将删除这个新增文件。' : 'This will remove the added file.' : kind === 'delete' ? zh ? '将重新创建已删除的文件。' : 'This will recreate the deleted file.' : zh ? '仅恢复此文件在本次编辑前的内容。' : 'Restore only this file’s contents before this edit.'}</div>
        <Diff view={preview} zh={zh}/>
        <label><input type="checkbox" checked={confirmed} disabled={busy} onChange={e => setConfirmed(e.target.checked)}/>
          {zh ? '已核对反向差异，确认没有其他程序在写入此文件。' : 'I checked this reverse diff and no other program is writing to the file.'}</label>
        <div className="rr-tools">
          <button type="button" disabled={busy} onClick={() => select(null)}>{zh ? '取消' : 'Cancel'}</button>
          <button type="button" className="rr-del" disabled={busy || !confirmed} onClick={() => {
            select(null); perform('undo', { token:preview.token, confirm:true }, () => { setUndone(true); setReviewed(true) })
          }}>{zh ? '确认撤销此文件' : 'Confirm undo for this file'}</button>
        </div>
      </div> : <>
        {view?.workspace && <div className="rr-note">{zh ? 'DSH 工作区快照可能包含你的同期编辑。' : 'DSH workspace snapshots may include your own edits.'}</div>}
        {file.series && !view?.workspace && <div className="rr-note">{zh ? '按编辑顺序显示，行数为累计值。' : 'Edits in order; counts are cumulative.'}</div>}
        {undone && <div role="status" className="rr-note">{zh ? '已撤销。下方保留本轮原始差异。' : 'Undone. Original turn diff retained below.'}</div>}
        {view && <Diff view={view} zh={zh} open={undone ? undefined : open}
          annotate={annotate && (hunk=>annotate(`${file.path} · ${view.workspace?'DSH':'Codex'} ${hunk}`))}/>}
        {!view && !busy && error && <button type="button" onClick={() => load()}>{zh ? '重试差异' : 'Retry diff'}</button>}
        {!undone && !file.canUndo && !data?.active && <div className="rr-note">{file.conflict
          ? zh ? '文件或权限可能已变化，撤销已锁定。' : 'File or permission may have changed. Undo locked.'
          : zh ? '仅审查：没有可验证的独立编辑或写入权限。' : 'Review only: no verified isolated edit or write permission.'}</div>}
      </>}
    </div>
  </details>
}
export function TurnReview(props: Props) {
  const {data, zh} = props
  const [selected, select] = React.useState<string | null>(null)
  if (!data?.files?.length) return <div role="status">{data?.partial
    ? zh ? '本轮变更超出工作区范围或无法解析，暂无可审查的文件。' : 'Changes are outside this workspace or could not be parsed. No files to review.'
    : zh ? '本轮尚无可展示的文件变更。' : 'No file changes to show for this turn.'}</div>
  return <section className="roy-review" aria-label={zh ? '本轮文件审查' : 'Review this turn'}>
    <style>{style}</style>
    <div className="rr-tools"><strong>{zh ? `本轮 ${data.total} 个文件` : `${data.total} ${data.total === 1 ? 'file' : 'files'} this turn`}</strong>
      <Counts {...data}/><span className="rr-note">{zh ? '点击新行号定位' : 'Select a new line number to open it'}</span></div>
    {data.partial && <div className="rr-note">{zh ? '仅显示范围内可解析的变更，统计可能不完整。' : 'Only supported workspace changes are shown. Counts may be incomplete.'}</div>}
    {data.files.map(file => <FileReview {...props} file={file} key={`${props.sessionId}:${data.turnId}:${file.id}`} selected={selected} select={select}/>)}
  </section>
}
