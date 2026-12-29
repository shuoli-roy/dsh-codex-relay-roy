import type { CodexCardState } from './codex-card-controller.ts'
import { resolveImportWorkspace } from './workspace-import-client.mjs'

// DSH 0.4 WorkspaceView keeps `path` as the main directory of the workspace's
// default environment; `defaultEnvironmentId` is optional for these consumers.
export interface Workspace { workspaceId: string; title: string; path: string; sessionIds: readonly string[]; defaultEnvironmentId?: string }
type WorkspaceList = { items: readonly Workspace[]; recentWorkspaceId?: string; state?: string; phase?: string }
interface Source<T> { getSnapshot(): T; subscribe(listener: () => void): () => void }
export interface Summary { found: number; existing: number; recoverable: number; ready: number }
export interface Candidate { id: string; title: string; cwd: string; updatedAt: number | string | null; status: 'ready' | 'recoverable' }
export interface ImportResult { found: number; imported: number; existing: number; failed: number; failures: readonly { thread: string; message: string }[] }
export interface Progress extends ImportResult { completed: number; total: number }
interface Sources {
  workspaces: Source<WorkspaceList>
  sessions: Source<{ current?: string }>
  runtime: Source<CodexCardState>
  scan(cwd: string): Promise<{ workspace: { path: string }; summary: Summary; candidates: readonly Candidate[] }>
  run(cwd: string, ids: readonly string[], progress: (update: Progress) => void): Promise<ImportResult>
  refresh(): Promise<void>
}
type Phase = 'idle' | 'scanning' | 'summary' | 'importing' | 'complete' | 'error'
export const MAX_IMPORT_SELECTION = 100 // Host optionalThreadIds limit, never omit the explicit list.
const blank = () => ({ phase: 'idle' as Phase, summary: null as Summary | null, candidates: [] as readonly Candidate[],
  selected: new Set<string>() as ReadonlySet<string>, progress: null as Progress | null, result: null as ImportResult | null,
  error: '', refreshFailed: false })

/** Owned by the settings registration, not a mounted tab. Only scan() and importSelected()
 * perform requests. Source updates merely invalidate stale evidence; an already dispatched
 * import keeps its single-flight lock until it settles, even after the card is closed. */
export class WorkspaceImportController {
  private state = { ...blank(), workspaces: [] as readonly Workspace[], target: null as Workspace | null,
    scope: '', catalog: 'loading' as 'loading' | 'error' | 'ready', enabled: false, writable: false, importBusy: false }
  private chosenId: string | null = null
  private generation = 0
  private disposed = false
  private upgrades = new Set<object>()
  private listeners = new Set<() => void>()
  private readonly off: (() => void)[]

  constructor(private readonly src: Sources) {
    this.sync()
    this.off = [src.workspaces, src.sessions, src.runtime].map(source => source.subscribe(() => this.sync()))
  }
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener) } }
  getSnapshot = () => this.state
  isImportBusy = () => this.state.importBusy
  private publish(patch: Partial<typeof this.state>) {
    if (this.disposed) return
    this.state = { ...this.state, ...patch }
    for (const fn of this.listeners) fn()
  }
  private sync() {
    if (this.disposed) return
    const list = this.src.workspaces.getSnapshot(), runtime = this.src.runtime.getSnapshot()
    const catalog = list.state === 'error' ? 'error' : list.state === 'loading' || list.phase === 'pending' ? 'loading' : 'ready'
    const chosen = list.items.find(w => w.workspaceId === this.chosenId)
    if (!chosen && catalog === 'ready') this.chosenId = null
    const target: Workspace | null = chosen ?? resolveImportWorkspace(list, this.src.sessions.getSnapshot()) ?? list.items[0] ?? null
    const enabled = !!(catalog === 'ready' && runtime.available && runtime.runtimeApplied && !runtime.dirty && !runtime.profileActiveChanging &&
      !runtime.loginPending && !runtime.saving && !runtime.profilesSaving && !runtime.cliSaving && !runtime.network?.saving && !this.upgrades.size)
    const scope = JSON.stringify([target?.workspaceId, target?.path, runtime.activeProfileId, runtime.runtimeIdentity,
      runtime.wslDistribution, runtime.wslCodexExecutable, runtime.wslCodexHome, runtime.wslDefaultCwd, catalog, enabled, runtime.writable])
    const changed = scope !== this.state.scope
    if (changed) this.generation++
    if (changed || target !== this.state.target || list.items !== this.state.workspaces) {
      this.publish({ ...(changed ? blank() : {}), workspaces: list.items, target, scope, catalog, enabled, writable: runtime.writable })
    }
  }
  setUpgradeBusy(busy: boolean, owner: object) {
    if (busy) this.upgrades.add(owner); else this.upgrades.delete(owner)
    this.sync()
  }
  choose(id: string) {
    if (this.disposed || this.state.importBusy || !this.src.workspaces.getSnapshot().items.some(w => w.workspaceId === id)) return
    this.chosenId = id
    this.sync()
  }
  select(scope: string, selected: ReadonlySet<string>) {
    this.sync()
    if (this.disposed || this.state.scope !== scope || this.state.phase !== 'summary') return
    this.publish({ selected: new Set(this.state.candidates.filter(c => selected.has(c.id)).map(c => c.id)) })
  }
  private current(generation: number) {
    this.sync()
    return !this.disposed && generation === this.generation
  }
  async scan(scope: string) {
    this.sync()
    const { target, enabled, phase, importBusy } = this.state
    if (this.disposed || !target?.path || scope !== this.state.scope || !enabled || importBusy || phase === 'scanning') return
    this.chosenId = target.workspaceId
    const generation = ++this.generation
    this.publish({ ...blank(), phase: 'scanning' })
    try {
      const { workspace, summary, candidates } = await this.src.scan(target.path)
      if (!this.current(generation)) return
      if (workspace?.path !== target.path || !summary || !Array.isArray(candidates) ||
        candidates.some(c => !c || typeof c.id !== 'string' || !c.id.trim() || !['ready', 'recoverable'].includes(c.status)) ||
        new Set(candidates.map(c => c.id)).size !== candidates.length) throw Error('Invalid Codex scan response')
      this.publish({ phase: 'summary', summary, candidates, selected: new Set(candidates.slice(0, MAX_IMPORT_SELECTION).map(c => c.id)) })
    } catch (error) {
      if (this.current(generation)) this.publish({ phase: 'error', error: messageOf(error) })
    }
  }
  async importSelected(scope: string) {
    this.sync()
    const { target, phase, enabled, writable, candidates, selected, importBusy } = this.state
    const ids = candidates.filter(c => selected.has(c.id)).map(c => c.id)
    if (this.disposed || !target?.path || scope !== this.state.scope || !enabled || !writable || importBusy || phase !== 'summary' ||
      !ids.length || ids.length > MAX_IMPORT_SELECTION) return
    const generation = ++this.generation
    this.publish({ phase: 'importing', importBusy: true, error: '', progress: {
      completed: 0, total: ids.length, found: ids.length, imported: 0, existing: 0, failed: 0, failures: [],
    } })
    try {
      const result = await this.src.run(target.path, ids, progress => {
        if (this.current(generation)) this.publish({ progress })
      })
      if (!this.current(generation)) return
      let refreshFailed = false
      try { await this.src.refresh() } catch { refreshFailed = true }
      if (this.current(generation)) this.publish({ phase: 'complete', result, refreshFailed })
    } catch (error) {
      if (this.current(generation)) this.publish({ phase: 'error', error: messageOf(error) })
    } finally { this.publish({ importBusy: false }) }
  }
  dispose() {
    this.disposed = true
    this.generation++
    for (const off of this.off) off()
    this.listeners.clear()
  }
}
function messageOf(error: unknown): string { return error instanceof Error ? error.message : String(error) }
