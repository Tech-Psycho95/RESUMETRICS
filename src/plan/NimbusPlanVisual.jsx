import { useEffect, useState } from 'react'
import { AI_EDITS_PER_RESUME } from '../../shared/plans.js'
import { LETTER_FEATURES, RESUME_FEATURES } from '../../shared/nimbusFeatures.js'
import { getNimbusUsage, listResumes } from '../utils/userApi.js'

// What each plan gets from NIMBUS (docs/nimbus-features-plan.md), drawn from the same constants the server enforces.
// Colours: the dataviz reference palette's first three categorical slots, validated for this page's light and dark
// surfaces (aqua is under 3:1 on white, so every segment is also named in the legend and the table below).
const ALL = [...RESUME_FEATURES, ...LETTER_FEATURES]
export const FEATURE_GROUPS = [
  { id: 'instant', label: 'Instant (no AI)', count: ALL.filter(feature => feature.engine === 'local').length, free: true },
  { id: 'single', label: 'AI single edits', count: ALL.filter(feature => feature.engine === 'ai' && feature.tier === 'free').length, free: true },
  { id: 'whole', label: 'Whole-document AI', count: ALL.filter(feature => feature.tier === 'pro').length, free: false }
]
const TOTAL = ALL.length
const FREE_TOTAL = FEATURE_GROUPS.filter(group => group.free).reduce((sum, group) => sum + group.count, 0)
const MAX_EDITS = AI_EDITS_PER_RESUME.pro

/** A mark with a hover/focus tooltip. */
const Mark = ({ className, style, tip }) => <span className={className} style={style} tabIndex={0} role="img" aria-label={tip} data-tip={tip} />

export default function NimbusPlanVisual({ signedIn, pro }) {
  const [usage, setUsage] = useState({ status: 'idle', rows: [], limit: null })
  useEffect(() => {
    if (!signedIn) { setUsage({ status: 'signed-out', rows: [], limit: null }); return undefined }
    let live = true
    setUsage(current => ({ ...current, status: 'loading' }))
    Promise.all([getNimbusUsage(), listResumes()])
      .then(([counts, resumes]) => {
        if (!live) return
        const used = new Map((counts.resumes ?? []).map(entry => [entry.resumeId, entry.used]))
        setUsage({ status: 'ready', limit: counts.limit, rows: (resumes ?? []).map(resume => ({ id: resume.id, name: resume.name, used: used.get(resume.id) ?? 0 })) })
      })
      .catch(() => { if (live) setUsage({ status: 'error', rows: [], limit: null }) })
    return () => { live = false }
  }, [signedIn, pro])

  return <section className="plan-nimbus" aria-labelledby="plan-nimbus-title">
    <h2 id="plan-nimbus-title">What you get from NIMBUS</h2>
    <p className="plan-nimbus-intro">Instant features never use AI, so they’re unlimited on every plan. AI features use one AI edit per run, counted per resume (its cover letter shares the count).</p>
    <div className="plan-nimbus-grid">
      <figure className="plan-viz">
        <figcaption><b>AI edits per resume</b><span>One edit = one AI task that changes something</span></figcaption>
        <div className="plan-viz-rows">
          {[['Free', AI_EDITS_PER_RESUME.free], ['Pro', AI_EDITS_PER_RESUME.pro]].map(([plan, value]) => <div key={plan} className="plan-viz-row">
            <span className="plan-viz-label">{plan}</span>
            <span className="plan-viz-track"><Mark className="plan-viz-bar is-series-1" style={{ width: `${(value / MAX_EDITS) * 100}%` }} tip={`${plan}: ${value} AI edits per resume`} /></span>
            <span className="plan-viz-value">{value}</span>
          </div>)}
        </div>
      </figure>

      <figure className="plan-viz">
        <figcaption><b>Features you can use</b><span>{TOTAL} NIMBUS features across resumes and cover letters</span></figcaption>
        <ul className="plan-viz-legend" aria-label="Feature groups">
          {FEATURE_GROUPS.map((group, index) => <li key={group.id}><span className={`plan-viz-swatch is-series-${index + 1}`} aria-hidden="true" />{group.label} <b>{group.count}</b></li>)}
        </ul>
        <div className="plan-viz-rows">
          {[['Free', false], ['Pro', true]].map(([plan, isPro]) => <div key={plan} className="plan-viz-row">
            <span className="plan-viz-label">{plan}</span>
            <span className="plan-viz-track is-stack">
              {FEATURE_GROUPS.filter(group => isPro || group.free).map(group => <Mark key={group.id} className={`plan-viz-segment is-series-${FEATURE_GROUPS.indexOf(group) + 1}`} style={{ width: `${(group.count / TOTAL) * 100}%` }} tip={`${plan}: ${group.count} ${group.label.toLowerCase()}`} />)}
            </span>
            <span className="plan-viz-value">{isPro ? TOTAL : FREE_TOTAL}<small> of {TOTAL}</small></span>
          </div>)}
        </div>
      </figure>

      <figure className="plan-viz">
        <figcaption><b>Your AI edits</b><span>{usage.limit ? `${usage.limit} per resume on your plan` : 'Per resume, on your plan'}</span></figcaption>
        {usage.status === 'signed-out' && <p className="plan-viz-note">Sign in to see how many AI edits each resume has left.</p>}
        {usage.status === 'loading' && <p className="plan-viz-note">Loading…</p>}
        {usage.status === 'error' && <p className="plan-viz-note">Your AI edits couldn’t be loaded right now.</p>}
        {usage.status === 'ready' && !usage.rows.length && <p className="plan-viz-note">No saved resumes yet.</p>}
        {usage.status === 'ready' && usage.rows.length > 0 && <ul className="plan-viz-usage">
          {usage.rows.map(row => {
            const left = Math.max(0, usage.limit - row.used)
            return <li key={row.id}>
              <span className="plan-viz-usage-name" title={row.name}>{row.name}</span>
              <span className="plan-viz-track is-thin"><Mark className={`plan-viz-bar is-series-1${left === 0 ? ' is-full' : ''}`} style={{ width: `${Math.min(100, (row.used / usage.limit) * 100)}%` }} tip={`${row.name}: ${row.used} of ${usage.limit} used, ${left} left`} /></span>
              <span className="plan-viz-value"><b>{row.used}</b><small> of {usage.limit}</small></span>
            </li>
          })}
        </ul>}
      </figure>
    </div>
  </section>
}
