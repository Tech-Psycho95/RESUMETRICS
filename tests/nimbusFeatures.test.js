// The NIMBUS tool catalogue (shared/nimbusFeatures.js) and the before-and-after review (shared/reviewChanges.js).
import assert from 'node:assert/strict'
import {
  RESUME_FEATURES, LETTER_FEATURES, FeatureAnswerError,
  answerFromSelection, answerLog, checkAnswers, choicesFor, featureAvailability, featureInstruction, findFeature, isProRun, personWords, questionsToAsk
} from '../shared/nimbusFeatures.js'
import { CONTENT_OPERATIONS } from '../shared/nimbusPlan.js'
import { RESUME_CONTENT_OPERATIONS } from '../shared/nimbusResumeOps.js'
import { LETTER_OPERATIONS } from '../shared/letterPlan.js'
import { createLetter } from '../shared/letterModel.js'
import { asReview } from '../shared/reviewChanges.js'
import { runLocalFeature } from '../src/nimbus/localFeatures.js'

const resume = () => ({
  fullName: 'Asha Rao', headline: 'Frontend Developer', summary: 'Developer who builds dashboards.',
  experience: [{ role: 'Intern', company: 'Acme', bullets: ['Builds the admin dashboard', 'Wrote tests.'] }, { role: 'Developer', company: 'Northwind', bullets: [] }],
  projects: [], education: [], skills: {}
})
const ctx = (extra = {}) => ({ resumeData: resume(), ...extra })
const letter = { ...createLetter(), paragraphs: [{ id: 'p1', kind: 'opening', text: 'Hello Northwind.' }, { id: 'p2', kind: 'closing', text: 'Thanks for reading.' }] }

// ---- Catalogue shape: a few tools, each well formed ----
assert.deepEqual(RESUME_FEATURES.filter(feature => !feature.hidden).map(feature => feature.id), ['tailor', 'ats-ready', 'fix-english', 'improve-bullets', 'results-first', 'strongest-first', 'headline', 'summary', 'add-notes', 'one-page'])
assert.deepEqual(LETTER_FEATURES.map(feature => feature.id), ['letter-write', 'letter-rewrite'])
const RESUME_OPS = new Set([...CONTENT_OPERATIONS, ...RESUME_CONTENT_OPERATIONS])
for (const [features, ops] of [[RESUME_FEATURES, RESUME_OPS], [LETTER_FEATURES, LETTER_OPERATIONS]]) {
  for (const feature of features) {
    assert.ok(['local', 'ai'].includes(feature.engine) && ['free', 'pro'].includes(feature.tier) && feature.label && feature.blurb, feature.id)
    if (feature.engine === 'local') {
      const run = runLocalFeature(feature.id, { resumeData: { headline: 'Nurse ⭐', experience: [], skills: {} } })
      assert.ok(run.action || run.operations.length, feature.id)
      continue
    }
    assert.ok(['edit', 'suggest'].includes(feature.mode), `${feature.id}: mode`)
    assert.equal(feature.review, true, `${feature.id}: nothing is applied unseen`)
    for (const op of feature.ops) assert.ok(ops.has(op), `${feature.id}: ${op}`)
    for (const need of feature.needs ?? []) assert.ok(featureAvailability({ needs: [need] }, {}).reason, `${feature.id}: ${need}`)
  }
}

// ---- Free and Pro ----
const improve = findFeature('resume', 'improve-bullets')
assert.equal(isProRun(improve, { scope: 'whole' }), true)
assert.equal(isProRun(improve, { scope: 'entry' }), false)
assert.equal(isProRun(findFeature('letter', 'letter-rewrite'), { scope: 'whole' }), true)
assert.equal(findFeature('resume', 'tailor').tier, 'pro')
assert.equal(findFeature('letter', 'letter-write').tier, 'pro')

// ---- Questions and answers ----
assert.deepEqual(questionsToAsk(improve, { scope: 'bullet' }).map(question => question.id), ['scope', 'bullet'])
assert.deepEqual(questionsToAsk(findFeature('letter', 'letter-rewrite'), { scope: 'new' }).map(question => question.id), ['scope', 'about'])
assert.deepEqual(questionsToAsk(findFeature('letter', 'letter-rewrite'), { scope: 'whole' }).map(question => question.id), ['scope', 'how'])
const selected = { selection: { path: 'experience.0.bullets.1' } }
assert.equal(answerFromSelection(improve.questions[0], selected), 'bullet')
assert.equal(answerFromSelection(improve.questions[1], selected), 'experience.0.bullets.1')
assert.equal(answerFromSelection(findFeature('letter', 'letter-rewrite').questions[1], { letter, selection: { path: 'letter.paragraph.p2' } }), '1')
assert.deepEqual(choicesFor(improve.questions[2], ctx()).map(option => option.value), ['experience.0'], 'only entries with bullets')
assert.throws(() => checkAnswers(improve, { scope: 'bullet', bullet: 'experience.0.bullets.9' }, ctx()), FeatureAnswerError)
assert.throws(() => checkAnswers(findFeature('resume', 'summary'), { role: 'x'.repeat(81), length: '1 line' }, ctx()), FeatureAnswerError)
const checked = checkAnswers(improve, { scope: 'bullet', bullet: 'experience.0.bullets.1' }, ctx())
assert.match(featureInstruction(improve, checked.answers, checked.labels), /experience\.0\.bullets\.1.*Wrote tests/)
assert.deepEqual(answerLog(improve, { scope: 'entry', entry: 'experience.0' }, ctx()).map(row => row.answer), ['One role or project', 'Intern at Acme'])
// Only typed words count as the person's own facts.
assert.deepEqual(personWords(findFeature('resume', 'summary'), { role: 'Data Analyst', length: '2 lines' }), ['Data Analyst'])

// Every AI tool builds its request.
for (const [document, features] of [['resume', RESUME_FEATURES], ['letter', LETTER_FEATURES]]) {
  for (const feature of features.filter(item => item.engine === 'ai')) {
    const context = document === 'letter' ? ctx({ letter }) : ctx()
    const answers = {}
    for (const question of feature.questions) {
      if (!questionsToAsk(feature, answers).includes(question)) continue
      answers[question.id] = question.kind === 'text' ? 'Mentored two interns' : choicesFor(question, context).find(option => !option.pro)?.value ?? 'Developer'
    }
    const run = checkAnswers(feature, answers, context)
    const request = featureInstruction(feature, run.answers, run.labels)
    assert.ok(request.length > 15 && !request.includes('undefined'), `${feature.id}: ${request}`)
  }
}

// ---- Review: a direct edit becomes suggestions that show before and after ----
const reviewed = asReview({ mode: 'edit', message: '', steps: [{ title: 'Rewrite', operations: [{ type: 'set_field', target: 'summary', value: 'Builds support dashboards.' }] }] }, { resumeData: resume() })
assert.equal(reviewed.mode, 'suggest')
assert.deepEqual(reviewed.items[0].changes, [{ before: 'Developer who builds dashboards.', after: 'Builds support dashboards.' }])
const letterReview = asReview({ mode: 'edit', steps: [{ title: 'Shorter', operations: [{ type: 'set_paragraph', index: 1, text: 'Thank you.' }] }] }, { resumeData: resume(), letter })
assert.deepEqual(letterReview.items[0].changes, [{ before: 'Thanks for reading.', after: 'Thank you.' }])
assert.equal(asReview({ mode: 'conversation', message: 'Nothing to do.' }, {}).mode, 'conversation')

console.log('nimbusFeatures: all checks passed')
