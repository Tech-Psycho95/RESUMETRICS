import { useCallback, useEffect, useRef, useState } from 'react'
import { addApplyCheck, answerApplyCheck, listApplyChecks } from '../utils/userApi.js'
import { PLATFORM_NAMES } from '../../shared/jobMatch.js'
import './apply-check.css'

// "Did you apply?" Opening a posting with an Apply button is remembered on the account (server/db/jobStore.js), so
// the app can ask once the person is back: on the Jobs page when they return to the tab, and on the dashboard after
// they sign in again (on any device). "Yes" puts the job in My applications as Applied; "No" stops asking;
// "Not yet" asks again next visit. Jobs already applied for are never asked about.

const daysAgo = iso => {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000)
  return !Number.isFinite(days) || days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`
}

/**
 * enabled: the account has the job tracker (Pro). onApplied(savedJob): a "Yes" saved it as Applied.
 * Returns { checks (to ask about now), record(key, job), answer(check, 'applied' | 'later' | 'no'), busy, error }.
 */
export function useApplyChecks({ enabled, onApplied } = {}) {
  const [checks, setChecks] = useState([])
  const [away, setAway] = useState(false)               // an Apply link was just opened: wait until they're back
  const [later, setLater] = useState(() => new Set())   // "Not yet" on this visit
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const saving = useRef(new Map())                      // key -> the request remembering it, so an answer waits for it
  const appliedRef = useRef(onApplied)
  appliedRef.current = onApplied

  useEffect(() => {
    if (!enabled) return undefined
    let cancelled = false
    listApplyChecks().then(list => { if (!cancelled) setChecks(list) }).catch(() => {})
    return () => { cancelled = true }
  }, [enabled])

  // Back on this tab after opening a posting in another one: now ask.
  useEffect(() => {
    if (!away) return undefined
    const back = () => { if (document.visibilityState === 'visible') setAway(false) }
    window.addEventListener('focus', back)
    document.addEventListener('visibilitychange', back)
    return () => {
      window.removeEventListener('focus', back)
      document.removeEventListener('visibilitychange', back)
    }
  }, [away])

  const record = useCallback((key, job) => {
    if (!enabled || !key || !job?.url) return
    setAway(true)
    setChecks(current => [{ key, job, openedAt: new Date().toISOString() }, ...current.filter(check => check.key !== key)])
    setLater(current => { const next = new Set(current); next.delete(key); return next })
    const request = addApplyCheck(key, job)
      .then(check => { if (!check) setChecks(current => current.filter(item => item.key !== key)) })
      .catch(() => {})
      .finally(() => saving.current.delete(key))
    saving.current.set(key, request)
  }, [enabled])

  const answer = useCallback(async (check, value) => {
    if (value === 'later') { setLater(current => new Set(current).add(check.key)); return }
    setBusy(true)
    setError('')
    try {
      await saving.current.get(check.key)
      const saved = await answerApplyCheck(check.key, value)
      setChecks(current => current.filter(item => item.key !== check.key))
      if (saved) appliedRef.current?.(saved)
    } catch (failure) {
      // Already answered elsewhere (another tab or device): just drop it here.
      if (failure?.code === 'not_found' || failure?.status === 404) setChecks(current => current.filter(item => item.key !== check.key))
      else setError(failure?.message || 'Your answer could not be saved. Try again.')
    } finally {
      setBusy(false)
    }
  }, [])

  return { checks: away ? [] : checks.filter(check => !later.has(check.key)), record, answer, busy, error }
}

/** The question for the newest posting still to ask about, as a card in the corner of the page. */
export function ApplyCheckCard({ checks, onAnswer, busy = false, error = '' }) {
  const check = checks[0]
  if (!check) return null
  const { job } = check
  const board = PLATFORM_NAMES[job.platform] ?? 'the job board'
  return <aside className="apply-check" role="region" aria-labelledby="apply-check-title" aria-live="polite">
    <p className="apply-check-eyebrow">
      <span>You opened this job {daysAgo(check.openedAt)}</span>
      {checks.length > 1 && <span>1 of {checks.length}</span>}
    </p>
    <div className="apply-check-head">
      {job.logo ? <img src={job.logo} alt="" width="36" height="36" /> : <span className="apply-check-initial" aria-hidden="true">{(job.company || job.title || '?').trim()[0]}</span>}
      <h3 id="apply-check-title">Did you apply to <b>{job.title}</b>{job.company ? <> at <b>{job.company}</b></> : null}?</h3>
    </div>
    <p className="apply-check-sub">On {board}. Yes adds it to My applications as Applied.</p>
    <div className="apply-check-actions">
      <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => onAnswer(check, 'applied')}>Yes, I applied</button>
      <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => onAnswer(check, 'later')}>Not yet</button>
      <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => onAnswer(check, 'no')}>No</button>
    </div>
    {error && <p className="apply-check-error" role="alert">{error}</p>}
  </aside>
}
