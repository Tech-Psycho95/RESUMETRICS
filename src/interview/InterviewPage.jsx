// Mock interview (Career tools): pick a resume and a job, Nimbus asks questions written for them, each answer is
// scored out of 10 with a better one, and a report follows.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import BloubAIIcon from '../components/BloubAIIcon.jsx'
import { listResumes, listSavedJobs } from '../utils/userApi.js'
import { CRITERIA } from '../../shared/interviewScore.js'
import { ROUNDS } from '../../shared/interviewPlan.js'
import { useSpokenText } from './useSpokenText.js'
import { isMuted, setMuted, unlockSound } from './typingSound.js'
import * as api from './api.js'
import './interview.css'

const STAGES = { study: 'Studying your resume and the job…', draft: 'Writing questions for you…', redraft: 'Replacing the weak ones…' }
const faceFor = total => (total >= 8 ? 'happy' : total >= 6 ? 'smiling' : total >= 4 ? 'confused' : 'sad')
const dateOf = stamp => new Date(stamp).toLocaleDateString([], { day: 'numeric', month: 'short' })
const sleep = seconds => new Promise(resolve => window.setTimeout(resolve, seconds * 1000))

function Choice({ label, value, onChange, options }) {
  return <fieldset className="iv-choice">
    <legend>{label}</legend>
    <div>{options.map(option => <button key={option.id} type="button" aria-pressed={value === option.id} className={value === option.id ? 'is-active' : ''} disabled={option.disabled} title={option.title} onClick={() => onChange(option.id)}>{option.label}</button>)}</div>
  </fieldset>
}

function Setup({ info, resumes, jobs, onStart, onOpen, onDelete, busy, error }) {
  const navigate = useNavigate()
  const [form, setForm] = useState({ resumeId: '', jobTitle: '', company: '', jobText: '', round: 'mixed', length: 'quick', toughness: 'neutral', feedbackAtEnd: false })
  const set = patch => setForm(current => ({ ...current, ...patch }))
  const resumeId = form.resumeId || resumes?.[0]?.id || ''
  const left = info ? Math.max(0, info.limit - info.used) : null
  const ready = resumeId && (form.jobTitle.trim() || form.jobText.trim()) && left !== 0

  const submit = event => { event.preventDefault(); if (ready && !busy) onStart({ ...form, resumeId }) }
  if (resumes && !resumes.length) return <div className="iv-card iv-empty">
    <p>A mock interview is built from your resume. Make one first.</p>
    <button type="button" className="btn btn-primary" onClick={() => navigate('/workspace')}>Create a resume</button>
  </div>

  return <>
    <form className="iv-card iv-setup" onSubmit={submit}>
      <label className="iv-field"><span>Resume</span>
        <select value={resumeId} onChange={event => set({ resumeId: event.target.value })} disabled={!resumes}>
          {!resumes && <option value="">Loading…</option>}
          {resumes?.map(resume => <option key={resume.id} value={resume.id}>{resume.name}</option>)}
        </select>
      </label>
      {jobs.length > 0 && <label className="iv-field"><span>From your job tracker</span>
        <select value="" onChange={event => { const job = jobs[Number(event.target.value)]; if (job) set({ jobTitle: job.title ?? '', company: job.company ?? '' }) }}>
          <option value="">Pick a saved job…</option>
          {jobs.map((job, index) => <option key={job.key} value={index}>{job.title}{job.company ? ` · ${job.company}` : ''}</option>)}
        </select>
      </label>}
      <div className="iv-row">
        <label className="iv-field"><span>Role</span><input value={form.jobTitle} maxLength={100} onChange={event => set({ jobTitle: event.target.value })} placeholder="e.g. ICU Staff Nurse" /></label>
        <label className="iv-field"><span>Company</span><input value={form.company} maxLength={100} onChange={event => set({ company: event.target.value })} placeholder="e.g. Sunrise Hospital" /></label>
      </div>
      <label className="iv-field"><span>Job post (makes the questions much sharper)</span>
        <textarea rows={5} maxLength={6000} value={form.jobText} onChange={event => set({ jobText: event.target.value })} placeholder="Paste what the employer wrote" />
      </label>
      <Choice label="Round" value={form.round} onChange={round => set({ round })} options={Object.entries(ROUNDS).map(([id, round]) => ({ id, label: round.label }))} />
      <Choice label="Length" value={form.length} onChange={length => set({ length })} options={[{ id: 'quick', label: 'Quick, 5 questions' }, { id: 'full', label: 'Full, 10 questions', disabled: info && !info.pro, title: info && !info.pro ? 'Part of Pro' : undefined }]} />
      <Choice label="Interviewer" value={form.toughness} onChange={toughness => set({ toughness })} options={[{ id: 'friendly', label: 'Friendly' }, { id: 'neutral', label: 'Neutral' }, { id: 'tough', label: 'Tough' }]} />
      <label className="iv-check"><input type="checkbox" checked={form.feedbackAtEnd} onChange={event => set({ feedbackAtEnd: event.target.checked })} /><span>Show scores only at the end, like a real interview</span></label>
      {error && <p className="iv-error" role="alert">{error}</p>}
      <div className="iv-start">
        <button type="submit" className="btn btn-primary" disabled={!ready || busy}>{busy ? 'Starting…' : 'Start interview'}</button>
        {left !== null && <span>{left} of {info.limit} left this month</span>}
      </div>
    </form>

    {info?.sessions.length > 0 && <section className="iv-card iv-history" aria-label="Earlier interviews">
      <h2>Earlier interviews</h2>
      <ul>{info.sessions.map(session => <li key={session.id}>
        <button type="button" className="iv-history-open" onClick={() => onOpen(session.id)}>
          <b>{session.jobTitle || 'Interview'}{session.company ? ` · ${session.company}` : ''}</b>
          <span>{dateOf(session.createdAt)} · {session.status === 'done' ? (session.average === null ? 'not scored' : `${session.average} out of 10`) : session.status === 'failed' ? 'did not start' : 'not finished'}</span>
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onDelete(session.id)} aria-label={`Delete the ${session.jobTitle || 'interview'} session`}>Delete</button>
      </li>)}</ul>
    </section>}
  </>
}

function Feedback({ turn, notes }) {
  const { result, attempts } = turn
  if (!result.scored) return <div className="iv-feedback"><p><b>Not scored.</b> The marks could not be backed by your own words this time. {result.delivery?.note}</p></div>
  const previous = attempts?.length > 1 ? attempts.at(-2) : null
  return <div className="iv-feedback">
    <p className="iv-total"><b>{result.total}</b><span>/10</span>{previous !== null && previous !== undefined && <small>last try {previous}</small>}</p>
    <ul className="iv-marks">{CRITERIA.map(criterion => {
      const mark = result.scores[criterion.id]
      return <li key={criterion.id}>
        <span className="iv-mark-name">{criterion.label}</span>
        <span className={`iv-pips is-${mark.score}`} aria-label={`${mark.score} of 2`}><i /><i /></span>
        <small>{mark.quote ? `“${mark.quote}”` : mark.note || 'Nothing in your answer showed this.'}</small>
      </li>
    })}</ul>
    {result.worked && <p><b>What worked:</b> {result.worked}</p>}
    {result.improve && <p><b>To improve:</b> {result.improve}</p>}
    {result.better && <div className="iv-better"><h3>A better answer</h3><p>{result.better}</p><small>Say only what is true{result.better.includes('[') ? ', and fill the [blanks] with what really happened' : ''}.</small></div>}
    {notes?.strongAnswer && <p className="iv-note"><b>What they were looking for:</b> {notes.strongAnswer}</p>}
  </div>
}

function Report({ session, onNew }) {
  const { report } = session
  return <div className="iv-card iv-report">
    <div className="iv-face"><BloubAIIcon expression={report.average >= 6 ? 'happy' : 'smiling'} /></div>
    <h2>{report.average === null ? 'No answers were scored' : <>{report.average}<span> / 10</span></>}</h2>
    <p className="iv-sub">{report.scored} of {report.answered} answers scored. This is practice, not a prediction of the real interview.</p>
    {report.criteria.length > 0 && <ul className="iv-bars">{report.criteria.map(item => <li key={item.id}><span>{item.label}</span><i><b style={{ width: `${item.average * 50}%` }} /></i><em>{item.average}/2</em></li>)}</ul>}
    {report.practise.length > 0 && <div><h3>Practise next</h3><ul className="iv-practise">{report.practise.map(item => <li key={item.label}><b>{item.label}.</b> {item.advice}</li>)}</ul></div>}
    <div className="iv-turns">{session.turns.map(turn => <details key={turn.index}>
      <summary><span>{turn.question}</span><b>{turn.result.scored ? `${turn.result.total}/10` : '–'}</b></summary>
      <p className="iv-answer">{turn.answer}</p>
      <Feedback turn={turn} />
    </details>)}</div>
    <button type="button" className="btn btn-primary" onClick={onNew}>New interview</button>
  </div>
}

function Question({ session, onSession, onLeave }) {
  const { current, turn } = session
  const [answer, setAnswer] = useState('')
  const [working, setWorking] = useState('')
  const [error, setError] = useState('')
  const [muted, setMute] = useState(isMuted)
  const alive = useRef(true)
  const box = useRef(null)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const spoken = useSpokenText(current.question)
  // A new question starts with an empty box.
  useEffect(() => { setAnswer(''); setError('') }, [session.position])
  useEffect(() => { if (!spoken.speaking && !turn) box.current?.focus() }, [spoken.speaking, Boolean(turn)]) // eslint-disable-line react-hooks/exhaustive-deps

  const advance = async (end = false) => {
    unlockSound()
    setWorking('next')
    try { onSession((await api.nextQuestion(session.id, end)).session) } catch (problem) { setError(problem.message) }
    if (alive.current) setWorking('')
  }
  const send = async event => {
    event.preventDefault()
    if (!answer.trim() || working) return
    unlockSound()
    setError('')
    setWorking('Reading your answer…')
    try {
      for (;;) {
        const reply = await api.answerInterview(session.id, answer.trim())
        if (!alive.current) return
        if (!reply.waitSeconds) {
          if (session.feedbackAtEnd) { onSession((await api.nextQuestion(session.id)).session); break }
          onSession(reply.session)
          break
        }
        setWorking(`The AI is busy. Trying again in ${reply.waitSeconds} s…`)
        await sleep(reply.waitSeconds)
        if (!alive.current) return
        setWorking('Reading your answer…')
      }
    } catch (problem) { if (alive.current) setError(problem.message) }
    if (alive.current) setWorking('')
  }

  const scored = turn?.result
  const face = working ? null : scored ? (scored.scored ? faceFor(scored.total) : 'confused') : spoken.speaking ? 'asking' : 'listening'
  return <div className="iv-card iv-session">
    <header>
      <span>Question {session.position + 1} of {session.total}{current.followUp ? ' · follow-up' : ''}</span>
      <div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setMuted(!muted); setMute(!muted) }} aria-pressed={!muted}>{muted ? 'Sound off' : 'Sound on'}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onLeave}>Leave</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => advance(true)} disabled={Boolean(working)}>End now</button>
      </div>
    </header>
    <div className="iv-face"><BloubAIIcon state={working ? 'thinking' : 'idle'} expression={face} /></div>
    <p className="iv-interviewer">{session.interviewer}</p>
    <p className="iv-question" onClick={spoken.speaking ? spoken.skip : undefined}>
      <span className="sr-only" aria-live="polite">{current.question}</span>
      <span aria-hidden="true">{spoken.text || ' '}</span>
    </p>

    {!turn && <form onSubmit={send}>
      <textarea ref={box} rows={6} maxLength={4000} value={answer} onChange={event => setAnswer(event.target.value)} placeholder="Answer as you would say it" aria-label="Your answer" disabled={Boolean(working)}
        onKeyDown={event => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) send(event) }} />
      <div className="iv-actions">
        <span>{answer.trim() ? `${answer.trim().split(/\s+/).length} words` : 'Ctrl + Enter to send'}</span>
        <button type="submit" className="btn btn-primary" disabled={!answer.trim() || Boolean(working)}>Send answer</button>
      </div>
    </form>}
    {working && working !== 'next' && <p className="iv-working" role="status">{working}</p>}
    {error && <p className="iv-error" role="alert">{error}</p>}

    {turn && <>
      <p className="iv-answer">{turn.answer}</p>
      <Feedback turn={turn} notes={current} />
      <div className="iv-actions">
        {turn.attempts.length < 3 && <button type="button" className="btn btn-secondary" disabled={Boolean(working)} onClick={() => { setAnswer(turn.answer); onSession({ ...session, turn: null }) }}>Try again</button>}
        <button type="button" className="btn btn-primary" disabled={Boolean(working)} onClick={() => advance()}>{session.position + 1 >= session.total ? 'See report' : 'Next question'}</button>
      </div>
    </>}
  </div>
}

export default function InterviewPage() {
  const [info, setInfo] = useState(null)
  const [resumes, setResumes] = useState(null)
  const [jobs, setJobs] = useState([])
  const [session, setSession] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [waiting, setWaiting] = useState(0)
  // Preparing stops when the person leaves it.
  const preparing = useRef('')

  const refresh = useCallback(() => api.getInterviews().then(setInfo, problem => setError(problem.message)), [])
  useEffect(() => {
    refresh()
    listResumes().then(setResumes, () => setResumes([]))
    // The job tracker is Pro; without it there is simply no list.
    listSavedJobs().then(list => setJobs(Array.isArray(list) ? list.slice(0, 30) : []), () => setJobs([]))
    return () => { preparing.current = '' }
  }, [refresh])

  const prepare = useCallback(async id => {
    preparing.current = id
    try {
      for (;;) {
        const reply = await api.prepareInterview(id)
        if (preparing.current !== id) return
        setSession(reply.session)
        if (reply.session.status !== 'preparing') break
        setWaiting(reply.waitSeconds ?? 0)
        if (reply.waitSeconds) await sleep(reply.waitSeconds)
        if (preparing.current !== id) return
        setWaiting(0)
      }
      refresh()
    } catch (problem) { if (preparing.current === id) { setError(problem.message); setSession(null) } }
  }, [refresh])

  const start = async form => {
    unlockSound()
    setBusy(true)
    setError('')
    try {
      const { session: created } = await api.createInterview(form)
      setSession(created)
      prepare(created.id)
    } catch (problem) { setError(problem.message) }
    setBusy(false)
  }
  const open = async id => {
    unlockSound()
    setError('')
    try {
      const { session: found } = await api.getInterview(id)
      setSession(found)
      if (found.status === 'preparing') prepare(found.id)
    } catch (problem) { setError(problem.message) }
  }
  const remove = async id => {
    if (!window.confirm('Delete this interview and its answers? This can’t be undone.')) return
    try { await api.deleteInterview(id); refresh() } catch (problem) { setError(problem.message) }
  }
  const leave = () => { preparing.current = ''; setSession(null); setWaiting(0); refresh() }

  return <div className="iv-page">
    <header className="iv-head">
      <h1>Mock interview</h1>
      {!session && <p>Questions written for your resume and the job, a score out of 10 for each answer, and a better one.</p>}
    </header>

    {!session && <Setup info={info} resumes={resumes} jobs={jobs} onStart={start} onOpen={open} onDelete={remove} busy={busy} error={error} />}

    {session?.status === 'preparing' && <div className="iv-card iv-preparing">
      <div className="iv-face"><BloubAIIcon state="thinking" /></div>
      <p role="status">{STAGES[session.stage] ?? 'Getting ready…'}</p>
      <small>{waiting ? `The AI is busy. Carrying on in about ${waiting} s.` : 'This takes a little while: every question is checked before you see it.'}</small>
      <button type="button" className="btn btn-ghost btn-sm" onClick={leave}>Leave, and finish later</button>
    </div>}

    {session?.status === 'failed' && <div className="iv-card iv-preparing">
      <div className="iv-face"><BloubAIIcon expression="sad" /></div>
      <p role="alert">{session.error}</p>
      <button type="button" className="btn btn-primary" onClick={leave}>Back</button>
    </div>}

    {session?.status === 'ready' && session.current && <Question key={session.id} session={session} onSession={setSession} onLeave={leave} />}
    {session?.status === 'done' && session.report && <Report session={session} onNew={leave} />}
  </div>
}
