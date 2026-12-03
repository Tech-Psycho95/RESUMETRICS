import { useEffect, useMemo, useRef, useState } from 'react'
import BloubAIIcon from '../BloubAIIcon.jsx'
import { useTypewriter } from '../../nimbus/useTypewriter.js'
import { taskIsOpen } from '../../nimbus/useNimbusTurns.js'
import { findFont } from '../../editor/fontRegistry.js'
import { answerFromSelection, choicesFor, featureAvailability, isProRun, questionsToAsk } from '../../../shared/nimbusFeatures.js'
import ChecksList from './ChecksList.jsx'
import './nimbus-guide.css'

// Bloub states: idle, curious, exploring, thinking, processing, success, exclaim.
function cloudState({ busy, phase, asking }) {
  if (busy) return phase === 'executing' ? 'processing' : phase === 'contemplating' ? 'thinking' : 'curious'
  if (phase === 'done') return 'success'
  if (phase === 'error') return 'exclaim'
  return asking ? 'exploring' : 'idle'
}

const isRecent = turn => /^a\d+$/.test(turn.id) && Date.now() - Number(turn.id.slice(1)) < 120_000

function TypedText({ text, animate, className }) {
  const typed = useTypewriter(text, animate)
  // Screen readers get the whole message once (the visible text is hidden from them while it types).
  return <p className={className} onClick={typed.done ? undefined : typed.skip}>
    <span className="sr-only">{text}</span>
    <span aria-hidden="true">{typed.text}{!typed.done && <span className="nimbus-caret" />}</span>
  </p>
}

const STEP_MARK = { pending: '', running: '', done: '✓', failed: '!' }
function Steps({ steps }) {
  if (!steps?.length) return null
  const done = steps.filter(step => step.status === 'done').length
  return <ol className="nimbus-steps" aria-label={`Progress: ${done} of ${steps.length} done`}>
    {steps.map(step => <li key={step.id} className={`is-${step.status}`}>
      <span className="nimbus-step-mark" aria-hidden="true">{STEP_MARK[step.status]}</span>
      <span>{step.title}{step.note && <small>{step.note}</small>}</span>
    </li>)}
  </ol>
}

const Arrow = () => <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11M10.5 5.5 15 10l-4.5 4.5" /></svg>
const Check = () => <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 10.5 3.2 3.2L15 6.8" /></svg>
const Lock = () => <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="5" y="9" width="10" height="7.5" rx="1.6" /><path d="M7.5 9V7a2.5 2.5 0 0 1 5 0v2" /></svg>
const Chevron = ({ open }) => <svg viewBox="0 0 20 20" aria-hidden="true"><path d={open ? 'm5 12 5-5 5 5' : 'm5 8 5 5 5-5'} /></svg>
const ITEM_ACTION = { ready: 'Apply', deferred: 'Do it', stale: 'Redo', info: 'Answer', answered: 'Answer again', failed: 'Try again', locked: 'Pro feature' }

function ItemMark({ status }) {
  if (status === 'applying' || status === 'running') return <span className="nimbus-spinner" aria-hidden="true" />
  if (status === 'applied') return <Check />
  if (status === 'locked') return <Lock />
  if (status === 'info' || status === 'answered') return <span aria-hidden="true">?</span>
  if (status === 'failed') return <span aria-hidden="true">!</span>
  return <Arrow />
}

function Item({ turn, item, actions, busy, onUpgrade }) {
  const working = item.status === 'applying' || item.status === 'running'
  const press = () => {
    if (item.status === 'locked') { onUpgrade?.(); return }
    if (item.status === 'failed') { actions.applyItem(turn, { ...item, status: item.instruction ? 'deferred' : 'ready' }); return }
    actions.applyItem(turn, item)
  }
  const preview = on => actions.previewItem?.(turn, on ? item : null)
  return <li className={`nimbus-item is-${item.status}`}>
    <button type="button" className="nimbus-item-go" disabled={working || item.status === 'applied' || (busy && item.status !== 'locked')}
      aria-label={`${ITEM_ACTION[item.status] ?? 'Apply'}: ${item.title}`} title={ITEM_ACTION[item.status]}
      onClick={press} onMouseEnter={() => preview(true)} onMouseLeave={() => preview(false)} onFocus={() => preview(true)} onBlur={() => preview(false)}>
      <ItemMark status={item.status} />
    </button>
    <div className="nimbus-item-body">
      <span className="nimbus-item-title">{item.title}{item.status === 'locked' && <small className="nimbus-pro">PRO</small>}</span>
      {item.why && <span className="nimbus-item-why">{item.why}</span>}
      {item.note && <span className="nimbus-item-note">{item.note}</span>}
    </div>
  </li>
}

function Items({ turn, actions, busy, pro, onUpgrade }) {
  if (!turn.items?.length || !actions) return null
  const ready = turn.items.filter(item => item.status === 'ready' && item.id !== 'fit').length
  return <div className="nimbus-items-wrap">
    <ol className="nimbus-items">{turn.items.map(item => <Item key={item.id} turn={turn} item={item} actions={actions} busy={busy} onUpgrade={onUpgrade} />)}</ol>
    {ready > 1 && <button type="button" className="nimbus-apply-all" disabled={busy} onClick={() => pro ? actions.applyAll(turn) : onUpgrade?.()}>
      {pro ? `Apply all ${ready}` : <>Apply all {ready} <small className="nimbus-pro">PRO</small></>}
    </button>}
  </div>
}

function Options({ turn, actions, busy }) {
  const options = turn.options
  if (!options?.choices?.length || !actions) return null
  return <div className="nimbus-options" role="group" aria-label={options.prompt}>
    {options.prompt && <span className="nimbus-options-prompt">{options.prompt}</span>}
    {options.choices.map((choice, index) => {
      const label = choice.name ?? (choice.fontId ? findFont(choice.fontId)?.name ?? choice.fontId : null) ?? choice.templateName ?? choice.templateId
      return <button key={index} type="button" disabled={busy} className={`nimbus-option${turn.appliedIndex === index ? ' is-applied' : ''}`}
        onMouseEnter={() => actions.previewOption(turn, choice)} onMouseLeave={() => actions.previewOption(turn, null)}
        onFocus={() => actions.previewOption(turn, choice)} onBlur={() => actions.previewOption(turn, null)}
        onClick={() => actions.applyOption(turn, index)}>
        {choice.hex && <span className="nimbus-swatch" style={{ background: choice.hex }} aria-hidden="true" />}
        {choice.heading && <span className="nimbus-swatch is-palette" style={{ background: `linear-gradient(90deg, ${choice.heading} 33%, ${choice.accent} 33% 66%, ${choice.text} 66%)` }} aria-hidden="true" />}
        <span><b>{label}</b>{choice.why && <small>{choice.why}</small>}</span>
      </button>
    })}
  </div>
}

/** The person's answers to a task's questions, as chat bubbles under each question. */
function Answers({ answers }) {
  if (!answers?.length) return null
  return <ol className="nimbus-answers">{answers.map((entry, index) => <li key={index}>
    <span className="nimbus-answers-q">{entry.question}</span>
    <span className="nimbus-msg is-user">{entry.answer}</span>
  </li>)}</ol>
}

const timeOf = stamp => stamp ? new Date(stamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''
const changedSomething = turn => (turn.steps ?? []).some(step => step.status === 'done') || (turn.items ?? []).some(item => item.status === 'applied') || turn.appliedIndex !== undefined
const statusMark = turn => turn.status === 'error' ? '!' : changedSomething(turn) ? '✓' : '–'

/** One task: what was asked, what NIMBUS did, and its suggestions or options. Used live and in the Executed list. */
function TaskBody({ turn, actions, busy, pro, onUpgrade, animate }) {
  const text = turn.question?.text && !turn.answered ? `${turn.intro ? `${turn.intro} ` : ''}${turn.question.text}` : turn.text
  const warning = turn.tone === 'warning' || turn.status === 'error'
  return <>
    <Answers answers={turn.task?.answers} />
    {turn.status === 'thinking' && <p className="nimbus-thinking" role="status"><span className="nimbus-spinner" aria-hidden="true" />{turn.thinking || 'Thinking…'}</p>}
    <Steps steps={turn.steps} />
    {text && <TypedText text={text} animate={animate} className={`nimbus-msg is-nimbus${warning ? ' is-warning' : ''}`} />}
    {turn.upgrade && onUpgrade && <button type="button" className="nimbus-link" onClick={onUpgrade}>See Pro</button>}
    <Items turn={turn} actions={actions} busy={busy} pro={pro} onUpgrade={onUpgrade} />
    <Options turn={turn} actions={actions} busy={busy} />
  </>
}

/** "3 of 5 AI edits left on this resume" with a small ring. */
function Allowance({ allowance, documentNoun }) {
  if (!allowance?.limit) return null
  const left = Math.max(0, allowance.limit - allowance.used)
  const share = Math.min(1, allowance.used / allowance.limit)
  return <p className={`nimbus-allowance${left === 0 ? ' is-empty' : ''}`} title="Instant features don’t use AI edits.">
    <span className="nimbus-allowance-ring" style={{ '--share': share }} aria-hidden="true" />
    <span><b>{left} of {allowance.limit}</b> AI edits left on this {documentNoun === 'letter' ? 'resume and letter' : 'resume'}</span>
  </p>
}

function FeatureCard({ feature, state, onPick }) {
  return <li>
    <button type="button" className={`nimbus-card${state.locked ? ' is-locked' : ''}`} disabled={!state.ok && !state.locked} onClick={() => onPick(feature)} title={state.reason || feature.blurb}>
      <span className="nimbus-card-title">{feature.label}
        {feature.engine === 'local' ? <small className="nimbus-tag is-instant">Instant</small> : state.locked ? <small className="nimbus-pro">PRO</small> : <small className="nimbus-tag">AI</small>}
      </span>
      <span className="nimbus-card-blurb">{state.ok || state.locked ? feature.blurb : state.reason}</span>
    </button>
  </li>
}

/**
 * NIMBUS (docs/nimbus-features-plan.md): no free chat box. The menu lists what NIMBUS can do; picking a feature opens
 * the chat bar, where NIMBUS asks that feature's questions one at a time. The task then runs (steps, suggestions or
 * option cards), and when it is finished the menu comes back and the task joins the Executed list under the cloud.
 *
 * features / categories: the catalogue (shared/nimbusFeatures.js). featureContext: { resumeData, letter, selection,
 * job, sections } for availability and chips. suggested: [feature id] from the editor's checks. selectionFeatures:
 * [feature id] for what is selected on the page. typedSuggestions(question, answers): chips for typed answers.
 */
export default function NimbusChat({
  turns, busy, phase, task, available, unavailableText = 'Open a resume to use NIMBUS', greeting = null, actions = null,
  pro = false, onUpgrade = null, features = [], categories = [], featureContext = {}, suggested = [], selectionFeatures = [],
  typedSuggestions = () => [], inputRef, documentNoun = 'resume', launch = null, checks = null, onShowCheck = null
}) {
  const sectionRef = useRef(null)
  const stageRef = useRef(null)
  const localInputRef = useRef(null)
  const input = inputRef ?? localInputRef
  const [draft, setDraft] = useState(null) // { feature, answers, log }
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState('for-you')
  const [executedOpen, setExecutedOpen] = useState(false)
  const [openEntry, setOpenEntry] = useState(null)
  const pending = actions?.pendingQuestion ?? null
  const allowance = actions?.allowance ?? null
  const aiLeft = allowance?.limit ? allowance.limit - allowance.used : null

  const taskTurns = turns.filter(turn => turn.task)
  const live = [...taskTurns].reverse().find(turn => !turn.task.closed) ?? null
  const executed = taskTurns.filter(turn => turn.task.closed)
  const earlier = turns.filter(turn => !turn.task && turn.id !== 'welcome' && !/^n\d+$/.test(turn.id) && (turn.role === 'user' || turn.text || turn.items?.length))
  const lastNotice = turns.at(-1)?.id?.startsWith('n') ? turns.at(-1) : null
  const open = live ? taskIsOpen(live) : false

  // A finished task with nothing left to do leaves the stage on its own; the menu comes back.
  useEffect(() => {
    if (!live || busy || open || live.status === 'error' || live.upgrade) return undefined
    const settled = (live.steps ?? []).length > 0 ? 1400 : 3200
    const timer = window.setTimeout(() => actions?.closeTask(live.id), settled)
    return () => window.clearTimeout(timer)
  }, [live?.id, live?.status, busy, open]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { const stage = stageRef.current; if (stage && live) stage.scrollTop = stage.scrollHeight }, [turns, busy, draft, live])

  // ---- Feature states ----
  const stateOf = feature => {
    const locked = feature.tier === 'pro' && !pro
    const availability = featureAvailability(feature, featureContext)
    if (!available) return { ok: false, locked: false, reason: unavailableText }
    if (!availability.ok) return { ok: false, locked: false, reason: availability.reason }
    if (feature.engine === 'ai' && aiLeft !== null && aiLeft <= 0 && !locked) return { ok: false, locked: false, reason: `No AI edits left on this ${documentNoun === 'letter' ? 'resume' : documentNoun}` }
    return { ok: !locked, locked, reason: '' }
  }
  const byId = useMemo(() => new Map(features.map(feature => [feature.id, feature])), [features])
  const forYou = [...new Set([...selectionFeatures, ...suggested])].map(id => byId.get(id)).filter(Boolean)
  const search = query.trim().toLowerCase()
  const shown = search
    ? features.filter(feature => `${feature.label} ${feature.blurb} ${feature.category}`.toLowerCase().includes(search))
    : tab === 'for-you' ? forYou : features.filter(feature => feature.category === tab)

  // ---- Asking the feature's questions ----
  const question = draft ? questionsToAsk(draft.feature, draft.answers).find(item => !(item.id in draft.answers)) ?? null : null
  const run = current => {
    const answers = Object.fromEntries(Object.entries(current.answers).filter(([, value]) => value !== ''))
    setDraft(null)
    setText('')
    actions?.runFeature(current.feature, answers, current.log)
  }
  const advance = next => {
    const remaining = questionsToAsk(next.feature, next.answers).find(item => !(item.id in next.answers))
    if (!remaining) { run(next); return }
    // A question the selection already answers (the selected bullet or paragraph) is filled in and skipped.
    const fromSelection = answerFromSelection(remaining, featureContext)
    if (fromSelection !== undefined && choicesFor(remaining, featureContext).some(option => option.value === fromSelection)) {
      const label = choicesFor(remaining, featureContext).find(option => option.value === fromSelection).label
      advance({ ...next, answers: { ...next.answers, [remaining.id]: fromSelection }, log: [...next.log, { question: remaining.text, answer: label }] })
      return
    }
    setDraft(next)
  }
  const pick = feature => {
    const state = stateOf(feature)
    if (state.locked) { onUpgrade?.(); return }
    if (!state.ok) return
    setQuery('')
    advance({ feature, answers: {}, log: [] })
  }
  const answer = (value, label = value) => {
    if (!draft || !question) return
    const option = (question.choices ?? []).find(item => item.value === value)
    const next = { ...draft, answers: { ...draft.answers, [question.id]: value }, log: [...draft.log, { question: question.text, answer: label }] }
    if ((option?.pro || isProRun(draft.feature, next.answers)) && !pro) { onUpgrade?.(); return }
    setText('')
    advance(next)
  }
  const skip = () => { if (draft && question?.optional) { setText(''); advance({ ...draft, answers: { ...draft.answers, [question.id]: '' } }) } }
  const back = () => {
    if (!draft) return
    const answered = Object.keys(draft.answers)
    if (!answered.length) { setDraft(null); return }
    const last = answered.at(-1)
    const { [last]: _dropped, ...answers } = draft.answers
    setDraft({ ...draft, answers, log: draft.answers[last] === '' ? draft.log : draft.log.slice(0, -1) })
  }

  // Another part of the app opens a feature directly ({ featureId, note, nonce }), e.g. a job fix's question.
  useEffect(() => {
    const feature = launch?.featureId ? features.find(item => item.id === launch.featureId) : null
    if (!feature || busy) return
    const state = stateOf(feature)
    if (state.locked) { onUpgrade?.(); return }
    if (!state.ok) { actions?.notice(state.reason, 'neutral'); return }
    advance({ feature, answers: {}, log: [], note: launch.note ?? '' })
  }, [launch?.nonce]) // eslint-disable-line react-hooks/exhaustive-deps

  const chips = question ? choicesFor(question, featureContext) : []
  const typedIdeas = question?.kind === 'text' ? typedSuggestions(question, draft?.answers ?? {}) : []
  const typing = Boolean(question && (question.kind === 'text' || question.allowTyped)) || Boolean(pending)
  useEffect(() => { if (typing) window.setTimeout(() => input.current?.focus(), 0) }, [typing, question?.id, pending?.text]) // eslint-disable-line react-hooks/exhaustive-deps

  const submit = event => {
    event.preventDefault()
    const value = text.trim()
    if (!value || busy) return
    if (pending) { setText(''); actions.submitAnswer(value); return }
    if (question) answer(value)
  }

  const undo = () => {
    const result = actions?.undoLast()
    if (result && !result.ok) actions.notice(result.message, 'neutral')
  }

  const stage = live ? 'task' : draft ? 'asking' : 'menu'
  return <section className={`nimbus is-${stage}`} ref={sectionRef} aria-label="NIMBUS">
    <div className="nimbus-cloud" aria-hidden="true">
      <BloubAIIcon state={available ? cloudState({ busy, phase, asking: stage !== 'menu' }) : 'idle'} followRegionRef={sectionRef} />
    </div>

    {(executed.length > 0 || earlier.length > 0) && <div className={`nimbus-executed${executedOpen ? ' is-open' : ''}`}>
      <button type="button" className="nimbus-executed-toggle" aria-expanded={executedOpen} onClick={() => setExecutedOpen(value => !value)}>
        <span>Executed <b>{executed.length}</b></span><Chevron open={executedOpen} />
      </button>
      {executedOpen && <div className="nimbus-executed-list">
        {earlier.length > 0 && <details className="nimbus-earlier"><summary>Earlier chat</summary>
          {earlier.map(turn => <p key={turn.id} className={`nimbus-msg ${turn.role === 'user' ? 'is-user' : 'is-nimbus'}`}>{turn.text}</p>)}
        </details>}
        {executed.length === 0 && <p className="nimbus-executed-empty">Tasks you run show up here.</p>}
        <ol>{executed.map((turn, index) => {
          const expanded = openEntry === turn.id
          return <li key={turn.id} className={expanded ? 'is-open' : ''}>
            <button type="button" className="nimbus-executed-row" aria-expanded={expanded} onClick={() => setOpenEntry(expanded ? null : turn.id)}>
              <span className="nimbus-executed-no">{index + 1}.</span>
              <span className="nimbus-executed-name">{turn.task.label}</span>
              <span className={`nimbus-executed-mark${turn.status === 'error' ? ' is-error' : changedSomething(turn) ? ' is-done' : ''}`} aria-label={turn.status === 'error' ? 'Did not finish' : changedSomething(turn) ? 'Done' : 'No change'}>{statusMark(turn)}</span>
              <span className="nimbus-executed-time">{timeOf(turn.task.startedAt)}</span>
            </button>
            {expanded && <div className="nimbus-executed-body"><TaskBody turn={turn} actions={actions} busy={busy} pro={pro} onUpgrade={onUpgrade} animate={false} /></div>}
          </li>
        })}</ol>
      </div>}
    </div>}

    <div className="nimbus-stage" ref={stageRef} role="log" aria-live="polite">
      {stage === 'task' && <div className="nimbus-turn">
        <p className="nimbus-stage-title"><b>{live.task.label}</b>{live.task.engine === 'local' && <small className="nimbus-tag is-instant">Instant</small>}</p>
        <TaskBody turn={live} actions={actions} busy={busy} pro={pro} onUpgrade={onUpgrade} animate={isRecent(live)} />
        {pending && pending.turnId === live.id && pending.itemId && <p className="nimbus-msg is-nimbus">{pending.text}</p>}
        {pending && pending.turnId === live.id && pending.quickReplies?.length > 0 && <div className="nimbus-quick" role="group" aria-label="Quick replies">
          {pending.quickReplies.map(reply => <button key={reply} type="button" className="nimbus-chip" disabled={busy} onClick={() => actions.submitAnswer(reply)}>{reply}</button>)}
        </div>}
        <div className="nimbus-task-actions">
          {busy && <button type="button" className="nimbus-link" onClick={actions.stop}>Stop</button>}
          {!busy && actions?.canUndo && changedSomething(live) && <button type="button" className="nimbus-link" onClick={undo}>Undo</button>}
          {!busy && (open || live.status === 'error' || live.upgrade) && <button type="button" className="nimbus-done" onClick={() => actions.closeTask(live.id)}>Done</button>}
        </div>
      </div>}

      {stage === 'asking' && <div className="nimbus-turn">
        <p className="nimbus-stage-title"><b>{draft.feature.label}</b>{draft.feature.engine === 'local' && <small className="nimbus-tag is-instant">Instant</small>}</p>
        {draft.note && <p className="nimbus-msg is-nimbus nimbus-note">{draft.note}</p>}
        <Answers answers={draft.log} />
        {question && <>
          <TypedText key={question.id} text={question.text} animate className="nimbus-msg is-nimbus" />
          {chips.length > 0 && <div className="nimbus-quick" role="group" aria-label={question.text}>
            {chips.map(option => <button key={option.value} type="button" className="nimbus-chip" disabled={option.disabled} title={option.note} onClick={() => answer(option.value, option.label)}>
              {option.label}{option.note && <small className="nimbus-chip-note">{option.note}</small>}{option.pro && !pro && <small className="nimbus-pro">PRO</small>}
            </button>)}
          </div>}
          {question.kind !== 'text' && !question.allowTyped && chips.length === 0 && <p className="nimbus-msg is-nimbus is-warning">There’s nothing to pick yet.</p>}
          {typedIdeas.length > 0 && <div className="nimbus-quick" role="group" aria-label="Ideas">
            {typedIdeas.map(idea => <button key={idea} type="button" className="nimbus-chip" onClick={() => answer(idea)}>{idea}</button>)}
          </div>}
        </>}
        <div className="nimbus-task-actions">
          <button type="button" className="nimbus-link" onClick={back}>Back</button>
          {question?.optional && <button type="button" className="nimbus-link" onClick={skip}>Skip</button>}
          <button type="button" className="nimbus-link" onClick={() => { setDraft(null); setText('') }}>Cancel</button>
        </div>
      </div>}

      {stage === 'menu' && <div className="nimbus-menu">
        <p className="nimbus-msg is-nimbus">{!available ? unavailableText : executed.length ? 'What should we do next?' : `${greeting ?? 'Hi, I’m NIMBUS. What should I work on?'} Pick a feature below.`}</p>
        {lastNotice && <p className={`nimbus-msg is-nimbus${lastNotice.tone === 'warning' ? ' is-warning' : ''}`}>{lastNotice.text}</p>}
        <Allowance allowance={allowance} documentNoun={documentNoun} />
        {actions?.canUndo && !busy && <button type="button" className="nimbus-link nimbus-undo-last" onClick={undo}>Undo NIMBUS’s last change</button>}
        {available && checks && <ChecksList checks={checks} busy={busy} onFix={check => actions?.runCheck(check)} onShow={path => onShowCheck?.(path)}
          onTool={id => { const feature = byId.get(id); if (feature) pick(feature) }} />}
        <label className="nimbus-search">
          <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5.5" /><path d="m13.2 13.2 3.3 3.3" /></svg>
          <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={`Search ${features.length} features`} aria-label="Find a NIMBUS feature" disabled={!available} />
        </label>
        {!search && <div className="nimbus-tabs" role="tablist" aria-label="Feature groups">
          {[{ id: 'for-you', label: 'For you' }, ...categories].map(category => <button key={category.id} type="button" role="tab" aria-selected={tab === category.id} className={tab === category.id ? 'is-active' : ''} onClick={() => setTab(category.id)}>{category.label}</button>)}
        </div>}
        {shown.length === 0
          ? <p className="nimbus-menu-empty">{search ? 'No feature matches that.' : 'Nothing to suggest right now. Pick a group above.'}</p>
          : <ul className="nimbus-cards">{shown.map(feature => <FeatureCard key={feature.id} feature={feature} state={stateOf(feature)} onPick={pick} />)}</ul>}
      </div>}
    </div>

    {busy && task && <p className="nimbus-task" role="status">{task}</p>}
    {typing && <form className="nimbus-input" onSubmit={submit}>
      <textarea ref={input} value={text} rows={1} maxLength={question?.max ?? 600} disabled={busy}
        placeholder={pending ? 'Type your answer…' : question?.placeholder || 'Type your answer…'} aria-label={pending ? pending.text : question?.text ?? 'Your answer'}
        onChange={event => setText(event.target.value)}
        onInput={event => { const box = event.currentTarget; box.style.height = 'auto'; box.style.height = `${Math.min(box.scrollHeight, 150)}px`; box.classList.toggle('is-scrolling', box.scrollHeight > 150) }}
        onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) submit(event); if (event.key === 'Escape') { if (pending) actions.cancelQuestion(); else setDraft(null) } }} />
      <button type="submit" className="nimbus-send" disabled={!text.trim() || busy} aria-label="Send answer"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 15.5v-11M5.5 9 10 4.5 14.5 9" /></svg></button>
    </form>}
  </section>
}
