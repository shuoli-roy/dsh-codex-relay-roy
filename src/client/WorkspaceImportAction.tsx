import { useId, useSyncExternalStore, type ReactNode } from 'react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { LegacyStyles } from './LegacyStyles.tsx'
import { workspaceImportUpdatedAtDate } from './workspace-import-ui-policy.mjs'
import { MAX_IMPORT_SELECTION, type WorkspaceImportController, type Candidate, type Summary, type Progress, type ImportResult } from './workspace-import-controller.ts'
import css from './WorkspaceImportAction.module.css.classes.json'
import card from './CodexCard.module.css.classes.json'

type Props = { controller: WorkspaceImportController; t: PropsLocale<'relay.codex'>['t'] }

export function WorkspaceImportPanel({ controller, t }: Props): ReactNode {
  const view = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot)
  const { target, scope, phase, selected, result, importBusy } = view
  const id = useId()
  const tooMany = selected.size > MAX_IMPORT_SELECTION
  const retry = phase === 'error' || (phase === 'complete' && result && result.failed > 0)
  return <section className={card.legacySection} aria-label={t('importTitle')}>
    <LegacyStyles name="WorkspaceImportAction" />
    <h3 className={card.sectionTitle}>{t('importTitle')}</h3>
    <p className={card.hint}>{t('importDescription')}</p>
    {view.catalog !== 'ready' ? <p className={card.hint} role="status">{t(view.catalog === 'error' ? 'importCatalogError' : 'importCatalogLoading')}</p> : target ? <div className={card.field}>
      <label className={card.label} htmlFor={id}>{t('importWorkspaceLabel')}</label>
      <select className={card.select} id={id} value={target.workspaceId} disabled={importBusy}
        aria-describedby={`${id}-path`} onChange={event => controller.choose(event.currentTarget.value)}>
        {view.workspaces.map(w => <option key={w.workspaceId} value={w.workspaceId}>{w.title}</option>)}
      </select>
      <code id={`${id}-path`} className={css.workspacePath}>{target.path}</code>
    </div> : <p className={card.hint} role="status">{t('importNoWorkspace')}</p>}
    {view.catalog === 'ready' && !view.enabled && target && <p className={card.hint} role="status">{t('importWaitRuntime')}</p>}
    {phase === 'scanning' && <p className={card.hint} role="status">{t('importScanning')}</p>}
    {phase === 'summary' && view.summary && <SummaryView summary={view.summary} candidates={view.candidates}
      selectedIds={selected} onSelectionChange={ids => controller.select(scope, ids)} t={t} />}
    {tooMany && <p className={card.error} role="alert">{t('importSelectionLimit', { limit: MAX_IMPORT_SELECTION })}</p>}
    {phase === 'importing' && view.progress && <ProgressView progress={view.progress} t={t} />}
    {importBusy && phase !== 'importing' && <p className={card.hint} role="status">{t('importPreviousBusy')}</p>}
    {phase === 'complete' && result && <ResultView result={result} t={t} />}
    {view.refreshFailed && <p className={card.error} role="alert">{t('importRefreshFailed')}</p>}
    {phase === 'error' && <p className={card.error} role="alert">{view.error || t('importFailed')}</p>}
    <div className={card.footer}>
      <button type="button" className={phase === 'summary' ? card.discard : card.save}
        disabled={!target || !view.enabled || phase === 'scanning' || importBusy} onClick={() => void controller.scan(scope)}>
        {t(retry ? 'importRescanAction' : 'importScanAction')}
      </button>
      {phase === 'summary' && view.candidates.length > 0 && <button type="button" className={card.save}
        disabled={!view.enabled || !view.writable || importBusy || selected.size === 0 || tooMany}
        onClick={() => void controller.importSelected(scope)}>{t('importSelectedAction')}</button>}
    </div>
  </section>
}

function SummaryView({
  summary,
  candidates,
  selectedIds,
  onSelectionChange,
  t,
}: {
  summary: Summary
  candidates: readonly Candidate[]
  selectedIds: ReadonlySet<string>
  onSelectionChange: (selected: ReadonlySet<string>) => void
  t: Props['t']
}): ReactNode {
  const select = (id: string, checked: boolean): void => {
    const next = new Set(selectedIds)
    if (checked) next.add(id)
    else next.delete(id)
    onSelectionChange(next)
  }
  return (
    <div className={css.summary}>
      <p className={card.hint} role="status">{t('importScanReady', { count: candidates.length })}</p>
      <dl className={css.metrics}>
        <Metric label={t('importFound')} value={summary.found} />
        <Metric label={t('importExisting')} value={summary.existing} />
        <Metric label={t('importRecoverable')} value={summary.recoverable} />
        <Metric label={t('importReady')} value={summary.ready} accent />
      </dl>
      {candidates.length === 0 ? (
        <p className={css.message}>{t('importEmpty')}</p>
      ) : (
        <>
          <div className={css.selectionToolbar}>
            <span>{t('importSelected')}: {selectedIds.size} / {candidates.length}</span>
            <div>
              <button type="button" onClick={() => onSelectionChange(new Set(candidates.map(candidate => candidate.id)))}>
                {t('importSelectAll')}
              </button>
              <button type="button" onClick={() => onSelectionChange(new Set())}>
                {t('importClearSelection')}
              </button>
            </div>
          </div>
          <ul className={css.candidates} aria-label={t('importCandidates')}>
            {candidates.map(candidate => (
              <li key={candidate.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={selectedIds.has(candidate.id)}
                    onChange={event => select(candidate.id, event.currentTarget.checked)}
                  />
                  <span className={css.candidateBody}>
                    <span className={css.candidateHeading}>
                      <strong>{candidate.title}</strong>
                      <span>{candidate.status === 'recoverable' ? t('importStatusRecoverable') : t('importStatusReady')}</span>
                    </span>
                    <code>{candidate.id}</code>
                    <span title={candidate.cwd}>{candidate.cwd}</span>
                    <time dateTime={dateTimeValue(candidate.updatedAt)}>{formatUpdatedAt(candidate.updatedAt)}</time>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

function ProgressView({ progress, t }: { progress: Progress; t: Props['t'] }): ReactNode {
  const maximum = Math.max(1, progress.total)
  return (
    <div className={css.progress}>
      <div className={css.progressCopy}>
        <strong>{t('importImporting')}</strong>
        <span>{progress.completed} / {progress.total}</span>
      </div>
      <progress value={progress.completed} max={maximum} aria-label={t('importImporting')} />
    </div>
  )
}

function ResultView({ result, t }: { result: ImportResult; t: Props['t'] }): ReactNode {
  return (
    <div>
      <p role="status" className={result.failed > 0 ? css.partial : css.success}>
        {result.failed > 0 ? t('importPartial') : t('importComplete')}
      </p>
      <dl className={css.metrics}>
        <Metric label={t('importImported')} value={result.imported} accent />
        <Metric label={t('importExisting')} value={result.existing} />
        <Metric label={t('importFailures')} value={result.failed} danger={result.failed > 0} />
      </dl>
      {result.failures.length > 0 && (
        <ul className={css.failures} aria-label={t('importFailures')}>
          {result.failures.map(failure => (
            <li key={failure.thread}>
              <code>{failure.thread}</code>
              <span>{failure.message}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Metric({
  label, value, accent = false, danger = false,
}: { label: string; value: number; accent?: boolean; danger?: boolean }): ReactNode {
  return (
    <div className={css.metric}>
      <dt>{label}</dt>
      <dd className={danger ? css.dangerValue : accent ? css.accentValue : undefined}>{value}</dd>
    </div>
  )
}

function dateTimeValue(value: Candidate['updatedAt']): string | undefined {
  const date = workspaceImportUpdatedAtDate(value)
  return date?.toISOString()
}

function formatUpdatedAt(value: Candidate['updatedAt']): string {
  const date = workspaceImportUpdatedAtDate(value)
  return date === null ? '-' : new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}
