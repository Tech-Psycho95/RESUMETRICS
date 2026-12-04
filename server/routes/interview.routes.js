// The mock interview. A session is prepared (the question engine), then answered one question at a time.
// Preparing takes several AI calls: each answer is kept on the session, so when the AI is busy or a request would run
// too long, the browser simply calls again and the work carries on where it stopped.
import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { runStructuredTask } from '../ai/runTask.js'
import { designInterview, followUpQuestion } from '../interview/questionEngine.js'
import { scoreAnswer } from '../interview/scoring.js'
import { InterviewStoreError, interviewStore } from '../db/interviewStore.js'
import { resumeStore } from '../db/resumeStore.js'
import { userStore } from '../db/userStore.js'
import { usageDay } from '../ai/usage.js'
import { INTERVIEWS_PER_MONTH, isProPlan } from '../../shared/plans.js'
import { ROUNDS } from '../../shared/interviewPlan.js'
import { reportFor } from '../../shared/interviewScore.js'

const MAX_FOLLOW_UPS = 2
// Each marking is an AI call, so one question can be answered this many times.
const MAX_ATTEMPTS = 3
const PREPARE_BUDGET_MS = 35_000
const FOLLOWED_UP = new Set(['claim', 'ownership', 'tradeoff', 'gap', 'behaviour', 'motivation', 'dilemma'])
const text = (value, max) => String(value ?? '').trim().slice(0, max)

class Pause extends Error { constructor(wait) { super('pause'); this.wait = wait } }
const isBusy = error => error?.name === 'AIBusyError'
const busyFor = error => (error.reason === 'daily' ? null : Math.min(90, Math.ceil(error.retryAfterSeconds ?? 30) + 2))

// Runs each AI step once: a step already answered is replayed from the session (as the model's own JSON).
function remembered(session, run, started, now) {
  let step = 0
  return async task => {
    if (step < session.cache.length) return { value: task.validate(JSON.parse(session.cache[step++]), { attempt: 2 }) }
    if (now() - started > PREPARE_BUDGET_MS) throw new Pause(0)
    let raw
    const result = await run({ ...task, validate: (data, meta) => { const value = task.validate(data, meta); raw = data; return value } })
    session.cache.push(JSON.stringify(raw))
    step += 1
    return result
  }
}

// What the browser may see: never the notes on a question that has not been answered yet.
const shownQuestion = (item, answered) => ({
  question: item.question, kind: item.kind, followUp: Boolean(item.followUp),
  ...(answered ? { testing: item.testing ?? '', strongAnswer: item.strongAnswer ?? '' } : {})
})
function publicSession(session) {
  const current = session.questions[session.position]
  const turn = session.turns.find(item => item.index === session.position)
  return {
    id: session.id, status: session.status, createdAt: session.createdAt, resumeName: session.resumeName,
    jobTitle: session.input.jobTitle, company: session.input.company, round: session.input.round, roundLabel: ROUNDS[session.input.round]?.label ?? 'Mixed',
    length: session.input.length, toughness: session.input.toughness, feedbackAtEnd: session.input.feedbackAtEnd,
    interviewer: session.interviewer ?? '', stage: session.stage ?? '', error: session.error ?? '',
    position: session.position, total: session.questions.length,
    current: session.status === 'ready' && current ? shownQuestion(current, Boolean(turn)) : null,
    turn: turn ?? null,
    turns: session.status === 'done' ? session.turns : [],
    report: session.status === 'done' ? reportFor(session.turns) : null
  }
}
const summary = session => ({
  id: session.id, status: session.status, createdAt: session.createdAt, jobTitle: session.input.jobTitle, company: session.input.company,
  resumeName: session.resumeName, answered: session.turns.length, total: session.questions.length, average: reportFor(session.turns).average
})

/**
 * Mount behind sign-in with a JSON body parser. aiGuard: the per-user limits and usage tracking for the calls that
 * reach the model. Everything else is injectable for tests.
 */
export function createInterviewRouter({ store = interviewStore, resumes = resumeStore, users = userStore, run = runStructuredTask, aiGuard = [], now = () => Date.now(), newId = randomUUID } = {}) {
  const router = Router()
  const month = () => usageDay(now()).slice(0, 7)
  const planOf = async uid => {
    try { return isProPlan(await users.getPlan(uid), now()) } catch (error) { console.error('Interview could not read the plan:', error?.message); return false }
  }
  const handle = action => async (request, response) => {
    try {
      await action(request, response, request.firebaseUser.uid)
    } catch (error) {
      if (error instanceof InterviewStoreError) return response.status(error.code === 'limit' ? 429 : 404).json({ ok: false, code: error.code === 'limit' ? 'interview_limit' : error.code, error: error.message })
      if (error?.name === 'ResumeStoreError') return response.status(404).json({ ok: false, code: 'not_found', error: 'That resume is not saved any more.' })
      console.error('Interview request failed:', error?.message)
      response.status(500).json({ ok: false, error: 'That didn’t work. Please try again.' })
    }
  }
  const refuse = (response, status, code, message) => response.status(status).json({ ok: false, code, error: message })

  router.get('/', handle(async (_request, response, uid) => {
    const pro = await planOf(uid)
    const [used, all] = await Promise.all([store.used(uid, month()), store.list(uid)])
    response.json({ ok: true, pro, used, limit: INTERVIEWS_PER_MONTH[pro ? 'pro' : 'free'], sessions: all.map(summary) })
  }))

  router.get('/:id', handle(async (request, response, uid) => response.json({ ok: true, session: publicSession(await store.get(uid, request.params.id)) })))

  router.delete('/:id', handle(async (request, response, uid) => { await store.remove(uid, request.params.id); response.json({ ok: true }) }))

  router.post('/', handle(async (request, response, uid) => {
    const body = request.body ?? {}
    const jobText = text(body.jobText, 6000)
    const jobTitle = text(body.jobTitle, 100)
    const company = text(body.company, 100)
    if (!jobText && !jobTitle) return refuse(response, 400, 'invalid', 'Say which job the interview is for: paste the post or type the role.')
    const round = ROUNDS[body.round] ? body.round : 'mixed'
    const length = body.length === 'full' ? 'full' : 'quick'
    const toughness = ['friendly', 'tough'].includes(body.toughness) ? body.toughness : 'neutral'
    const pro = await planOf(uid)
    if (length === 'full' && !pro) return refuse(response, 403, 'pro_required', 'A full interview is part of Pro. A quick one is free.')
    const resume = await resumes.getResume(uid, text(body.resumeId, 64))
    // Questions already asked in earlier sessions are never asked again.
    const history = (await store.list(uid)).flatMap(session => session.questions.map(item => item.question)).slice(0, 40)
    const takenFor = month()
    await store.take(uid, takenFor, INTERVIEWS_PER_MONTH[pro ? 'pro' : 'free'])
    const session = {
      id: newId(), createdAt: now(), status: 'preparing', stage: 'study', month: takenFor,
      resumeName: text(resume.name, 120), resume: resume.data, history,
      input: { jobText, jobTitle, company, round, length, toughness, feedbackAtEnd: Boolean(body.feedbackAtEnd) },
      seed: Math.floor(now() % 2 ** 31), cache: [], questions: [], turns: [], position: 0
    }
    await store.save(uid, session)
    response.status(201).json({ ok: true, session: publicSession(session) })
  }))

  router.post('/:id/prepare', ...aiGuard, handle(async (request, response, uid) => {
    const session = await store.get(uid, request.params.id)
    if (session.status !== 'preparing') return response.json({ ok: true, session: publicSession(session) })
    const { input } = session
    try {
      const designed = await designInterview({
        resume: session.resume, jobText: input.jobText, jobTitle: input.jobTitle, company: input.company, round: input.round, length: input.length,
        toughness: input.toughness, history: session.history, seed: session.seed, now: new Date(session.createdAt),
        run: remembered(session, run, now(), now), onStage: stage => { session.stage = stage }
      })
      if (designed.questions.length < 3) throw new Error('too few questions survived')
      Object.assign(session, { status: 'ready', stage: '', questions: designed.questions.map(({ id: _id, score: _score, ...item }) => item), interviewer: designed.study.interviewer, cache: [], history: [] })
      await store.save(uid, session)
      return response.json({ ok: true, session: publicSession(session) })
    } catch (error) {
      if (error instanceof Pause || (isBusy(error) && busyFor(error) !== null)) {
        await store.save(uid, session)
        return response.json({ ok: true, waitSeconds: error instanceof Pause ? error.wait : busyFor(error), session: publicSession(session) })
      }
      console.error('Interview could not be prepared:', error?.message)
      session.status = 'failed'
      session.error = isBusy(error) ? 'The AI has reached today’s limit. Try again tomorrow.' : 'Good enough questions could not be written this time. This interview was not counted.'
      session.cache = []
      await store.save(uid, session)
      await store.giveBack(uid, session.month)
      return response.json({ ok: true, session: publicSession(session) })
    }
  }))

  router.post('/:id/answer', ...aiGuard, handle(async (request, response, uid) => {
    const session = await store.get(uid, request.params.id)
    const current = session.questions[session.position]
    const answer = text(request.body?.answer, 4000)
    if (session.status !== 'ready' || !current) return refuse(response, 409, 'finished', 'This interview is over.')
    if (!answer) return refuse(response, 400, 'invalid', 'Type your answer first.')
    const previous = session.turns.find(item => item.index === session.position)
    if ((previous?.attempts.length ?? 0) >= MAX_ATTEMPTS) return refuse(response, 409, 'attempts', 'That question has had its three tries.')
    let result
    try {
      result = await scoreAnswer({ question: current.question, answer, resume: session.resume, jobText: session.input.jobText || session.input.jobTitle, run })
    } catch (error) {
      if (isBusy(error) && busyFor(error) !== null) return response.json({ ok: true, waitSeconds: busyFor(error), session: publicSession(session) })
      throw error
    }
    const attempts = [...(previous?.attempts ?? []), result.scored ? result.total : null]
    const turn = { index: session.position, question: current.question, kind: current.kind, answer, result, attempts }
    session.turns = [...session.turns.filter(item => item.index !== session.position), turn].sort((a, b) => a.index - b.index)

    // A real interviewer presses further, at most twice on one subject. A busy AI just means no follow-up.
    const depth = current.depth ?? 0
    if (!previous && depth < MAX_FOLLOW_UPS && FOLLOWED_UP.has(current.kind)) {
      const next = await followUpQuestion({ question: current.question, answer, resume: session.resume, jobText: session.input.jobText, asked: session.questions.map(item => item.question), toughness: session.input.toughness, run })
        .catch(error => { console.warn('No follow-up this time:', error?.message); return null })
      if (next) session.questions.splice(session.position + 1, 0, { question: next, kind: current.kind, followUp: true, depth: depth + 1, testing: 'Presses on your last answer.', strongAnswer: '' })
    }
    await store.save(uid, session)
    response.json({ ok: true, session: publicSession(session) })
  }))

  router.post('/:id/next', handle(async (request, response, uid) => {
    const session = await store.get(uid, request.params.id)
    if (session.status !== 'ready') return response.json({ ok: true, session: publicSession(session) })
    // "End the interview" finishes early; otherwise only an answered question can be left.
    if (request.body?.end) session.position = session.questions.length
    else if (session.turns.some(item => item.index === session.position)) session.position += 1
    if (session.position >= session.questions.length) session.status = 'done'
    await store.save(uid, session)
    response.json({ ok: true, session: publicSession(session) })
  }))

  return router
}
