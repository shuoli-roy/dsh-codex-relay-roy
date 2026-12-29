import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ChevronLeft, ChevronRight, FileText, FolderOpen, Minus, Plus, X, ZoomIn } from 'lucide-react'
import type { Context } from '@deepseek-ai/cordis'
import type { ImageAttachmentRef } from '@deepseek-ai/dsh-attachment'
import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client'
import type { FileActions } from '@deepseek-ai/dsh-client-ui-file-actions/client'
import type { PropsRenderFactories } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-api-session-controller/remote'
import { en, zh, type MediaKey } from './media-locales.ts'
import { isRelayResult, mediaDefinition, mediaNode, type MediaBlock, type MediaTurn } from './relay-media-node.tsx'

const namespace = 'relay.codex.media'
const channel = '/relay-codex-media'
const tool = 'relay_codex_media'
declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap { 'relay.codex.media': MediaKey }
}

type Translate = (key: MediaKey) => string
type MediaProps = Pick<ToolCallViewProps, 'sessionId' | 'openFile' | 'loadImage'> & Partial<PropsRenderFactories> & {
  t: Translate
  mediaCall(method: 'restored' | 'cached' | 'retry', payload: object, signal: AbortSignal): Promise<unknown>
  mediaFiles?: FileActions
  revealMedia?: (path: string) => Promise<boolean>
}

export function installRelayMedia(ctx: Context): void {
  ctx.effect(() => ctx.locale.register(namespace, { zh, en }), 'relay-codex: media labels')
  const events = ctx.get('uiConversation')?.events
  // Share the read lane across mounted turns; historical galleries can mount
  // together, but cached previews are large and the Host bounds concurrency.
  let cacheLane = Promise.resolve()
  const mediaCall: MediaProps['mediaCall'] = (method, payload, signal) => {
    const request = () => { signal.throwIfAborted(); return ctx.connection.rpc.call(channel, method, payload, signal) }
    if (method !== 'cached') return request()
    const result = cacheLane.then(request)
    cacheLane = result.then(() => {}, () => {})
    return result
  }
  const inject = () => {
    // DSH 0.2.3-alpha.3 moved native desktop file actions out of the `session`
    // Remote namespace: reveal now calls `desktopFiles.open`. Keep the old
    // session method as a fallback only when a 0.2 host is running.
    const remote = ctx.get('remote') as {
      desktopFiles?: { open?: (request: { path: string; action: 'reveal' }) => Promise<{ ok: boolean }> }
      session?: { openWorkspacePath?: (request: { path: string; action: 'reveal' }) => Promise<{ ok: boolean }> }
    } | undefined
    const revealMedia = remote?.desktopFiles?.open === undefined
      ? remote?.session?.openWorkspacePath === undefined
        ? undefined
        : async (path: string) => (await remote!.session!.openWorkspacePath!({ path, action: 'reveal' })).ok
      : async (path: string) => (await remote!.desktopFiles!.open!({ path, action: 'reveal' })).ok
    return {
      mediaCall,
      mediaFiles: ctx.get('fileActions'),
      revealMedia,
      turnMedia: !!events,
    }
  }
  // A completed tool lives inside the folded process. On current clients the
  // gallery belongs to an independent Turn node; legacy clients use the card.
  if (events) {
    events.register(mediaDefinition)
    ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
      name: 'conversation.chat.node', key: mediaNode, locale: namespace, inject,
    }, RelayMediaTurn))
  }
  ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({
    name: 'tool.call.toolview', key: tool, locale: namespace, inject,
  }, RelayMedia))
}

const reasons = ['MISSING', 'OUTSIDE', 'INVALID_PATH', 'ACCESS', 'UNSUPPORTED', 'TOO_LARGE', 'INVALID_DATA', 'REJECTED', 'UNAVAILABLE'] as const
type Reason = typeof reasons[number]
const reasonOf = (value: unknown): Reason => reasons.find(code => code === value) ?? 'UNAVAILABLE'
type Item = {
  slot: string, kind: 'file' | 'image', name: string, path?: string, description?: string, bytes?: number,
  image?: ImageAttachmentRef, preview?: string, reason?: Reason, token?: string, restored?: boolean,
}
type Picture = Item & { image: ImageAttachmentRef }
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const positive = (value: unknown) => Number.isSafeInteger(value) && Number(value) > 0
function isImage(value: unknown): value is ImageAttachmentRef {
  if (!record(value) || typeof value.attachmentId !== 'string' || !value.attachmentId
    || typeof value.mediaType !== 'string' || !/^image\/(png|jpeg|gif|webp)$/.test(value.mediaType)
    || !positive(value.bytes) || !positive(value.width) || !positive(value.height)
    || (value.name !== undefined && typeof value.name !== 'string')) return false
  const original = value.originalDimensions
  return original === undefined || (record(original) && positive(original.width) && positive(original.height))
}

// Never derive a path from an attachment id, call argument, description or model text.
function hostPath(path: unknown): string | undefined {
  if (typeof path !== 'string' || path.length > 32767) return
  const root = /^(?:[a-z]:\\|\\\\wsl(?:\.localhost|\$)\\[^\\/:*?"<>|\x00-\x1f]+\\)/i.exec(path)
  if (!root || path.slice(root[0].length).split('\\').some(part => !part || /[ .]$|[/:*?"<>|\x00-\x1f]|^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(part))) return
  return path
}

function item(entry: unknown, slot: string, image?: unknown): Item {
  if (!record(entry) || (entry.kind !== 'image' && entry.kind !== 'file') || typeof entry.name !== 'string') {
    return { slot, name: '', kind: 'file', reason: 'UNAVAILABLE' }
  }
  const row: Item = { slot, kind: entry.kind, name: entry.name.slice(0, 512),
    description: typeof entry.description === 'string' ? entry.description.slice(0, 2000) : undefined,
    bytes: typeof entry.bytes === 'number' && Number.isSafeInteger(entry.bytes) && entry.bytes >= 0 ? entry.bytes : undefined }
  if (entry.reason !== undefined) {
    const token = typeof entry.retry === 'string' && /^(?:[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}|legacy:\d{1,12}:\d{1,7})$/.test(entry.retry) ? entry.retry : undefined
    return { ...row, reason: reasonOf(entry.reason), token }
  }
  const path = hostPath(entry.path)
  if (entry.kind === 'file') return path ? { ...row, path } : { ...row, reason: 'INVALID_PATH' }
  return isImage(image) ? { ...row, path, image } : { ...row, reason: 'UNAVAILABLE' }
}

function mediaItems(block: MediaBlock): Item[] {
  const meta = record(block.meta) && block.meta.relayMedia
  if (!record(meta) || meta.v !== 1 || !Array.isArray(meta.entries)) return []
  // Preserve ordinal positions even for invalid historical references; a later filename
  // must not silently become associated with the wrong picture.
  const images = Array.isArray(block.content) ? block.content.filter(p => record(p) && p.type === 'image') : []
  return meta.entries.map((entry, index) => item(entry, `${block.callId}:${index}`,
    Number.isSafeInteger(entry?.index) ? images[entry.index]?.attachment : undefined))
}

function recovered(original: Item, reply: unknown): Item {
  const failure = (reason: unknown) => ({ ...original, reason: reasonOf(reason) })
  if (!record(reply) || reply.ok !== true || !record(reply.value)) return failure(record(reply) && reply.reason)
  const { entry, image, preview } = reply.value
  const result = item(entry, original.slot, image)
  if (result.reason || result.kind !== original.kind) return failure(result.reason)
  // Only an authenticated response can supply a temporary preview. Never use
  // arbitrary URLs, or replay inline bytes/URLs out of persisted tool metadata.
  if (preview !== undefined) {
    if (!result.image || typeof preview !== 'string' || !preview.startsWith(`data:${result.image.mediaType};base64,`)
      || !/^[A-Za-z0-9+/]+=*$/u.test(preview.slice(preview.indexOf(',') + 1))) return failure('INVALID_DATA')
    result.preview = preview
  }
  return { ...result, restored: true }
}

function useRepairs(initial: Item[], { sessionId, mediaCall }: MediaProps) {
  const [changes, setChanges] = useState<Record<string, Item>>({})
  const [pending, setPending] = useState<Set<string>>(() => new Set())
  const attempts = useRef(new Map<string, AbortController>())
  const checked = useRef(new Set<string>())
  const reads = useRef<AbortController | undefined>(undefined)
  const update = (row: Item) => setChanges(previous => ({ ...previous, [row.slot]: row }))
  useEffect(() => {
    const requests = attempts.current
    const controller = reads.current = new AbortController()
    checked.current.clear()
    return () => { controller.abort(); for (const request of requests.values()) request.abort() }
  }, [])
  useEffect(() => {
    if (!sessionId) return
    const { signal } = reads.current!
    const unchecked = new Map<string, Item>()
    for (const row of initial) {
      if (!row.token || checked.current.has(row.token)) continue
      checked.current.add(row.token)
      unchecked.set(row.token, row)
    }
    const all = [...unchecked.keys()]
    async function readCache(tokens: string[]) {
      const reply = await mediaCall('restored', { sessionId, tokens }, signal)
      if (!record(reply) || reply.ok !== true || !record(reply.value) || !Array.isArray(reply.value.tokens)) return
      const hits = new Set(reply.value.tokens)
      for (const token of tokens) {
        if (signal.aborted) return
        const row = unchecked.get(token)!
        if (!hits.has(token) || attempts.current.has(row.slot)) continue
        try {
          const result = recovered(row, await mediaCall('cached', { sessionId, token }, signal))
          if (!signal.aborted && result.restored && !attempts.current.has(row.slot)) update(result)
        } catch { /* Missing cache: preserve the original reason and manual retry. */ }
      }
    }
    if (all.length) void (async () => {
      for (let i = 0; i < all.length && !signal.aborted; i += 128) await readCache(all.slice(i, i + 128)).catch(() => {})
    })()
  }, [initial, sessionId, mediaCall])

  async function retry(row: Item) {
    if (!sessionId || !row.token || pending.has(row.slot)) return
    // A manual decision always wins against an outstanding cache read.
    const request = new AbortController()
    attempts.current.set(row.slot, request)
    setPending(current => new Set(current).add(row.slot))
    try {
      const reply = await mediaCall('retry', { sessionId, token: row.token }, request.signal)
      if (!request.signal.aborted) update(recovered(row, reply))
    } catch {
      if (!request.signal.aborted) update({ ...row, reason: 'UNAVAILABLE' })
    } finally {
      if (!request.signal.aborted) setPending(current => { const next = new Set(current); next.delete(row.slot); return next })
    }
  }
  return { rows: initial.map(row => changes[row.slot] ?? row), retry, pending, changes }
}

function facts(row: Item, t: Translate) {
  const img = row.image, original = img?.originalDimensions, bytes = img?.bytes ?? row.bytes
  return [img && `${img.width} × ${img.height}`, original && `${t('original')} ${original.width} × ${original.height}`,
    bytes === undefined ? '' : bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${(bytes / 1024).toFixed(1)} KiB` : `${(bytes / 1048576).toFixed(1)} MiB`]
    .filter(Boolean).join(' · ')
}

function source(row: Picture, load: MediaProps['loadImage']) {
  return row.preview ?? load.peek?.(row.image) ?? load(row.image)
}

function Actions({ row, owner }: { row: Item, owner: MediaProps }) {
  const { t, mediaFiles, revealMedia, openFile } = owner
  const [status, setStatus] = useState<MediaKey | null>(null)
  const busy = status === 'busy'
  async function run(action: 'copy' | 'save' | 'reveal' | 'open') {
    if (busy) return
    setStatus('busy')
    try {
      if (action === 'open' && row.path) { openFile(row.path); setStatus(null); return }
      if (action === 'reveal' && row.path) { setStatus(await revealMedia?.(row.path) ? 'revealed' : 'actionFailed'); return }
      if (!row.image || !mediaFiles) throw Error()
      const { mediaType } = row.image
      const suffix = mediaType === 'image/jpeg' ? 'jpg' : mediaType.slice(6)
      const name = mediaType === 'image/jpeg' && /\.jpe?g$/i.test(row.name) ? row.name
        : `${row.name.replace(/\.[^.]+$/, '') || 'image'}.${suffix}`
      const url = source(row as Picture, owner.loadImage)
      // For an already visible thumbnail keep the copy inside the click gesture.
      const file = { url: typeof url === 'string' ? url : await url, name, mediaType }
      if (action === 'copy') { await mediaFiles.copyImage(file); setStatus('copied'); return }
      const result = await mediaFiles.save(file, mediaFiles.canSaveAs ? 'saveAs' : 'download')
      setStatus(result.status === 'cancelled' ? null : result.status)
    } catch { setStatus('actionFailed') }
  }
  return <>
    {row.path ? <button className="roy-media-btn roy-media-name" title={row.path} type="button" disabled={busy}
      aria-label={`${t('open')}: ${row.name}`} onClick={() => void run('open')}>{row.name || row.path}</button>
      : <span className="roy-media-name" title={row.name}>{row.name || t(row.kind)}</span>}
    <span>{facts(row, t)}</span>
    {row.image && mediaFiles && <>
      <button className="roy-media-btn" type="button" disabled={busy} onClick={() => void run('save')}>{t(mediaFiles.canSaveAs ? 'save' : 'download')}</button>
      <button className="roy-media-btn" type="button" disabled={busy} onClick={() => void run('copy')}>{t('copy')}</button>
    </>}
    {row.path && revealMedia && <button className="roy-media-btn" type="button" title={t('reveal')} aria-label={`${t('reveal')}: ${row.name}`}
      disabled={busy} onClick={() => void run('reveal')}><FolderOpen size={16} /></button>}
    {status && <span role={status === 'actionFailed' ? 'alert' : 'status'}>{t(status)}</span>}
  </>
}

function Slide({ row, owner, scale }: { row: Picture, owner: MediaProps, scale: number }) {
  const [url, setUrl] = useState<string | null>()
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    setUrl(undefined)
    Promise.resolve().then(() => source(row, owner.loadImage)).then(
      src => { if (active) setUrl(src) }, () => { if (active) setUrl(null) })
    return () => { active = false }
  }, [row, owner.loadImage, attempt])
  if (url === null) return <div role="alert">{owner.t('loadFailed')} <button type="button" className="roy-media-btn"
    onClick={() => setAttempt(n => n + 1)}>{owner.t('retry')}</button></div>
  if (!url) return <span role="status">{owner.t('loading')}</span>
  return <img src={url} draggable={false} alt={row.name || owner.t('image')} onError={() => setUrl(null)}
    style={{ width: `${scale}%`, height: `${scale}%`, maxWidth: 'none', maxHeight: 'none', objectFit: 'contain', display: 'block', margin: 'auto' }} />
}

const clamp = (n: number) => Math.max(50, Math.min(400, n))

// The stock thumbnail opens the stock lightbox. Its public Factory has no
// current-index or zoom API, so the separate collection control stays local.
function Viewer({ owner, pictures, selected, select }: {
  owner: MediaProps, pictures: Picture[], selected: Picture, select: (slot: string | null) => void,
}) {
  const { t } = owner
  const dialog = useRef<HTMLDialogElement>(null)
  const [scale, setScale] = useState(100)
  const index = pictures.indexOf(selected)
  const change = (delta: number) => { setScale(100); select(pictures[(index + delta + pictures.length) % pictures.length].slot) }
  const zoom = (delta: number) => setScale(n => clamp(n + delta))
  const close = () => select(null)
  const pane = useRef<HTMLDivElement>(null)
  const previous = useRef(100)
  const pointers = useRef(new Map<number, { x: number, y: number }>())
  useLayoutEffect(() => {
    const el = pane.current!
    const ratio = scale / Math.max(100, previous.current)
    // Keep the current center in view rather than jumping to the upper left.
    el.scrollLeft = Math.max(0, (el.scrollLeft + el.clientWidth / 2) * ratio - el.clientWidth / 2)
    el.scrollTop = Math.max(0, (el.scrollTop + el.clientHeight / 2) * ratio - el.clientHeight / 2)
    previous.current = scale
  }, [scale])
  useEffect(() => {
    const el = pane.current!
    const wheel = (event: WheelEvent) => {
      event.preventDefault(); event.stopPropagation()
      if (event.deltaY) setScale(n => clamp(n - Math.sign(event.deltaY) * 10))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => { el.removeEventListener('wheel', wheel); pointers.current.clear() }
  }, [selected.slot])
  function down(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || (event.target as Element).closest('button')) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const from = pointers.current.get(event.pointerId)
    if (!from) return
    const to = { x: event.clientX, y: event.clientY }
    pointers.current.set(event.pointerId, to)
    if (pointers.current.size === 1) {
      event.currentTarget.scrollLeft += from.x - to.x
      event.currentTarget.scrollTop += from.y - to.y
    } else if (pointers.current.size === 2) {
      const other = [...pointers.current.values()].find(point => point !== to)!
      const distance = Math.hypot(other.x - from.x, other.y - from.y)
      const next = Math.hypot(other.x - to.x, other.y - to.y)
      if (distance > 0) setScale(n => clamp(Math.round(n * next / distance)))
    }
  }
  const release = (event: PointerEvent) => { pointers.current.delete(event.pointerId) }
  useEffect(() => {
    const el = dialog.current!
    if (typeof el.showModal === 'function') el.showModal()
    else el.open = true
    return () => el.close?.()
  }, [])
  function onKey(event: KeyboardEvent) {
    if (event.ctrlKey || event.altKey || event.metaKey) return
    switch (event.key) {
      case 'Escape': close(); break
      case 'ArrowLeft': change(-1); break
      case 'ArrowRight': change(1); break
      case '+': case '=': zoom(25); break
      case '-': zoom(-25); break
      case '0': setScale(100); break
      default: return
    }
    event.preventDefault(); event.stopPropagation()
  }
  return <dialog className="roy-media-dialog" ref={dialog} onKeyDown={onKey} aria-label={t('browse')}
    onCancel={close} onClick={event => { if (event.target === event.currentTarget) close() }}>
    <div className="roy-media-row">
      {pictures.length > 1 && <>
        <button type="button" className="roy-media-btn" aria-label={t('previous')} onClick={() => change(-1)}><ChevronLeft size={18} /></button>
        <span aria-live="polite">{index + 1} / {pictures.length}</span>
        <button type="button" className="roy-media-btn" aria-label={t('next')} onClick={() => change(1)}><ChevronRight size={18} /></button>
      </>}
      <button type="button" className="roy-media-btn" aria-label={t('zoomOut')} disabled={scale <= 50} onClick={() => zoom(-25)}><Minus size={16} /></button>
      <button type="button" className="roy-media-btn" title={t('fit')} onClick={() => setScale(100)}>{scale}%</button>
      <button type="button" className="roy-media-btn" aria-label={t('zoomIn')} disabled={scale >= 400} onClick={() => zoom(25)}><Plus size={16} /></button>
      <small>{t('shortcuts')}</small>
      <button type="button" className="roy-media-btn" style={{ marginInlineStart: 'auto' }} aria-label={t('close')} onClick={close}><X size={18} /></button>
    </div>
    <div key={selected.slot} ref={pane} className="roy-media-slide" style={{ cursor: scale > 100 ? 'grab' : 'auto' }}
      onPointerDown={down} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
      <Slide owner={owner} row={selected} scale={scale} />
    </div>
    <div className="roy-media-row"><Actions key={selected.slot} owner={owner} row={selected} /></div>
  </dialog>
}

function RelayMediaTurn(props: MediaProps & { node: { id: string, data: MediaTurn } }) {
  return <Results key={JSON.stringify([props.sessionId, props.node.id])} {...props} blocks={props.node.data.blocks} />
}

function RelayMedia(props: MediaProps & ToolCallViewProps & { turnMedia: boolean }) {
  if (props.toolName !== tool) return null
  if (props.phase !== 'result') return <span role="status">{props.t('loading')}</span>
  if (props.turnMedia && isRelayResult(props.callId, props.block.meta)) {
    return <span>{props.t('attachments')} · {mediaItems(props.block).length}</span>
  }
  return <Results key={JSON.stringify([props.sessionId, props.callId])} {...props} blocks={[props.block]} />
}

function Results(owner: MediaProps & MediaTurn) {
  const { t, blocks, loadImage, renderFactorySlot } = owner
  const initial = useMemo(() => blocks.flatMap(mediaItems), [blocks])
  const { rows, retry, pending, changes } = useRepairs(initial, owner)
  const [view, select] = useState<string | null>(null)
  const pictures = rows.filter((row): row is Picture => !!row.image)
  const selected = pictures.find(row => row.slot === view)
  const [expanded, setExpanded] = useState(false)
  const shown = expanded ? rows : rows.slice(0, 4)
  const failures = rows.filter(row => row.reason).length
  if (!rows.length) return <span role="status">{t('unavailable')}</span>
  return <section className="roy-relay-media">
    <style>{styles}</style>
    {(pictures.length > 0 || rows.length > 4) && <div className="roy-media-row">
      {pictures.length > 0 && <button className="roy-media-btn" type="button" title={t('shortcuts')} onClick={() => select(pictures[0].slot)}>
        <ZoomIn size={16} />{t('browse')} · {pictures.length}</button>}
      {rows.length > 4 && <button type="button" className="roy-media-btn" aria-expanded={expanded}
        onClick={() => setExpanded(value => !value)}>{t(expanded ? 'collapse' : 'expand')} · {rows.length}</button>}
      {rows.length > 4 && failures > 0 && <span>{t('failed')} · {failures}</span>}
    </div>}
    {pictures.length > 0 && <div className="roy-media-gallery" data-many={pictures.length > 4}>
      {renderFactorySlot?.('conversation.images.content', { align: 'start', loadImage,
        images: (expanded ? pictures : pictures.slice(0, 4)).map(({ image, name, preview }) => preview
          ? { preview: { url: preview, name, width: image.width, height: image.height } }
          : { attachment: image, label: name }) })}
    </div>}
    {shown.map(row => <div key={row.slot}>
      {row.reason ? <div className="roy-media-row">
        <span className="roy-media-name" title={row.name}>{row.name || t(row.kind)}</span>
        <details><summary>{t(row.reason)}</summary>{t(`detail${row.reason}`)} <code>{row.reason}</code></details>
        {row.token && owner.sessionId && <button type="button" className="roy-media-btn" disabled={pending.has(row.slot)}
          aria-label={`${t('retry')}: ${row.name}`} onClick={() => void retry(row)}>{t(pending.has(row.slot) ? 'retrying' : 'retry')}</button>}
        {changes[row.slot] && !pending.has(row.slot) && <span role="alert">{t('retryFailed')}</span>}
      </div> : <div className="roy-media-row">
        {row.image ? <button className="roy-media-btn" type="button" title={t('zoom')} aria-label={`${t('zoom')}: ${row.name}`}
          onClick={() => select(row.slot)}><ZoomIn size={16} /></button> : <FileText size={16} />}
        <Actions row={row} owner={owner} />
        {row.restored && <span role="status">{t('restored')}</span>}
      </div>}
      {row.description && <div>{row.description}</div>}
    </div>)}
    {selected && <Viewer owner={owner} pictures={pictures} selected={selected} select={select} />}
  </section>
}

const styles = `
.roy-relay-media{display:grid;grid-template-columns:minmax(0,1fr);gap:6px;min-width:0;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:1.5;overflow-wrap:anywhere}
.roy-relay-media .roy-media-row{display:flex;align-items:center;gap:4px 8px;flex-wrap:wrap;min-width:0}
.roy-relay-media .roy-media-btn{display:inline-flex;align-items:center;gap:6px;justify-content:center;min-height:30px;padding:4px 7px;background:none;color:var(--dsw-alias-label-primary);border:0;border-radius:8px;font:inherit;cursor:pointer}
.roy-relay-media .roy-media-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.roy-relay-media .roy-media-btn:disabled{opacity:.55;cursor:default}
.roy-relay-media :is(.roy-media-btn,summary):focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.roy-relay-media .roy-media-name{display:block;min-width:0;max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;text-align:left}
.roy-relay-media button.roy-media-name{color:var(--dsw-alias-brand-primary)}
.roy-relay-media summary{cursor:pointer}
.roy-relay-media :is(summary,[role=alert]){color:var(--dsw-alias-state-error-primary)}
.roy-relay-media .roy-media-dialog[open]{display:grid;grid-template-rows:auto minmax(0,1fr) auto;grid-template-columns:minmax(0,1fr);gap:8px;width:94vw;height:92dvh;padding:12px;margin:auto;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);border-radius:16px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary)}
.roy-relay-media .roy-media-dialog::backdrop{background:color-mix(in srgb,var(--dsw-alias-label-primary) 40%,transparent)}
.roy-relay-media .roy-media-gallery[data-many=true]{max-height:150px;overflow:auto;padding:3px}
.roy-relay-media .roy-media-slide{overflow:auto;overscroll-behavior:contain;touch-action:none;user-select:none;border-radius:10px;background:var(--dsw-alias-bg-layer-2)}
`
