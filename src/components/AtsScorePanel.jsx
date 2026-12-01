import { useState } from 'react'
import ScoreRing, { scoreColour } from './charts/ScoreRing.jsx'
import '../ats-score.css'

const STATUS_MARK = { pass: '✓', fail: '✕', unchecked: '–' }
const STATUS_WORD = { pass: 'Passed', fail: 'Needs work', unchecked: 'Not checked' }

function verdict(scan) {
  if (scan.qualified) return 'ATS-ready. Applicant tracking systems should read this resume cleanly.'
  if (scan.score >= scan.passScore) return `Close. Fix the ${scan.required.failed} required ${scan.required.failed === 1 ? 'rule' : 'rules'} below to be fully ATS-ready.`
  return 'An ATS may misread this resume. The breakdown shows what to fix.'
}

function GroupRow({ group, before }) {
  const [open, setOpen] = useState(false)
  const gain = before?.score != null && group.score != null ? group.score - before.score : null
  return <li className="ats-group">
    <button type="button" className="ats-group-head" aria-expanded={open} onClick={() => setOpen(value => !value)}>
      <span className="ats-group-name"><b>{group.label}</b><small>{group.hint}</small></span>
      <span className="ats-group-bar" aria-hidden="true"><i style={{ width: `${group.score ?? 0}%`, background: scoreColour(group.score ?? 0) }} /></span>
      <span className="ats-group-score" style={{ color: group.score == null ? undefined : scoreColour(group.score) }}>{group.score ?? '–'}{gain ? <em className={gain > 0 ? 'is-up' : 'is-down'}>{gain > 0 ? `+${gain}` : gain}</em> : null}</span>
      <span className="ats-chevron" aria-hidden="true">{open ? '▾' : '▸'}</span>
    </button>
    {open && <ul className="ats-rules">{group.rules.map(rule => <li key={rule.id} className={`ats-rule is-${rule.status}`}>
      <span className="ats-rule-mark" aria-label={STATUS_WORD[rule.status]}>{STATUS_MARK[rule.status]}</span>
      <span><b>{rule.label}</b>{rule.level === 'required' && <small className="ats-required">required</small>}
        {rule.status === 'fail' && <><span className="ats-rule-detail">{rule.detail}</span><span className="ats-rule-fix">Fix: {rule.fix}</span></>}
        {rule.status === 'unchecked' && rule.detail && <span className="ats-rule-detail">{rule.detail}</span>}
      </span>
    </li>)}</ul>}
  </li>
}

/**
 * The ATS score as a ring with a dropdown of sub-scores. With `before`, shows the improvement since that scan.
 * `scan` and `before` come from src/utils/atsScan.js.
 */
export default function AtsScorePanel({ scan, before = null, title = 'ATS score', defaultOpen = false, showBreakdown = true }) {
  const [open, setOpen] = useState(defaultOpen)
  const change = before ? scan.score - before.score : null
  return <section className="ats-panel" aria-label={title}>
    <div className="ats-panel-top">
      <ScoreRing score={scan.score} size={132} stroke={12} label="" runId={scan.score} />
      <div className="ats-panel-text">
        <h3>{title}</h3>
        <p>{verdict(scan)}</p>
        {before && <p className={`ats-change ${change > 0 ? 'is-up' : change < 0 ? 'is-down' : ''}`}>
          <span>{before.score}</span> → <b>{scan.score}</b>
          {change > 0 ? ` (+${change} points better)` : change < 0 ? ` (${change} points lower)` : ' (no change)'}
        </p>}
        <small>{scan.checkedRules} checks · {scan.required.passed} of {scan.required.total} required rules passed · {scan.standard}</small>
      </div>
    </div>
    {showBreakdown && <button type="button" className="ats-toggle" aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? 'Hide score breakdown' : 'Show score breakdown'}<span aria-hidden="true">{open ? ' ▴' : ' ▾'}</span></button>}
    {showBreakdown && open && <ul className="ats-groups">{scan.groups.map(group => <GroupRow key={group.id} group={group} before={before?.groups.find(item => item.id === group.id)} />)}</ul>}
  </section>
}
