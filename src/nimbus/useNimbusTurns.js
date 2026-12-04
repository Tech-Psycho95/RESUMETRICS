import { useCallback, useEffect, useRef, useState } from 'react'
import { streamNdjson } from '../utils/readNdjson.js'
import { authHeaders } from '../utils/authHeaders.js'
import { optionToOperations } from './applyNimbusOperations.js'
import { describeNimbusOperation } from './describeNimbusOperation.js'
import { withStatus } from './nimbusItems.js'
import { findFeature } from '../../shared/nimbusFeatures.js'

// Waits for React to render and the template to re-paginate. Hidden tabs don't run animation frames,
// so a timer resolves it anyway (a turn never stalls because the user switched tabs).
export const settleLayout = (extra = 60) => new Promise(resolve => {
  let done = false
  const finish = () => { if (!done) { done = true; resolve() } }
  requestAnimationFrame(() => requestAnimationFrame(() => window.setTimeout(finish, extra)))
  window.setTimeout(finish, extra + 250)
})

const DESIGN_TYPES = new Set(['set_layout', 'set_resume_style', 'set_element_style', 'set_letter_spacing'])
const isStale = error => error?.name === 'StaleOperationError'
// Item states that still wait for the person (the task stays open until they press Done).
export const OPEN_ITEM = new Set(['ready', 'deferred', 'info', 'stale', 'failed', 'answered', 'running', 'applying'])

/** True while a task still needs the person: running, a question to answer, suggestions or options not finished. */
export function taskIsOpen(turn) {
  if (!turn?.task || turn.task.closed) return false
  if (turn.status === 'thinking' || turn.status === 'running') return true
  if (turn.question?.text && !turn.answered) return true
  if (turn.options?.choices?.length) return true
  return (turn.items ?? []).some(item => item.id !== 'fit' && OPEN_ITEM.has(item.status))
}

/**
 * NIMBUS task runner shared by the resume editor, the letter studio and their fixtures (docs/nimbus-features-plan.md).
 * Every turn is one task picked from the feature menu: Instant features run here with no AI; AI features stream from
 * the server, and the person answers NIMBUS's questions or carries out its suggestions inside the same task.
 *
 * adapter: { snapshot(), restore(snapshot), applyOperations(ops) → { changed, fitOnePage }, buildContext({ feature }),
 *            fitToOnePage() → { ok, changed, note }, runLocal(feature, answers) → { title, operations, message } | { action },
 *            resumeId?() → Promise<id|null> (saves the resume first when needed), onAction?(action),
 *            stateKey?() → string, pageCount?() → number }
 */
export default function useNimbusTurns({ turns, setTurns, adapter, available, endpoint = '/api/nimbus/turn', usageEndpoint = '/api/nimbus/usage', stepDelay = 320, usageKey = null }) {
  const [busy, setBusy] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  // What NIMBUS is doing right now, for the cloud animation and the task line.
  const [phase, setPhase] = useState('idle')
  const [task, setTask] = useState('')
  const [startedAt, setStartedAt] = useState(0)
  // A question the person is answering in the chat bar: { turnId, itemId?, text, quickReplies }.
  const [pendingQuestion, setPendingQuestion] = useState(null)
  // AI edits on this resume: { used, limit } (null until known).
  const [allowance, setAllowance] = useState(null)
  const [undoCount, setUndoCount] = useState(0)
  const phaseTimerRef = useRef(0)
  const settlePhase = next => {
    setPhase(next)
    setTask('')
    window.clearTimeout(phaseTimerRef.current)
    phaseTimerRef.current = window.setTimeout(() => setPhase('idle'), 1800)
  }
  const abortRef = useRef(null)
  // Every change NIMBUS made, newest last: { before, keyAfter, label, turnId, itemId }. The Undo button pops one.
  const undoStackRef = useRef([])
  const previewSnapshotRef = useRef(null)
  const adapterRef = useRef(adapter)
  adapterRef.current = adapter
  const busyRef = useRef(false)
  const turnsRef = useRef(turns)
  turnsRef.current = turns

  const update = (id, patch) => setTurns(current => current.map(turn => turn.id === id ? { ...turn, ...(typeof patch === 'function' ? patch(turn) : patch) } : turn))
  const updateItem = (turnId, itemId, patch) => update(turnId, turn => ({ items: (turn.items ?? []).map(item => item.id === itemId ? { ...item, ...(typeof patch === 'function' ? patch(item) : patch) } : item) }))
  const notice = (text, tone = 'warning') => setTurns(current => [...current, { id: `n${Date.now()}`, role: 'assistant', status: 'done', tone, text }].slice(-60))
  const stateKey = () => adapterRef.current.stateKey?.() ?? null
  const pageCount = () => adapterRef.current.pageCount?.() ?? null
  const remember = async entry => {
    await settleLayout(60)
    undoStackRef.current = [...undoStackRef.current, { ...entry, keyAfter: stateKey() }].slice(-30)
    setUndoCount(undoStackRef.current.length)
  }

  // ---- AI edits left on this resume ----
  const refreshAllowance = useCallback(async () => {
    const id = usageKey
    if (!id) { setAllowance(null); return }
    try {
      const response = await fetch(`${usageEndpoint}?resumeId=${encodeURIComponent(id)}`, { headers: await authHeaders() })
      const payload = await response.json()
      if (payload?.ok) setAllowance({ used: payload.used ?? 0, limit: payload.limit })
    } catch { /* the allowance shows once a run reports it */ }
  }, [usageKey, usageEndpoint])
  useEffect(() => { refreshAllowance() }, [refreshAllowance])

  /** Puts back what the page was before NIMBUS's last change, without the AI. */
  const undoLast = () => {
    const last = undoStackRef.current.at(-1)
    if (!last) return { ok: false, message: 'There’s nothing of mine to undo yet.' }
    // Restoring after hand edits would throw those edits away; Ctrl+Z goes through them one at a time instead.
    if (last.keyAfter !== null && last.keyAfter !== stateKey()) return { ok: false, message: 'You’ve edited since my last change, so undoing it here would lose your edits. Use Ctrl+Z to step back instead.' }
    undoStackRef.current = undoStackRef.current.slice(0, -1)
    setUndoCount(undoStackRef.current.length)
    adapterRef.current.restore(last.before)
    if (last.itemId) updateItem(last.turnId, last.itemId, item => ({ status: item.operations?.length ? 'ready' : 'deferred', note: 'Undone.' }))
    else if (last.turnId) update(last.turnId, { undone: true, appliedIndex: undefined })
    return { ok: true, message: `Undone: ${last.label}.` }
  }

  // After a design change: if the page grew onto another page, say so and offer to bring it back (page guard).
  const guardPages = (turnId, pagesBefore, operations) => {
    const pagesAfter = pageCount()
    if (!pagesBefore || !pagesAfter || pagesAfter <= pagesBefore || !operations.some(op => DESIGN_TYPES.has(op.type))) return
    update(turnId, turn => ({ items: [...(turn.items ?? []).filter(item => item.id !== 'fit'), { id: 'fit', title: `That change pushed it to ${pagesAfter} pages`, why: `Pressing this brings it back to ${pagesBefore === 1 ? 'one page' : `${pagesBefore} pages`} by tightening spacing and size, never below 9pt.`, kind: 'layout', impact: 'high', operations: [{ type: 'fit_one_page' }], status: 'ready' }] }))
  }

  const startBusy = label => {
    busyRef.current = true
    setBusy(true)
    setStartedAt(Date.now())
    window.clearTimeout(phaseTimerRef.current)
    setPhase('searching')
    setTask(label)
  }
  const endBusy = next => {
    busyRef.current = false
    setBusy(false)
    abortRef.current = null
    settlePhase(next)
  }

  /** Apply one step's operations with its tick; fit_one_page runs the adapter's page fitter. */
  const applyStep = async (turnId, step, operations) => {
    setPhase('executing')
    setTask(step.title)
    update(turnId, turn => ({ steps: (turn.steps ?? []).map(item => item.id === step.id ? { ...item, status: 'running' } : item) }))
    await settleLayout(120)
    const keyBefore = stateKey()
    try {
      const result = adapterRef.current.applyOperations(operations.filter(op => op.type !== 'fit_one_page'))
      let changed = result.changed && (keyBefore === null || stateKey() !== keyBefore)
      let note = ''
      let ok = true
      if (result.fitOnePage || operations.some(op => op.type === 'fit_one_page')) {
        setTask('Fitting it on one page')
        const outcome = await adapterRef.current.fitToOnePage()
        changed = changed || outcome.changed
        ok = outcome.ok
        note = outcome.note
      }
      update(turnId, turn => ({ changes: [...(turn.changes ?? []), ...operations.filter(op => op.type !== 'fit_one_page').map(describeNimbusOperation)] }))
      await settleLayout(stepDelay)
      update(turnId, turn => ({ steps: turn.steps.map(item => item.id === step.id ? (changed || (ok && note) ? { ...item, status: ok ? 'done' : 'failed', note } : { ...item, status: 'failed', note: note || 'Nothing changed on the page.' }) : item) }))
      return { changed, ok, note }
    } catch (error) {
      update(turnId, turn => ({ steps: turn.steps.map(item => item.id === step.id ? { ...item, status: 'failed', note: isStale(error) ? 'That part changed while I was working. Run the feature again.' : error.message } : item) }))
      return { changed: false, ok: false, note: error.message }
    }
  }

  /**
   * Stream one request into a task turn: a new AI task ({ feature, answers, resumeId }) or a follow-up
   * ({ taskId, followUp }). item: { itemId } when one of the task's suggestions is being carried out.
   */
  const streamTurn = async (turnId, payload, { featureId, item = null } = {}) => {
    const before = adapterRef.current.snapshot()
    const pagesBefore = pageCount()
    if (item) updateItem(turnId, item.itemId, { status: 'running', note: '' })
    update(turnId, { status: 'thinking', thinking: 'Reading your request…' })
    startBusy('Reading your document')
    const controller = new AbortController()
    abortRef.current = controller
    let timedOut = false
    const deadline = window.setTimeout(() => { timedOut = true; controller.abort() }, 75_000)
    let chain = Promise.resolve()
    let anyChange = false
    let failed = false
    let proposed = false
    const appliedOps = []
    try {
      await streamNdjson(endpoint, {
        body: { ...payload, context: adapterRef.current.buildContext({ feature: featureId }) },
        signal: controller.signal,
        onEvent: event => {
          if (event.type === 'task') update(turnId, turn => ({ task: { ...turn.task, taskId: event.taskId } }))
          else if (event.type === 'thinking') { setPhase('contemplating'); setTask('Thinking it through'); update(turnId, { thinking: event.text }) }
          else if (event.type === 'plan') update(turnId, turn => ({ status: 'running', steps: [...(turn.steps ?? []), ...event.steps.map(step => ({ ...step, status: step.skipped ? 'failed' : 'pending' }))] }))
          else if (event.type === 'step') chain = chain.then(async () => {
            if (controller.signal.aborted) return
            const outcome = await applyStep(turnId, { id: event.id, title: event.title }, event.operations)
            anyChange = anyChange || outcome.changed
            appliedOps.push(...event.operations)
          })
          else if (event.type === 'message') chain = chain.then(() => update(turnId, { text: event.text, tone: event.tone }))
          else if (event.type === 'items') chain = chain.then(() => { proposed = true; return update(turnId, turn => ({ items: [...(turn.items ?? []).filter(entry => entry.id !== 'fit'), ...withStatus(event.items), ...(turn.items ?? []).filter(entry => entry.id === 'fit')] })) })
          else if (event.type === 'options') update(turnId, { options: { kind: event.kind, target: event.target, prompt: event.prompt, choices: event.choices } })
          else if (event.type === 'question') {
            update(turnId, { question: { text: event.text, quickReplies: event.quickReplies ?? [] }, intro: event.intro, answered: false })
            setPendingQuestion({ turnId, text: event.text, quickReplies: event.quickReplies ?? [] })
          }
          else if (event.type === 'error') { failed = true; update(turnId, { status: 'error', text: event.message }); if (event.usage) setAllowance(event.usage) }
          else if (event.type === 'done' && event.usage) setAllowance(event.usage)
        }
      })
      await chain
      if (anyChange) { await settleLayout(80); guardPages(turnId, pagesBefore, appliedOps) }
    } catch (error) {
      failed = true
      if (timedOut) update(turnId, { status: 'error', text: 'NIMBUS is taking too long right now. Please try again in a minute.' })
      else if (!controller.signal.aborted) {
        if (error.code === 'ai_edits_used' && error.payload?.limit) setAllowance({ used: error.payload.limit, limit: error.payload.limit })
        update(turnId, { status: 'error', text: error instanceof TypeError ? 'NIMBUS is offline. Start the app with npm run dev:all.' : error.message || 'NIMBUS could not answer just now.', ...(error.status === 403 || error.code === 'ai_edits_used' ? { upgrade: true } : {}) })
      }
    } finally {
      window.clearTimeout(deadline)
      await chain.catch(() => {})
      const label = turnsRef.current.find(turn => turn.id === turnId)?.task?.label ?? 'that change'
      if (anyChange && !item) await remember({ before, label, turnId })
      update(turnId, turn => ({
        status: failed ? 'error' : 'done',
        ...(controller.signal.aborted && !timedOut ? { steps: (turn.steps ?? []).map(step => step.status === 'pending' || step.status === 'running' ? { ...step, status: 'failed', note: 'Stopped' } : step), text: turn.text || 'Stopped. Changes made so far are kept.' } : {})
      }))
      if (item) {
        if (anyChange && !failed) {
          await remember({ before, label: turnsRef.current.find(turn => turn.id === turnId)?.items?.find(entry => entry.id === item.itemId)?.title ?? label, turnId, itemId: item.itemId })
          updateItem(turnId, item.itemId, { status: 'applied', note: '' })
        } else if (proposed && !failed) updateItem(turnId, item.itemId, { status: 'applied', note: 'See the change below.' })
        else updateItem(turnId, item.itemId, { status: 'deferred', note: failed ? 'That didn’t work. Press again to retry.' : 'No change was needed.' })
      }
      endBusy(failed ? 'error' : anyChange ? 'done' : 'idle')
    }
  }

  /** Apply a result worked out without AI ({ title, operations, message }) as one step of a task. */
  const runInstant = async (turnId, label, result, next = null) => {
    if (!result?.operations?.length) { update(turnId, { status: 'done', text: result?.message || 'Nothing needed changing.', tone: 'neutral' }); settlePhase('idle'); return }
    const before = adapterRef.current.snapshot()
    const pagesBefore = pageCount()
    startBusy(result.title)
    const step = { id: 's1', title: result.title, status: 'pending' }
    update(turnId, { steps: [step] })
    try {
      const outcome = await applyStep(turnId, step, result.operations)
      // When the page work isn't enough on its own, offer the tool that goes further.
      update(turnId, { status: outcome.ok || next ? 'done' : 'error', text: outcome.ok ? (result.message || outcome.note) : outcome.note, tone: outcome.ok ? 'neutral' : 'warning', ...(!outcome.ok && next ? { next } : {}) })
      if (outcome.changed) {
        await remember({ before, label, turnId })
        if (!result.operations.some(op => op.type === 'fit_one_page')) guardPages(turnId, pagesBefore, result.operations)
      }
      endBusy(outcome.changed ? 'done' : 'idle')
    } catch (error) {
      update(turnId, { status: 'error', text: error.message })
      endBusy('error')
    }
  }

  /** Press Fix on one check: no AI, with Undo, listed with the other tasks. */
  const runCheck = async check => {
    if (busyRef.current || !check?.operations?.length) return
    const stamp = Date.now()
    const turnId = `a${stamp}`
    setPendingQuestion(null)
    setTurns(current => [...current, { id: turnId, role: 'assistant', status: 'running', task: { featureId: check.id, label: check.title, engine: 'local', answers: [], startedAt: stamp }, steps: [], changes: [], fresh: true }].slice(-60))
    await runInstant(turnId, check.title, { title: check.title, operations: check.operations, message: 'Fixed.' })
  }

  /**
   * Start a task from the menu. log: [{ question, answer }] as the person saw them (for the Executed list).
   */
  const runFeature = async (feature, answers = {}, log = []) => {
    if (busyRef.current) return
    if (!available) { notice('Open or create a document first, then NIMBUS can work on it.'); return }
    const stamp = Date.now()
    const turnId = `a${stamp}`
    setPendingQuestion(null)
    setTurns(current => [...current, { id: turnId, role: 'assistant', status: 'running', task: { featureId: feature.id, label: feature.label, engine: feature.engine, answers: log, startedAt: stamp }, steps: [], changes: [], fresh: true }].slice(-60))

    if (feature.engine === 'local') {
      const result = adapterRef.current.runLocal(feature, answers)
      if (result?.action) {
        update(turnId, { status: 'done', text: 'Opening it now.' })
        adapterRef.current.onAction?.(result.action)
        return
      }
      await runInstant(turnId, feature.label, result, feature.then ?? null)
      // What the person typed goes to NIMBUS once the mechanical part is done.
      const typed = feature.withInput && answers.note ? findFeature('resume', feature.withInput) : null
      if (typed) await runFeature(typed, { note: answers.note }, log)
      return
    }

    // A short answer is a role worth remembering; a paragraph about what they want is not.
    if (answers.role && answers.role.length <= 80) adapterRef.current.rememberRole?.(answers.role)
    let resumeId = null
    try { resumeId = await adapterRef.current.resumeId?.() ?? null } catch (error) {
      update(turnId, { status: 'error', text: error.message || 'Save your resume first, then NIMBUS can work on it.' })
      return
    }
    await streamTurn(turnId, { feature: feature.id, answers, resumeId }, { featureId: feature.id })
  }

  // A quick second click on Stop must not cancel the request it just made.
  const stop = () => { if (Date.now() - startedAt > 700) abortRef.current?.abort() }

  const endPreview = () => {
    if (previewSnapshotRef.current) adapterRef.current.restore(previewSnapshotRef.current)
    previewSnapshotRef.current = null
    setPreviewing(false)
  }
  // Hover or focus previews operations on the page; leaving restores exactly what was there.
  const previewOperations = operations => {
    if (busyRef.current) return
    if (!operations) { endPreview(); return }
    if (!previewSnapshotRef.current) previewSnapshotRef.current = adapterRef.current.snapshot()
    setPreviewing(true)
    adapterRef.current.restore(previewSnapshotRef.current)
    try { adapterRef.current.applyOperations(operations.filter(op => op.type !== 'fit_one_page')) } catch { adapterRef.current.restore(previewSnapshotRef.current) }
  }
  const previewOption = (turn, choice) => previewOperations(choice ? optionToOperations(turn.options, choice) : null)
  const previewItem = (turn, item) => previewOperations(item?.status === 'ready' ? item.operations : null)

  const applyOption = (turn, index) => {
    const choice = turn.options.choices[index]
    const before = previewSnapshotRef.current ?? adapterRef.current.snapshot()
    if (previewSnapshotRef.current) adapterRef.current.restore(previewSnapshotRef.current)
    previewSnapshotRef.current = null
    setPreviewing(false)
    const operations = optionToOperations(turn.options, choice)
    adapterRef.current.applyOperations(operations)
    remember({ before, label: choice.name ?? choice.templateName ?? choice.fontId ?? 'that choice', turnId: turn.id })
    update(turn.id, { appliedIndex: index, undone: false, changes: operations.map(describeNimbusOperation) })
  }

  /** Press an item's arrow. Ready: apply now. Deferred: NIMBUS carries it out. Info: answer its question. */
  const applyItem = async (turn, item) => {
    if (busyRef.current || !item) return
    if (item.status === 'deferred' || item.status === 'stale') {
      endPreview()
      if (!turn.task?.taskId) { updateItem(turn.id, item.id, { status: 'failed', note: 'This task has ended. Run the feature again.' }); return }
      await streamTurn(turn.id, { taskId: turn.task.taskId, followUp: { kind: 'item', itemId: item.id } }, { featureId: turn.task.featureId, item: { itemId: item.id } })
      return
    }
    if (item.status === 'info' || item.status === 'answered') { askItem(turn, item); return }
    if (item.status !== 'ready') return
    endPreview()
    const before = adapterRef.current.snapshot()
    const pagesBefore = pageCount()
    updateItem(turn.id, item.id, { status: 'applying', note: '' })
    try {
      const result = adapterRef.current.applyOperations(item.operations)
      if (result.fitOnePage) {
        const outcome = await adapterRef.current.fitToOnePage()
        if (!outcome.ok) updateItem(turn.id, item.id, { note: outcome.note })
      }
      await remember({ before, label: item.title, turnId: turn.id, itemId: item.id })
      updateItem(turn.id, item.id, { status: 'applied', note: '' })
      if (!result.fitOnePage) guardPages(turn.id, pagesBefore, item.operations)
    } catch (error) {
      updateItem(turn.id, item.id, isStale(error)
        ? { status: 'stale', note: 'This part changed since. Press to have NIMBUS redo it.', instruction: item.instruction ?? item.title }
        : { status: 'failed', note: error.message || 'This change could not be applied.' })
    }
  }

  /** Leave one suggestion out. */
  const dismissItem = (turn, item) => updateItem(turn.id, item.id, { status: 'dismissed' })

  const applyAll = async turn => {
    for (const item of turn.items ?? []) {
      if (item.status !== 'ready' || item.id === 'fit') continue
      await applyItem(turn, item)
    }
  }

  const askItem = (turn, item) => setPendingQuestion({ turnId: turn.id, itemId: item.id, title: item.title, text: item.question?.text ?? item.title, quickReplies: item.question?.quickReplies ?? [] })

  /** The person's answer to whatever NIMBUS asked (the task's question, or one suggestion's question). */
  const submitAnswer = async reply => {
    const pending = pendingQuestion
    const text = String(reply ?? '').trim()
    if (!pending || !text || busyRef.current) return
    const turn = turnsRef.current.find(entry => entry.id === pending.turnId)
    setPendingQuestion(null)
    if (!turn?.task?.taskId) { update(pending.turnId, { status: 'error', text: 'This task has ended. Run the feature again.' }); return }
    update(turn.id, current => ({ task: { ...current.task, answers: [...(current.task.answers ?? []), { question: pending.text, answer: text }] }, ...(pending.itemId ? {} : { answered: true }) }))
    if (pending.itemId) {
      updateItem(turn.id, pending.itemId, { status: 'answered' })
      await streamTurn(turn.id, { taskId: turn.task.taskId, followUp: { kind: 'item', itemId: pending.itemId, answer: text } }, { featureId: turn.task.featureId, item: { itemId: pending.itemId } })
    } else {
      await streamTurn(turn.id, { taskId: turn.task.taskId, followUp: { kind: 'answer', answer: text } }, { featureId: turn.task.featureId })
    }
  }

  /** Done: the task leaves the stage and joins the Executed list; the menu comes back. */
  const closeTask = turnId => {
    endPreview()
    setPendingQuestion(current => current?.turnId === turnId ? null : current)
    update(turnId, turn => ({ task: turn.task ? { ...turn.task, closed: true, closedAt: Date.now() } : turn.task }))
  }

  const reset = () => {
    abortRef.current?.abort()
    undoStackRef.current = []
    setUndoCount(0)
    previewSnapshotRef.current = null
    setPendingQuestion(null)
    setPreviewing(false)
  }

  return {
    busy, phase, task, previewing, pendingQuestion, allowance, canUndo: undoCount > 0,
    runFeature, runCheck, stop, notice, reset, undoLast, closeTask, refreshAllowance, submitAnswer,
    previewOption, applyOption, previewItem, applyItem, applyAll, dismissItem, askItem, cancelQuestion: () => setPendingQuestion(null)
  }
}
