// The mock interview's routes: allowance, resumable preparation, scoring, follow-ups and the report. The model is
// a fake; the database is the in-memory Firestore.
import assert from 'node:assert/strict'
import express from 'express'
import { createInterviewRouter } from '../server/routes/interview.routes.js'
import { createInterviewStore } from '../server/db/interviewStore.js'
import { createFakeFirestore } from './helpers/fakeFirestore.js'
import { CRITERIA, deliveryOf, quoted, reportFor } from '../shared/interviewScore.js'
import { scoreAnswer, tidyBlanks } from '../server/interview/scoring.js'

// ---- Delivery and quoting ----
assert.equal(deliveryOf('Yes I did.').score, 0)
assert.equal(deliveryOf(Array(120).fill('word').join(' ')).score, 2)
assert.equal(deliveryOf(`${Array(60).fill('word').join(' ')} um um um basically you know`).score, 1)
assert.equal(quoted('I called each customer before expiry.', 'called each customer'), true)
assert.equal(quoted('I called each customer before expiry.', 'visited each customer'), false)
assert.equal(CRITERIA.length * 2, 10, 'the score is out of 10')

const resume = { headline: 'Sales Executive', experience: [{ role: 'Sales Executive', company: 'Nova Insurance', startDate: 'Mar 2024', endDate: 'Present', bullets: ['Raised policy renewals by 18% by calling customers', 'Sold health insurance to walk-in customers'] }] }
const answer = 'At Nova Insurance renewals were slipping, so I called each customer two weeks before expiry and explained what would lapse. I kept a list and followed up twice with anyone unsure. Renewals rose by 18% and I would bring the same habit to this team.'
const marks = (extra = {}) => ({ relevance: { score: 2, quote: 'I called each customer two weeks before expiry' }, example: { score: 2, quote: 'I kept a list and followed up twice' }, structure: { score: 2, quote: 'renewals were slipping, so I called' }, fit: { score: 1, quote: 'bring the same habit to this team' }, worked: 'Concrete.', improve: 'Say how many calls.', better: 'At Nova Insurance I called customers before expiry, [how many] a week, and renewals rose 18%.', ...extra })
const once = data => async ({ validate, fallback }) => { for (const attempt of [1, 2]) { try { return { value: validate(data, { attempt }) } } catch (error) { if (attempt === 2) return { value: fallback(error) } } } }

const scored = await scoreAnswer({ question: 'How did you raise renewals?', answer, resume, run: once(marks()) })
assert.equal(scored.scored, true)
assert.equal(scored.total, 2 + 2 + 2 + 1 + scored.scores.delivery.score)
assert.match(scored.better, /\[how many\]/, 'a missing fact stays a blank')
// Marks must be backed by the person's own words: an unbacked one is not given, and with none backed there is no score.
const partly = await scoreAnswer({ question: 'q', answer, resume, run: once(marks({ fit: { score: 2, quote: 'I love your company so much' } })) })
assert.equal(partly.scores.fit.score, 0)
assert.equal(partly.total, 6 + partly.scores.delivery.score)
const invented4 = { score: 2, quote: 'words that were never said' }
assert.equal((await scoreAnswer({ question: 'q', answer, resume, run: once(marks({ relevance: invented4, example: invented4, structure: invented4, fit: invented4 })) })).scored, false)
assert.equal(quoted(answer, 'I called each customer … followed up twice'), true)
// The second reading has the last word on the better answer; one it cannot clean is not shown.
const reread = reply => async task => once(task.systemPrompt.startsWith('You check a rewritten') ? reply : marks())(task)
assert.equal((await scoreAnswer({ question: 'q', answer, resume, run: reread({ better: 'I called customers before expiry. [why this matters]' }) })).better, 'I called customers before expiry. [why this matters]')
assert.equal((await scoreAnswer({ question: 'q', answer, resume, run: reread({ better: 'I raised renewals by 45%.' }) })).better, '')
assert.equal((await scoreAnswer({ question: 'q', answer, resume, run: async task => once(task.systemPrompt.startsWith('You check a rewritten') ? { unsupported: ['because the team was slow'], better: 'I called customers because the team was slow.' } : marks())(task) })).better, '', 'what the checker listed cannot stay in')
// "The next two years" is not the skill Next.js.
assert.equal((await scoreAnswer({ question: 'q', answer, resume, run: reread({ better: 'Over the next two years I called customers before expiry.' }) })).better, 'Over the next two years I called customers before expiry.')
// A better answer that invents something is withheld; the score stands.
const invented = await scoreAnswer({ question: 'q', answer, resume, run: once(marks({ better: 'I raised renewals by 45% using Salesforce.' })) })
assert.equal(invented.scored, true)
assert.equal(invented.better, '')

const report = reportFor([{ question: 'A', result: scored }, { question: 'B', result: { ...scored, total: 3, scores: { ...scored.scores, structure: { score: 0 } } } }, { question: 'C', result: { scored: false } }])
assert.equal(report.scored, 2)
assert.equal(report.best.question, 'A')
assert.equal(report.weakest.question, 'B')
assert.ok(report.practise.length >= 1 && report.practise.length <= 3)

assert.equal(tidyBlanks('Errors fell.[[extra left out]] I did it [within two weeks] . [why this matters for this role]'), 'Errors fell. [what really happened] I did it [what really happened]. [why this matters for this role]')

// ---- Routes ----
const db = createFakeFirestore()
const resumes = { getResume: async (_uid, id) => { if (id !== 'resume-0000000001') throw Object.assign(new Error('missing'), { name: 'ResumeStoreError' }); return { name: 'Sales resume', data: resume } } }
const users = { getPlan: async uid => (uid === 'pro' ? { tier: 'pro', status: 'active' } : null) }
let busyOnce = true
const questions = {
  claim: 'You raised renewals by 18% at Nova Insurance. Which month do you compare that against, and what did you change?',
  gap: 'This role tracks leads in Salesforce and your page does not show it. Why should that not worry me at all?',
  opening: 'Take me through your path to selling health insurance at Nova Insurance and what brings you to Bright Life.',
  motivation: 'Why leave Nova Insurance for Bright Life while your renewals are still rising, and why now?',
  dilemma: 'A customer asks you to promise their health insurance covers something it excludes, on the last day of targets. What do you say?'
}
const run = async task => {
  const { systemPrompt, userPrompt, validate } = task
  if (systemPrompt.startsWith('You prepare')) return { value: validate({ industry: 'Insurance', interviewer: 'Branch manager', concerns: ['a', 'b', 'c'], claims: [{ ref: 'R3', why: 'x' }, { ref: 'R4', why: 'y' }], gaps: [] }) }
  if (systemPrompt.startsWith('You are a hiring panel')) return { value: validate({ verdicts: [...userPrompt.matchAll(/^(Q\d+) \[/gm)].map(match => ({ id: match[1], specific: 2, tricky: 2, realistic: 2, lawful: true })) }) }
  if (systemPrompt.includes('Decide whether a real interviewer')) return { value: validate({ followUp: 'You say you called each customer two weeks before expiry. How many calls was that for you?' }) }
  if (systemPrompt.includes('marking one answer')) return once(marks())(task)
  if (systemPrompt.startsWith('You check a rewritten')) return once({ better: 'I called customers before expiry, and renewals rose 18%. [why this matters for this role]' })(task)
  if (busyOnce) { busyOnce = false; throw Object.assign(new Error('busy'), { name: 'AIBusyError', retryAfterSeconds: 5, reason: 'tokens' }) }
  const kinds = [...systemPrompt.matchAll(/^- (\w+) \(\d+\):/gm)].map(match => match[1])
  const refs = { claim: ['R3'], gap: ['J2'], opening: ['R1'], motivation: ['J1'], dilemma: ['J1'] }
  const drafted = kinds.filter(kind => questions[kind]).map(kind => ({ kind, question: questions[kind], refs: refs[kind], difficulty: kind === 'opening' ? 1 : 3 }))
  return { value: validate({ questions: drafted.length > 1 ? drafted : [...drafted, { kind: 'x', question: 'filler', refs: [] }] }) }
}

const app = express()
app.use(express.json())
app.use((request, _response, next) => { request.firebaseUser = { uid: request.get('x-user') }; next() })
app.use('/api/interview', createInterviewRouter({ store: createInterviewStore({ getDb: () => db }), resumes, users, run }))
const server = await new Promise(resolve => { const listening = app.listen(0, '127.0.0.1', () => resolve(listening)) })
const call = async (user, method, path, body) => {
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/interview${path}`, { method, headers: { 'Content-Type': 'application/json', 'x-user': user }, body: body ? JSON.stringify(body) : undefined })
  return { status: response.status, ...(await response.json()) }
}

try {
  const start = { resumeId: 'resume-0000000001', jobText: 'Senior Sales Executive at Bright Life\nUse Salesforce to track every lead', jobTitle: 'Senior Sales Executive', company: 'Bright Life' }
  assert.equal((await call('free', 'POST', '', { resumeId: 'resume-0000000001' })).code, 'invalid', 'a job is required')
  assert.equal((await call('free', 'POST', '', { ...start, length: 'full' })).code, 'pro_required')
  assert.equal((await call('free', 'POST', '', { ...start, resumeId: 'nope' })).status, 404)

  const created = await call('free', 'POST', '', start)
  assert.equal(created.status, 201)
  const id = created.session.id
  assert.equal((await call('free', 'POST', '', start)).code, 'interview_limit', 'one a month on Free')

  // The AI is busy part-way: the next call carries on, replaying what was already done.
  const first = await call('free', 'POST', `/${id}/prepare`)
  assert.ok(first.waitSeconds >= 5, JSON.stringify(first))
  assert.equal(first.session.status, 'preparing')
  const ready = await call('free', 'POST', `/${id}/prepare`)
  assert.equal(ready.session.status, 'ready', JSON.stringify(ready.session))
  assert.equal(ready.session.current.question, questions.opening)
  assert.equal(ready.session.current.strongAnswer, undefined, 'no notes before answering')
  assert.equal((await call('other', 'GET', `/${id}`)).status, 404, 'a session belongs to its owner')

  // Next does nothing until the question is answered.
  assert.equal((await call('free', 'POST', `/${id}/next`)).session.position, 0)
  const replied = await call('free', 'POST', `/${id}/answer`, { answer })
  assert.equal(replied.session.turn.result.scored, true)
  const total = replied.session.total
  // An opening is not pressed further; a claim is, and the follow-up comes next.
  let session = (await call('free', 'POST', `/${id}/next`)).session
  assert.notEqual(session.current.kind, 'opening')
  const probed = await call('free', 'POST', `/${id}/answer`, { answer })
  assert.equal(probed.session.total, total + 1)
  session = (await call('free', 'POST', `/${id}/next`)).session
  assert.equal(session.current.followUp, true)
  // Trying again keeps every attempt's score and adds no second follow-up.
  await call('free', 'POST', `/${id}/answer`, { answer: 'Not much.' })
  const retried = await call('free', 'POST', `/${id}/answer`, { answer })
  assert.equal(retried.session.turn.attempts.length, 2)
  await call('free', 'POST', `/${id}/answer`, { answer })
  assert.equal((await call('free', 'POST', `/${id}/answer`, { answer })).code, 'attempts', 'three tries a question')
  session = (await call('free', 'POST', `/${id}/next`, { end: true })).session
  assert.equal(session.status, 'done')
  assert.equal(session.report.scored, 3)

  const list = await call('free', 'GET', '')
  assert.equal(list.sessions.length, 1)
  assert.equal(list.used, 1)
  await call('free', 'DELETE', `/${id}`)
  assert.equal((await call('free', 'GET', '')).sessions.length, 0)
  assert.equal((await call('free', 'POST', '', start)).code, 'interview_limit', 'deleting gives nothing back')
  assert.equal((await call('pro', 'POST', '', { ...start, length: 'full' })).status, 201)
  console.log('interviewRoutes: all checks passed')
} finally {
  server.close()
}
