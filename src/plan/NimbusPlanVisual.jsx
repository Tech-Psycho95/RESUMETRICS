import { useEffect, useState } from 'react'
import { getNimbusUsage, listResumes } from '../utils/userApi.js'

// How many NIMBUS AI edits each of the person's resumes has used.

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
    <h2 id="plan-nimbus-title">Your NIMBUS AI edits</h2>
    <div className="plan-nimbus-grid">
      <figure className="plan-viz">
        <figcaption><span>{usage.limit ? `${usage.limit} per resume on your plan; a cover letter shares its resume’s count` : 'Per resume, on your plan'}</span></figcaption>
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
