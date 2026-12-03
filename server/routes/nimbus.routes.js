import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { startNdjson } from '../ai/ndjson.js'
import { friendlyNimbusError, planNimbusTurn } from '../nimbus/nimbusEngine.js'
import { planLetterTurn } from '../nimbus/letterEngine.js'
import { usageDay } from '../ai/usage.js'
import { env } from '../config/env.js'
import { aiEditLimit, isProPlan } from '../../shared/plans.js'
import { userStore } from '../db/userStore.js'
import { nimbusUsageStore, NimbusUsageError } from '../db/nimbusUsageStore.js'
import { BRAND } from '../../shared/brand.js'
import { FeatureAnswerError, MAX_ANSWER, MAX_FOLLOW_UPS, checkAnswers, findFeature, isProRun } from '../../shared/nimbusFeatures.js'

const PLAN_CACHE_MS = 60_000
const TASK_TTL_MS = 2 * 60 * 60_000
const MAX_TASKS = 5000
// Modes that count as a result: an edit, a list of suggestions or option cards. A question, a conversation or a
// refusal produced nothing yet, so the AI edit is given back.
const RESULT_MODES = new Set(['edit', 'suggest', 'options'])

class RequestError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code }
}
const cleanText = (value, max, label) => {
  if (typeof value !== 'string' || !value.trim()) throw new RequestError(400, 'invalid', `${label} is missing.`)
  if (value.trim().length > max) throw new RequestError(400, 'invalid', `${label} is too long.`)
  return value.trim()
}

/** The extra request line for a follow-up: an answer to NIMBUS's question, or one of its suggestions to carry out. */
export function followUpText(task, raw) {
  const followUp = raw && typeof raw === 'object' ? raw : {}
  if (followUp.kind === 'answer') {
    if (!task.question) throw new RequestError(400, 'invalid', 'NIMBUS hasn’t asked anything to answer.')
    return `Earlier you asked: “${task.question}”. My answer: ${cleanText(followUp.answer, MAX_ANSWER, 'The answer')}`
  }
  if (followUp.kind === 'item') {
    const item = task.items.get(String(followUp.itemId ?? ''))
    if (!item) throw new RequestError(400, 'invalid', 'That suggestion is no longer available.')
    if (item.question) return `About your suggestion “${item.title}”: you asked “${item.question}”. My answer: ${cleanText(followUp.answer, MAX_ANSWER, 'The answer')}. Make that change now with operations.`
    if (item.instruction) return `Carry out your suggestion now: “${item.title}”. ${item.instruction}`
    throw new RequestError(400, 'invalid', 'That suggestion is applied with its arrow.')
  }
  throw new RequestError(400, 'invalid', 'Unknown follow-up.')
}

/**
 * The NIMBUS router (docs/nimbus-features-plan.md). NIMBUS works from its feature menu: a request names a feature and
 * its answers (or continues a task it started), never a free instruction.
 * users: plan lookup. usage: per-resume AI edits (server/db/nimbusUsageStore.js). freePerDay: a per-account daily
 * safety cap for free accounts, counted in memory per server process (like the other per-user limits).
 */
export function createNimbusRouter({ users = userStore, usage = nimbusUsageStore, freePerDay = () => env.limits.nimbusFreePerDay, now = () => Date.now(), newId = randomUUID } = {}) {
  const router = Router()
  const plans = new Map()   // uid -> { pro, at }
  const freeTurns = new Map() // uid -> { day, count }
  const tasks = new Map()   // taskId -> { uid, resumeId, document, feature, answers, labels, counted, followUps, question, items, at }

  const isPro = async uid => {
    if (!uid) return false
    const cached = plans.get(uid)
    if (cached && now() - cached.at < PLAN_CACHE_MS) return cached.pro
    try {
      const pro = isProPlan(await users.getPlan(uid), now())
      plans.set(uid, { pro, at: now() })
      return pro
    } catch (error) {
      // If the plan can't be read, treat the account as free rather than blocking NIMBUS.
      console.error('NIMBUS could not read the plan:', error?.message)
      return false
    }
  }
  const takeFreeTurn = uid => {
    const day = usageDay(now())
    const entry = freeTurns.get(uid)
    const current = entry?.day === day ? entry : { day, count: 0 }
    if (current.count >= freePerDay()) return false
    freeTurns.set(uid, { day, count: current.count + 1 })
    return true
  }
  const remember = (id, task) => {
    for (const [key, value] of tasks) if (now() - value.at > TASK_TTL_MS || tasks.size >= MAX_TASKS) tasks.delete(key)
    tasks.set(id, task)
  }
  const fail = (response, error) => response.status(error.status ?? 400).json({ ok: false, code: error.code, error: error.message })

  // How many AI edits a resume has used. With no resumeId: every resume (the plan page).
  router.get('/usage', async (request, response) => {
    const uid = request.firebaseUser?.uid
    const pro = await isPro(uid)
    const limit = aiEditLimit(pro)
    try {
      if (!uid) return response.json({ ok: true, pro, limit, used: 0, resumes: [] })
      const resumeId = typeof request.query.resumeId === 'string' ? request.query.resumeId : ''
      if (resumeId) return response.json({ ok: true, pro, limit, used: await usage.used(uid, resumeId) })
      return response.json({ ok: true, pro, limit, resumes: await usage.list(uid) })
    } catch (error) {
      if (error instanceof NimbusUsageError) return response.json({ ok: true, pro, limit, used: 0 })
      console.error('NIMBUS usage could not be read:', error?.message)
      return response.status(503).json({ ok: false, error: 'Couldn’t read your AI edits right now.' })
    }
  })

  // One NIMBUS task (or a follow-up within it), streamed: task → thinking → (plan + steps) | options | question |
  // message → items → done (with the resume's AI-edit usage).
  router.post('/turn', async (request, response) => {
    const body = request.body ?? {}
    const context = body.context
    if (!context || typeof context !== 'object' || !context.resumeData) return response.status(400).json({ ok: false, error: 'Open a resume before asking NIMBUS to edit it.' })
    const document = context.document === 'letter' ? 'letter' : 'resume'
    if (document === 'letter' && (!context.letter || typeof context.letter !== 'object')) return response.status(400).json({ ok: false, error: 'Open a cover letter before asking NIMBUS to edit it.' })
    const uid = request.firebaseUser?.uid
    const pro = await isPro(uid)

    let task = null
    let run
    try {
      if (typeof body.taskId === 'string' && body.taskId) {
        task = tasks.get(body.taskId)
        if (!task || task.uid !== uid || task.document !== document || now() - task.at > TASK_TTL_MS) throw new RequestError(410, 'task_expired', 'This task has ended. Start it again from the NIMBUS menu.')
        if (task.followUps >= MAX_FOLLOW_UPS) throw new RequestError(429, 'follow_up_limit', 'This task has had all its follow-ups. Start it again from the menu.')
        // Only what the person answered counts as a new fact; NIMBUS's own question or suggestion does not.
        const followUpAnswer = typeof body.followUp?.answer === 'string' ? body.followUp.answer : ''
        run = { feature: task.feature, answers: task.answers, labels: task.labels, followUp: followUpText(task, body.followUp), followUpAnswer }
      } else {
        if (typeof body.instruction === 'string') throw new RequestError(400, 'menu_only', 'NIMBUS works from its menu now: pick a feature and answer its questions.')
        const feature = findFeature(document, body.feature)
        if (!feature || feature.engine !== 'ai') throw new RequestError(400, 'unknown_feature', 'Unknown NIMBUS feature.')
        const ctx = { resumeData: context.resumeData, letter: context.letter ?? null, selection: context.selection ?? null, job: context.job ?? null, sections: context.sections ?? {} }
        const { answers, labels } = checkAnswers(feature, body.answers, ctx)
        if (isProRun(feature, answers) && !pro) throw new RequestError(403, 'pro_required', `“${feature.label}” is part of ${BRAND.pro}.`)
        run = { feature, answers, labels, followUp: '' }
      }
    } catch (error) {
      if (error instanceof FeatureAnswerError) return response.status(400).json({ ok: false, code: 'invalid_answer', error: error.message })
      if (error instanceof RequestError) return fail(response, error)
      throw error
    }

    const resumeId = task?.resumeId ?? (typeof body.resumeId === 'string' ? body.resumeId : '')
    const limit = aiEditLimit(pro)
    let took = null
    if (uid) {
      if (!pro && !takeFreeTurn(uid)) return response.status(429).json({ ok: false, code: 'nimbus_free_limit', error: `You’ve used today’s ${freePerDay()} free NIMBUS requests. They refresh tomorrow. The Checks list and spelling still work.` })
      // A task counts once: its first result. Follow-ups after that (answers, carrying out its suggestions) are free.
      if (!task?.counted) {
        try {
          took = await usage.take(uid, resumeId, limit)
        } catch (error) {
          if (error instanceof NimbusUsageError) {
            const status = error.code === 'limit' ? 429 : 409
            const message = error.code === 'limit' ? `You’ve used all ${limit} AI edits on this resume.${pro ? '' : ` ${BRAND.pro} gives every resume ${aiEditLimit(true)}.`} The Checks list and spelling still work.` : error.message
            return response.status(status).json({ ok: false, code: error.code === 'limit' ? 'ai_edits_used' : 'not_saved', error: message, used: error.used, limit })
          }
          console.error('NIMBUS usage could not be updated:', error?.message)
          return response.status(503).json({ ok: false, error: 'Couldn’t check your AI edits right now. Please try again.' })
        }
      }
    }

    const taskId = task ? body.taskId : newId()
    const prefix = task ? `f${task.followUps + 1}-` : ''
    const stream = startNdjson(request, response)
    stream.send({ type: 'task', taskId, feature: run.feature.id })
    stream.send({ type: 'thinking', text: 'Reading your resume…' })
    try {
      const turn = document === 'letter'
        ? await planLetterTurn({ context, run })
        : await planNimbusTurn({ context, plan: pro ? 'pro' : 'free', run })
      const produced = !turn.failed && RESULT_MODES.has(turn.mode)
      let used = took?.used ?? null
      if (took && !produced) {
        used = await usage.giveBack(uid, resumeId).catch(error => { console.error('NIMBUS could not give an AI edit back:', error?.message); return took.used })
      }
      const items = (turn.items ?? []).map(item => ({ ...item, id: `${prefix}${item.id}` }))
      const record = task ?? { uid, resumeId, document, feature: run.feature, answers: run.answers, labels: run.labels, counted: false, followUps: 0, items: new Map(), at: now() }
      record.counted = record.counted || produced
      if (task) record.followUps += 1
      record.question = turn.mode === 'question' ? turn.question?.text ?? '' : ''
      items.forEach(item => record.items.set(item.id, { title: item.title, instruction: item.instruction ?? '', question: item.question?.text ?? '' }))
      record.at = now()
      remember(taskId, record)
      if (stream.closed) return

      if (turn.mode === 'edit') {
        // Parts the checks refused are listed as failed steps with a plain reason, so the person sees what wasn't done.
        stream.send({ type: 'plan', steps: [
          ...turn.steps.map((step, index) => ({ id: `${prefix}s${index + 1}`, title: step.title })),
          ...(turn.skipped ?? []).map((step, index) => ({ id: `${prefix}x${index + 1}`, title: step.title, skipped: true, note: 'I couldn’t do this part safely.' }))
        ] })
        turn.steps.forEach((step, index) => stream.send({ type: 'step', id: `${prefix}s${index + 1}`, title: step.title, operations: step.operations }))
        stream.send({ type: 'message', text: turn.message || 'Done.' })
        if (items.length) stream.send({ type: 'items', items })
      } else if (turn.mode === 'suggest') {
        stream.send({ type: 'message', text: turn.message })
        stream.send({ type: 'items', items })
      } else if (turn.mode === 'options') {
        if (turn.message) stream.send({ type: 'message', text: turn.message })
        stream.send({ type: 'options', ...turn.options })
      } else if (turn.mode === 'question') {
        stream.send({ type: 'question', text: turn.question.text, quickReplies: turn.question.quickReplies, intro: turn.message && turn.message !== turn.question.text ? turn.message : '' })
      } else {
        stream.send({ type: 'message', text: turn.message, tone: turn.tone ?? (turn.mode === 'refuse' ? 'warning' : 'neutral') })
      }
      stream.end({ type: 'done', model: turn.model, plan: pro ? 'pro' : 'free', counted: produced && Boolean(took), ...(used !== null ? { usage: { used, limit } } : {}) })
    } catch (error) {
      console.error('NIMBUS turn failed:', error?.message)
      if (took) await usage.giveBack(uid, resumeId).catch(() => {})
      stream.end({ type: 'error', message: friendlyNimbusError(error), ...(took ? { usage: { used: took.used - 1, limit } } : {}) })
    }
  })
  return router
}

export default createNimbusRouter()
