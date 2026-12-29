import { useEffect, useRef, useState } from 'react'
import type { SaveProfileError, SaveProfileResult } from './codex-card-controller.ts'
import css from './CodexAccountProfiles.module.css.classes.json'

export type AccountProfile = {
  id: string
  name: string
  wslDistribution: string
  wslCodexExecutable: string
  wslCodexHome: string
  wslDefaultCwd: string
}

type ProfileDraft = Omit<AccountProfile, 'id'> & { id?: string }
type DraftField = keyof Omit<AccountProfile, 'id'>
type ValidationErrors = Partial<Record<DraftField, string>>

export type CodexAccountProfilesProps = {
  profiles: readonly AccountProfile[]
  activeId: string
  /** Runtime acknowledgment, separate from the saved selected id. */
  appliedId?: string
  current: Omit<AccountProfile, 'id' | 'name'>
  disabled: boolean
  writable: boolean
  t: (key: string, params?: Record<string, unknown>) => string
  onSave: (profile: Omit<AccountProfile, 'id'> & { id?: string }, activate: boolean) => Promise<SaveProfileResult>
  onActivate: (id: string) => void
  onRemove: (id: string) => void
  /** Presentation only: keep the owning tab's unsaved indicator truthful. */
  onDirtyChange?: (dirty: boolean) => void
}

const controlCharacters = /[\u0000-\u001f\u007f]/
const saveErrorKeys: Record<SaveProfileError, string> = {
  blocked: 'accountProfilesSaveBlocked',
  invalid: 'accountProfilesSaveInvalid',
  limit: 'accountProfilesSaveLimit',
  'duplicate-name': 'accountProfilesDuplicateName',
  'duplicate-location': 'accountProfilesDuplicateLocation',
  'save-failed': 'accountProfilesSaveFailed',
  disposed: 'accountProfilesSaveDisposed',
}

function normalized(value: string): string {
  return value.trim()
}

function validName(value: string): boolean {
  const name = normalized(value)
  return name.length >= 1 && name.length <= 64 && !controlCharacters.test(value)
}

function validDistribution(value: string): boolean {
  const distribution = normalized(value)
  return distribution.length > 0 && !controlCharacters.test(value)
    && !/[\\/]/.test(value) && !distribution.startsWith('-')
}

function validOptionalLinuxPath(value: string): boolean {
  const path = normalized(value)
  return !controlCharacters.test(value) && !value.includes('\\')
    && (path === '' || (path.startsWith('/') && !path.startsWith('//')))
}

function validRequiredLinuxPath(value: string): boolean {
  return normalized(value).length > 0 && validOptionalLinuxPath(value)
}

function validationErrors(draft: ProfileDraft): ValidationErrors {
  const errors: ValidationErrors = {}
  if (!validName(draft.name)) errors.name = 'accountProfilesInvalidName'
  if (!validDistribution(draft.wslDistribution)) errors.wslDistribution = 'accountProfilesInvalidDistribution'
  if (!validRequiredLinuxPath(draft.wslCodexHome)) errors.wslCodexHome = 'accountProfilesInvalidHome'
  if (!validOptionalLinuxPath(draft.wslCodexExecutable)) errors.wslCodexExecutable = 'accountProfilesInvalidExecutable'
  if (!validOptionalLinuxPath(draft.wslDefaultCwd)) errors.wslDefaultCwd = 'accountProfilesInvalidDefaultCwd'
  return errors
}

function currentDraft(current: CodexAccountProfilesProps['current']): ProfileDraft {
  return { name: '', ...current }
}

function savedDraft(profile: AccountProfile): ProfileDraft {
  return { ...profile }
}

function profileForSave(draft: ProfileDraft): Omit<AccountProfile, 'id'> & { id?: string } {
  return {
    ...(draft.id === undefined ? {} : { id: draft.id }),
    name: normalized(draft.name),
    wslDistribution: normalized(draft.wslDistribution),
    wslCodexExecutable: normalized(draft.wslCodexExecutable),
    wslCodexHome: normalized(draft.wslCodexHome),
    wslDefaultCwd: normalized(draft.wslDefaultCwd),
  }
}

/**
 * Saves named, isolated Linux state domains only. Authentication remains entirely owned by Codex.
 */
export function CodexAccountProfiles({
  profiles, activeId, appliedId = activeId, current, disabled, writable, t, onSave, onActivate, onRemove, onDirtyChange,
}: CodexAccountProfilesProps) {
  const [draft, setDraft] = useState<ProfileDraft | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<SaveProfileError | null>(null)
  // Identity fences both same-tick duplicate submits and responses to canceled/unmounted drafts.
  const saveRequest = useRef<object | null>(null)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const blocked = disabled || !writable
  const editingBlocked = blocked || saving
  const errors = draft === null ? {} : validationErrors(draft)
  const baseline = draft?.id === undefined ? currentDraft(current) : profiles.find(profile => profile.id === draft.id)
  const draftDirty = draft !== null && (!baseline || (Object.keys(draft) as Array<keyof ProfileDraft>).some(key => draft[key] !== baseline[key]))
  useEffect(() => { onDirtyChange?.(draftDirty) }, [onDirtyChange, draftDirty])
  useEffect(() => () => { onDirtyChange?.(false) }, [onDirtyChange])
  useEffect(() => () => { saveRequest.current = null }, [])

  useEffect(() => {
    if (draft?.id !== undefined && !profiles.some(profile => profile.id === draft.id)) {
      saveRequest.current = null
      setSaving(false)
      setSaveError(null)
      setDraft(null)
      setSubmitted(false)
    }
    if (removingId !== null && !profiles.some(profile => profile.id === removingId)) setRemovingId(null)
  }, [draft?.id, profiles, removingId])

  const beginAdd = (): void => {
    if (blocked || saveRequest.current !== null) return
    setDraft(currentDraft(current))
    setSubmitted(false)
    setSaveError(null)
    setRemovingId(null)
  }
  const beginEdit = (profile: AccountProfile): void => {
    if (blocked || saveRequest.current !== null) return
    setDraft(savedDraft(profile))
    setSubmitted(false)
    setSaveError(null)
    setRemovingId(null)
  }
  const cancel = (): void => {
    // Cancel dismisses only the local draft; an accepted ConfigForm write is not undone.
    saveRequest.current = null
    setDraft(null)
    setSubmitted(false)
    setSaving(false)
    setSaveError(null)
  }
  const update = (field: DraftField, value: string): void => {
    if (blocked || saveRequest.current !== null) return
    setSaveError(null)
    setDraft(previous => previous === null ? previous : { ...previous, [field]: value })
  }
  const save = async (): Promise<void> => {
    if (blocked || saveRequest.current !== null || draft === null) return
    setSaveError(null)
    const invalid = validationErrors(draft)
    if (Object.keys(invalid).length > 0) {
      setSubmitted(true)
      return
    }
    const request = {}
    saveRequest.current = request
    setSaving(true)
    let result: SaveProfileResult
    try { result = await onSave(profileForSave(draft), draft.id === activeId) }
    catch { result = { ok: false, error: 'save-failed' } }
    if (saveRequest.current !== request) return
    saveRequest.current = null
    setSaving(false)
    if (result?.ok === true) {
      setDraft(null)
      setSubmitted(false)
    } else setSaveError(result?.error ?? 'save-failed')
  }

  const input = (field: DraftField, key: string, required = false) => {
    if (draft === null) return null
    const error = submitted ? errors[field] : undefined
    const id = `codex-account-profiles-${field}`
    const errorId = `${id}-error`
    return <div className={css.field}>
      <label className={css.label} htmlFor={id}>{t(key)}</label>
      <input id={id} className={css.input} value={draft[field]} disabled={editingBlocked}
        required={required} aria-required={required || undefined} aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined} autoComplete="off"
        onChange={event => update(field, event.target.value)} />
      {error ? <p id={errorId} className={css.error} role="alert">{t(error)}</p> : null}
    </div>
  }

  return <section className={css.section} aria-labelledby="codex-account-profiles-title">
    <div className={css.heading}>
      <div>
        <h3 id="codex-account-profiles-title" className={css.title}>{t('accountProfilesTitle')}</h3>
        <p className={css.description}>{t('accountProfilesDescription')}</p>
      </div>
      <button type="button" className={css.primary} disabled={editingBlocked} onClick={beginAdd}>{t('accountProfilesAdd')}</button>
    </div>

    {!writable ? <p className={css.readOnly} role="status">{t('accountProfilesReadOnly')}</p> : null}

    <section className={css.current} aria-labelledby="codex-account-profiles-current-title">
      <h4 id="codex-account-profiles-current-title" className={css.sectionTitle}>{t('accountProfilesCurrentTitle')}</h4>
      <p className={css.description}>{t('accountProfilesCurrentDescription')}</p>
      {activeId ? <button type="button" className={css.secondary} disabled={editingBlocked || draftDirty}
        onClick={() => onActivate('')}>{t('accountProfilesDefault')}</button> : null}
      <dl className={css.values}>
        <div><dt>{t('accountProfilesDistribution')}</dt><dd>{current.wslDistribution || '—'}</dd></div>
        <div><dt>{t('accountProfilesExecutable')}</dt><dd>{current.wslCodexExecutable || '—'}</dd></div>
        <div><dt>{t('accountProfilesHome')}</dt><dd>{current.wslCodexHome || '—'}</dd></div>
        <div><dt>{t('accountProfilesDefaultCwd')}</dt><dd>{current.wslDefaultCwd || '—'}</dd></div>
      </dl>
    </section>

    <section className={css.saved} aria-labelledby="codex-account-profiles-saved-title">
      <div className={css.savedHeading}>
        <h4 id="codex-account-profiles-saved-title" className={css.sectionTitle}>{t('accountProfilesSavedTitle')}</h4>
        <p className={css.switchWarning}>{t('accountProfilesSwitchWarning')}</p>
      </div>
      {profiles.length === 0 ? <p className={css.empty} role="status">{t('accountProfilesEmpty')}</p> : <ul className={css.list}>
        {profiles.map(profile => {
          const active = profile.id === activeId
          const confirming = removingId === profile.id
          const confirmationId = `codex-account-profiles-remove-${profile.id}`
          return <li key={profile.id} className={css.profile}>
            <div className={css.profileHeading}>
              <span className={css.profileName}>{profile.name}</span>
              {active ? <span className={css.active}>{t(profile.id === appliedId ? 'accountProfilesActive' : 'accountProfilesSelected')}</span> : null}
            </div>
            <dl className={css.profileValues}>
              <div><dt>{t('accountProfilesDistribution')}</dt><dd>{profile.wslDistribution}</dd></div>
              <div><dt>{t('accountProfilesHome')}</dt><dd>{profile.wslCodexHome}</dd></div>
            </dl>
            <div className={css.actions}>
              <button type="button" className={css.secondary} disabled={editingBlocked || active}
                onClick={() => onActivate(profile.id)}>{t('accountProfilesUse')}</button>
              <button type="button" className={css.secondary} disabled={editingBlocked}
                onClick={() => beginEdit(profile)}>{t('accountProfilesEdit')}</button>
              <button type="button" className={css.danger} disabled={editingBlocked} aria-expanded={confirming}
                aria-controls={confirmationId} onClick={() => setRemovingId(confirming ? null : profile.id)}>{t('accountProfilesRemove')}</button>
            </div>
            {confirming ? <div id={confirmationId} className={css.confirmation} role="alertdialog" aria-modal="false"
              aria-label={t('accountProfilesRemoveConfirm')}>
              <p className={css.confirmationTitle}>{t('accountProfilesRemoveConfirm')}</p>
              <p className={css.description}>{t('accountProfilesRemoveDetail')}</p>
              <div className={css.confirmationActions}>
                <button type="button" className={css.secondary} disabled={editingBlocked} onClick={() => setRemovingId(null)}>{t('accountProfilesCancel')}</button>
                <button type="button" className={css.danger} disabled={editingBlocked} onClick={() => {
                  setRemovingId(null)
                  onRemove(profile.id)
                }}>{t('accountProfilesConfirmRemove')}</button>
              </div>
            </div> : null}
          </li>
        })}
      </ul>}
    </section>

    <p className={css.guidance}>{t('accountProfilesGuidance')}</p>

    {draft !== null ? <form noValidate className={css.form} aria-labelledby="codex-account-profiles-form-title" aria-busy={saving || undefined} onSubmit={event => {
      event.preventDefault()
      void save()
    }}>
      <h4 id="codex-account-profiles-form-title" className={css.formTitle}>
        {draft.id === undefined ? t('accountProfilesAddTitle') : t('accountProfilesEditTitle')}
      </h4>
      <div className={css.grid}>
        {input('name', 'accountProfilesName', true)}
        {input('wslDistribution', 'accountProfilesDistribution', true)}
        {input('wslCodexHome', 'accountProfilesHome', true)}
        {input('wslCodexExecutable', 'accountProfilesExecutable')}
        {input('wslDefaultCwd', 'accountProfilesDefaultCwd')}
      </div>
      {saveError !== null ? <p className={css.error} role="alert">{t(saveErrorKeys[saveError])}</p> : null}
      <div className={css.formActions}>
        <button type="button" className={css.secondary} onClick={cancel}>{t('accountProfilesCancel')}</button>
        <button type="submit" className={css.primary} disabled={editingBlocked}>{t(saving ? 'runtimeSaving' : 'accountProfilesSave')}</button>
      </div>
    </form> : null}
  </section>
}
