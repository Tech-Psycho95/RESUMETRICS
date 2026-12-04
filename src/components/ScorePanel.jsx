import { useState } from 'react'
import ScoreRing, { scoreColour } from './charts/ScoreRing.jsx'
import { biggestGains } from '../utils/resumeReport.js'
import '../ats-score.css'

const VERDICT = { pass: 'Yes', fail: 'No', unverified: 'Not fully checked' }

function Gain({ item, showPart = true }) {
  return <li>
    <b>+{item.points}</b>
    <span>{showPart && <em>{item.part}. </em>}{item.why}{item.line && <q>{item.line}</q>}</span>
  </li>
}

function Readability({ readability }) {
  const failed = readability.checks.filter(item => item.status === 'fail')
  const unchecked = readability.checks.filter(item => item.status === 'unchecked' && item.level === 'required')
  return <div className="score-readable">
    <h4>Can software read it? <span className={`score-verdict is-${readability.verdict}`}>{VERDICT[readability.verdict]}</span></h4>
    {failed.length > 0 && <ul>{failed.map(item => <li key={item.id}><b>{item.label}</b>{item.level === 'advice' && <small> (advice)</small>}<span>{item.detail}</span></li>)}</ul>}
    {unchecked.length > 0 && <p className="score-note">Not checked: {unchecked.map(item => item.label.toLowerCase()).join(', ')}.</p>}
    {!failed.length && !unchecked.length && <p className="score-note">Text, layout, contact details and headings all passed.</p>}
  </div>
}

/**
 * How strong a resume is, out of 100, and whether software can read it. report: undefined while it is being worked
 * out, null when the file was not read in full. before: an earlier report to compare with.
 */
export default function ScorePanel({ report, before = null, title = 'Resume strength' }) {
  const [all, setAll] = useState(false)
  if (report === undefined) return <section className="ats-panel" aria-label={title}><h3 className="score-title">{title}</h3><p className="score-note" role="status">Scoring your resume…</p></section>
  if (!report) return <section className="ats-panel" aria-label={title}><h3 className="score-title">{title}</h3><p className="score-note">Not scored: this file was not read completely.</p></section>
  const { strength, readability } = report
  const change = before ? strength.score - before.strength.score : null
  // Only a limit that is actually holding the score down is worth saying.
  const limit = strength.caps.find(item => strength.score >= item.max)
  const gains = biggestGains(strength)
  return <section className="ats-panel" aria-label={title}>
    <div className="ats-panel-top">
      <ScoreRing score={strength.score} size={116} stroke={11} label="" suffix="" runId={strength.score} />
      <div className="ats-panel-text">
        <h3 className="score-title">{title}</h3>
        <p><b>{strength.band.label}</b> · {strength.score} out of 100</p>
        {before && <p className={`ats-change ${change > 0 ? 'is-up' : change < 0 ? 'is-down' : ''}`}><span>{before.strength.score}</span> → <b>{strength.score}</b>{change > 0 ? ` (+${change})` : change < 0 ? ` (${change})` : ' (no change)'} since you uploaded it</p>}
        {limit && <p className="score-limit">Held at {limit.max}: {limit.why}</p>}
      </div>
    </div>
    <ul className="score-parts" aria-label="Where the points are">{strength.parts.map(part => <li key={part.id}>
      <span>{part.label}</span>
      <i aria-hidden="true"><b style={{ width: `${part.points / part.max * 100}%`, background: scoreColour(part.points / part.max * 100) }} /></i>
      <strong>{part.points}/{part.max}</strong>
    </li>)}</ul>
    {gains.length > 0 && <div className="score-gains">
      <h4>{all ? 'Every lost point' : 'What would raise it most'}</h4>
      {all
        ? strength.parts.filter(part => part.lost.length).map(part => <div key={part.id}><h5>{part.label}</h5><ul>{part.lost.map((item, index) => <Gain key={index} item={item} showPart={false} />)}</ul></div>)
        : <ul>{gains.map((item, index) => <Gain key={index} item={item} />)}</ul>}
      <button type="button" className="ats-toggle" aria-expanded={all} onClick={() => setAll(value => !value)}>{all ? 'Show the biggest only' : 'Show every lost point'}</button>
    </div>}
    <Readability readability={readability} />
    <p className="score-note">Worked out by code, not AI{strength.spellingChecked ? '' : ', without a spelling check this time'}. It cannot tell whether a figure is true. For fit to a job, use Job tailoring.</p>
  </section>
}
