// The Checks list above NIMBUS's tools: free, no AI, updates as the person types (shared/resumeChecks.js).
import { useState } from 'react'

const SHOWN = 4

/**
 * checks: [{ id, title, detail, operations?, tool?, show? }].
 * onFix(check) applies its operations; onTool(featureId) opens a tool; onShow(path) scrolls to the text.
 */
export default function ChecksList({ checks = [], busy = false, onFix, onTool, onShow }) {
  const [all, setAll] = useState(false)
  if (!checks.length) return <p className="nimbus-checks-clear">No problems found.</p>
  const shown = all ? checks : checks.slice(0, SHOWN)
  const action = check => check.operations ? ['Fix', () => onFix(check)] : check.tool ? ['Open', () => onTool(check.tool)] : check.show ? ['Show', () => onShow(check.show)] : null
  return <section className="nimbus-checks" aria-label="Checks">
    <h3>Checks <span>{checks.length}</span></h3>
    <ul>
      {shown.map(check => {
        const next = action(check)
        return <li key={check.id}>
          <div>
            {check.show
              ? <button type="button" className="nimbus-check-title" onClick={() => onShow(check.show)}>{check.title}</button>
              : <span className="nimbus-check-title">{check.title}</span>}
            {check.detail && <small>{check.detail}</small>}
          </div>
          {next && <button type="button" className="nimbus-check-go" disabled={busy} onClick={next[1]}>{next[0]}</button>}
        </li>
      })}
    </ul>
    {checks.length > SHOWN && <button type="button" className="nimbus-link" onClick={() => setAll(value => !value)}>{all ? 'Show fewer' : `Show all ${checks.length}`}</button>}
  </section>
}
