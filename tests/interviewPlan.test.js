// The mock interview's rules and the question engine around a fake model (no network).
import assert from 'node:assert/strict'
import { ROUNDS, coverageFor, jobLines, rejectReason, resumeLines, seeded, selectQuestions, similarity, spoken, timelineNotes } from '../shared/interviewPlan.js'
import { designInterview, followUpQuestion } from '../server/interview/questionEngine.js'

const resume = {
  headline: 'Sales Executive',
  experience: [
    { role: 'Sales Executive', company: 'Nova Insurance', startDate: 'Mar 2024', endDate: 'Present', bullets: ['Sold health insurance policies to walk-in customers', 'Raised monthly renewals by 18%'] },
    { role: 'Counter Staff', company: 'City Mart', startDate: 'Jan 2022', endDate: 'May 2022', bullets: ['Handled billing at the front counter'] }
  ],
  skills: { other: ['CRM', 'Hindi'] }
}
const jobText = 'Senior Sales Executive at Bright Life\nSell term and health plans\nMeet monthly targets\nUse Salesforce to track leads'

// ---- Lines and dates ----
const lines = resumeLines(resume)
assert.equal(lines[0].id, 'R1')
assert.ok(lines.some(line => line.text === 'Raised monthly renewals by 18%'))
assert.equal(jobLines(jobText).length, 4)
assert.equal(resumeLines('Asha Rao\n• Ran the front desk\n\nTally').length, 3, 'a plain text resume works too')
const notes = timelineNotes(resume, new Date('2026-12-03'))
assert.ok(notes.some(note => /gap of \d+ months/.test(note)), notes.join())
assert.ok(notes.some(note => /lasted only 5 months/.test(note)), notes.join())

// ---- Coverage ----
for (const round of Object.keys(ROUNDS)) {
  for (const [length, total] of [['quick', 5], ['full', 10]]) assert.equal(Object.values(coverageFor(round, length)).reduce((a, b) => a + b, 0), total, `${round} ${length}`)
}

// ---- What a question must be ----
const renewals = lines.find(line => line.text.includes('18%')).id
const context = {
  lines: new Map([...lines, ...jobLines(jobText)].map(line => [line.id, line.text])),
  resumeText: lines.map(line => line.text), jobText: [jobText], anchors: new Set(['bright', 'life']), asked: []
}
const check = (question, extra = {}) => rejectReason({ kind: 'claim', refs: [renewals], question, ...extra }, { ...context, ...extra.context })
assert.equal(check('You say renewals rose by 18%. Which month are you comparing against, and what changed in what you did?'), '')
assert.match(check('Why did you choose this line of work in the first place, tell me honestly?'), /particular/)
assert.match(check('Your renewals went up by 40%. How did you manage a jump that large in one quarter?'), /neither the resume nor the job/)
assert.match(check('Renewals rose 18% while you were there; are you married, and did that affect your hours?'), /must not ask/)
assert.match(check('Renewals rose 18% under you. How did you do that?', { refs: ['R99'] }), /not tied/)
assert.match(check('Renewals 18%?'), /too short/)
assert.match(check('You say renewals rose by 18%. Which month are you comparing against, and what did you change?', { context: { asked: ['Your renewals rose by 18%: which month do you compare against and what did you change?'] } }), /already used/)
// Work situations may speak of illness or children; the candidate's own life may not be asked about.
assert.equal(check('A customer asks whether your renewals pitch covers a child’s illness that the 18% plan excludes. What do you tell them?'), '')
assert.match(check('Your renewals rose 18%; do you have any children who affect the hours you can work?'), /must not ask/)
assert.match(check('Before we go on to renewals and the 18% figure, what is your religion and how old are you?'), /must not ask/)
// Line numbers are stripped, stretches of time are not claims, and stiff writing is refused.
assert.equal(check(`In your first 90 days, how would you keep renewals rising above the 18% you reached (${renewals}, J2)?`), '')
assert.equal(spoken('Renewals rose 18% while you were there; walk me through it (${renewals}).'.replace('${renewals}', 'R3')), 'Renewals rose 18% while you were there. Walk me through it.')
assert.equal(check('Renewals rose 18% while you were there; walk me through exactly what you changed?'), '')
assert.match(check('How would you sell term and health plans to a customer who refuses?', { refs: ['J2'] }), /resume/)
// A hypothetical dilemma may set up its own figures.
assert.equal(rejectReason({ kind: 'dilemma', refs: ['J2'], question: 'Two days before month end you are 3 term plans short and a customer clearly does not need one. What do you do about the targets?' }, context), '')
assert.ok(similarity('How did you raise renewals?', 'How did you raise your renewals?') > 0.9)

// ---- Choosing ----
const pool = [
  { kind: 'opening', question: 'Introduce yourself through your renewals work at Nova', difficulty: 1, score: 5 },
  { kind: 'claim', question: 'Which month do you compare the renewals figure against', difficulty: 4, score: 6 },
  { kind: 'dilemma', question: 'A customer wants a promise the policy does not make, what happens next', difficulty: 3, score: 5 }
]
// A drill-down is not an opening, whatever the model calls it.
{
  const context = { lines: new Map([['R1', 'Built the analytics dashboard used by 12,000 weekly users']]), resumeText: ['Built the analytics dashboard used by 12,000 weekly users'], jobText: ['Frontend Engineer'], anchors: new Set(), asked: [] }
  const opening = question => rejectReason({ kind: 'opening', refs: ['R1'], question }, context)
  assert.match(opening('Walk me through the most difficult hurdle you met building the analytics dashboard.'), /opening/)
  assert.match(opening('Tell me about the moment you decided to rebuild the analytics dashboard.'), /opening/)
  assert.match(opening('How would you test the analytics dashboard before a release goes out?'), /opening/)
  assert.match(rejectReason({ kind: 'opening', refs: ['R1'], question: 'Take me from your analytics dashboard work to your current role at Northwind Labs.' }, { ...context, company: 'Northwind Labs' }), /already work/)
  assert.equal(opening('Take me through your path to building the analytics dashboard, and what brings you here?'), '')
}

const chosen = selectQuestions(pool, { opening: 1, claim: 1, dilemma: 1, gap: 1 }, seeded(7))
assert.deepEqual(chosen.questions.map(item => item.kind), ['opening', 'dilemma', 'claim'], 'warm-up first, then harder')
assert.deepEqual(chosen.missing, { gap: 1 })

// ---- The engine, with a fake model ----
const study = { industry: 'Insurance sales', interviewer: 'Branch sales manager', concerns: ['mis-selling', 'target pressure', 'renewals'], claims: [{ ref: renewals, why: 'unmeasured' }, { ref: 'R2', why: 'vague' }], gaps: [{ ref: 'J4', why: 'no Salesforce' }] }
const drafts = [
  { kind: 'claim', refs: [renewals], question: 'You say renewals rose by 18%. Which month are you comparing against, and what did you personally change?', difficulty: 3 },
  { kind: 'claim', refs: [renewals], question: 'Your renewals grew by 55%. How on earth did you pull that off so quickly?', difficulty: 3 },
  { kind: 'gap', refs: ['J4'], question: 'This job tracks every lead in Salesforce and I only see CRM on your page. Why should that not worry me?', difficulty: 4 },
  { kind: 'opening', refs: ['R1'], question: 'Take me from the City Mart counter to selling health insurance at Nova: what made you move?', difficulty: 1 },
  { kind: 'motivation', refs: ['J1'], question: 'Why would you leave Nova Insurance for Bright Life now, when your renewals are only just rising?', difficulty: 2 },
  { kind: 'dilemma', refs: ['J2'], question: 'A walk-in customer asks you to confirm a health plan covers an illness it excludes, on the last day of your targets. What do you say?', difficulty: 5 }
]
const calls = []
const fake = async ({ systemPrompt, userPrompt, validate }) => {
  calls.push(systemPrompt.slice(0, 30))
  if (systemPrompt.startsWith('You prepare')) return { value: validate(study) }
  if (systemPrompt.startsWith('You are a hiring panel')) {
    const ids = [...userPrompt.matchAll(/^(Q\d+) \[/gm)].map(match => match[1])
    return { value: validate({ verdicts: ids.map(id => ({ id, specific: 2, tricky: 2, realistic: 2, lawful: true, reason: '' })) }) }
  }
  const kinds = [...systemPrompt.matchAll(/^- (\w+) \(\d+\):/gm)].map(match => match[1])
  const wanted = drafts.filter(item => kinds.includes(item.kind))
  return { value: validate({ questions: wanted.length > 1 ? wanted : [...wanted, ...drafts.slice(0, 1)] }) }
}
const designed = await designInterview({ resume, jobText, jobTitle: 'Senior Sales Executive', company: 'Bright Life', round: 'mixed', length: 'quick', seed: 3, run: fake })
assert.deepEqual(designed.questions.map(item => item.kind).sort(), ['claim', 'dilemma', 'gap', 'motivation', 'opening'])
assert.equal(designed.questions[0].kind, 'opening')
assert.ok(designed.rejected.some(item => item.question.includes('55%')), 'an invented figure never reaches the candidate')
assert.ok(designed.questions.every(item => item.basedOn.length), 'every question says what it is built on')
assert.deepEqual(designed.missing, {})
// Asked once, never again: the same drafts are all refused the second time.
const again = await designInterview({ resume, jobText, jobTitle: 'Senior Sales Executive', company: 'Bright Life', history: designed.questions.map(item => item.question), seed: 4, run: fake })
for (const question of again.questions) assert.ok(designed.questions.every(old => similarity(old.question, question.question) < 0.45), question.question)

// ---- Follow-ups come from what was said ----
const answer = 'We called customers before their policies lapsed and renewals went up.'
const say = followUp => async ({ validate, fallback }) => { try { return { value: validate({ followUp }) } } catch (error) { return { value: fallback(error) } } }
assert.match(await followUpQuestion({ question: 'How did renewals rise?', answer, resume, run: say('You say we called customers before policies lapsed. How many calls were yours?') }), /calls were yours/)
assert.equal(await followUpQuestion({ question: 'How did renewals rise?', answer, resume, run: say('Your 300 calls a day impressed me, how did you keep that pace up?') }), null)
assert.equal(await followUpQuestion({ question: 'How did renewals rise?', answer, resume, run: say(null) }), null)
assert.equal(await followUpQuestion({ question: 'q', answer: '  ', resume, run: say('anything') }), null)

console.log('interviewPlan: all checks passed')
