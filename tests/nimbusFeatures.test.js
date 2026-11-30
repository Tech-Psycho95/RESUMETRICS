// The NIMBUS feature catalogue (shared/nimbusFeatures.js) and the Instant features (src/nimbus/localFeatures.js,
// src/coverLetter/localLetterFeatures.js): every feature is well formed, its answers are checked, its AI request
// builds, and every Instant feature produces operations the editor's applier accepts.
import assert from 'node:assert/strict'
import {
  RESUME_FEATURES, LETTER_FEATURES, RESUME_CATEGORIES, LETTER_CATEGORIES, FeatureAnswerError,
  answerFromSelection, answerLog, checkAnswers, choicesFor, featureAvailability, featureForFinding, featureInstruction, findFeature, isProRun, questionsToAsk
} from '../shared/nimbusFeatures.js'
import { CONTENT_OPERATIONS, STYLE_OPERATIONS } from '../shared/nimbusPlan.js'
import { LAYOUT_OPERATIONS, RESUME_CONTENT_OPERATIONS, SECTION_OPERATIONS } from '../shared/nimbusResumeOps.js'
import { LETTER_OPERATIONS } from '../shared/letterPlan.js'
import { applyNimbusOperations } from '../src/nimbus/applyNimbusOperations.js'
import { runLocalFeature, movesFor, LEVEL_ORDERS } from '../src/nimbus/localFeatures.js'
import { runLocalLetterFeature, letterSuggestions } from '../src/coverLetter/localLetterFeatures.js'
import { applyLetterOperations, createLetter } from '../shared/letterModel.js'
import { lintResume } from '../shared/resumeLint.js'

const RESUME_OPS = new Set([...CONTENT_OPERATIONS, ...RESUME_CONTENT_OPERATIONS, ...SECTION_OPERATIONS, ...LAYOUT_OPERATIONS, ...STYLE_OPERATIONS])
const KINDS = new Set(['choice', 'text', 'entry', 'section', 'bullet', 'paragraph'])

const resume = () => ({
  fullName: 'Asha Rao', email: 'asha@example.com', phone: '+91 98765 43210', headline: 'Frontend Developer', summary: 'Developer who builds dashboards.',
  links: [{ label: 'GitHub', url: 'https://github.com/asha' }, { label: 'WhatsApp', url: 'https://wa.me/919876543210' }, { label: 'Code', url: 'github.com/asha/' }],
  experience: [
    { role: 'Intern', company: 'Acme', startDate: 'Jan 2023', endDate: '03/2023', bullets: ['Builds the admin dashboard', 'Wrote tests.'] },
    { role: 'Developer', company: 'Northwind', startDate: 'May 2024', endDate: 'Current', bullets: ['Shipped search', 'Cut load time 40%'] }
  ],
  projects: [{ name: 'TaskFlow', description: '', techStack: ['React'], bullets: ['Built the board view'], links: [] }],
  education: [{ degree: 'B.Tech', institution: 'Polaris', startDate: '2022', endDate: '2026', details: [] }],
  skills: { languages: ['JavaScript', 'Python'], frameworks: ['React'], tools: ['Git', 'git'], databases: [], softSkills: [], other: [] },
  certifications: [], achievements: [], languages: []
})
const ctx = (extra = {}) => ({ resumeData: resume(), sections: {}, ...extra })

// ---- Catalogue shape ----
assert.equal(RESUME_FEATURES.length, 58, 'the resume menu has the 58 planned features')
assert.equal(LETTER_FEATURES.length, 15, 'the letter menu has the 15 planned features')
for (const [features, categories, ops] of [[RESUME_FEATURES, RESUME_CATEGORIES, RESUME_OPS], [LETTER_FEATURES, LETTER_CATEGORIES, LETTER_OPERATIONS]]) {
  const ids = new Set()
  for (const feature of features) {
    assert.ok(!ids.has(feature.id), `duplicate id ${feature.id}`)
    ids.add(feature.id)
    assert.ok(categories.some(category => category.id === feature.category), `${feature.id}: unknown category`)
    assert.ok(['local', 'ai'].includes(feature.engine), `${feature.id}: engine`)
    assert.ok(['free', 'pro'].includes(feature.tier), `${feature.id}: tier`)
    assert.ok(feature.label && feature.blurb, `${feature.id}: label and blurb`)
    for (const question of feature.questions) assert.ok(KINDS.has(question.kind), `${feature.id}.${question.id}: kind`)
    if (feature.engine === 'ai') {
      assert.ok(['edit', 'suggest', 'options'].includes(feature.mode), `${feature.id}: mode`)
      assert.equal(typeof feature.prompt, 'function', `${feature.id}: prompt`)
      if (feature.ops) for (const op of feature.ops) assert.ok(ops.has(op), `${feature.id}: ${op} is not a known operation`)
    } else {
      assert.equal(feature.tier, 'free', `${feature.id}: Instant features are free for everyone`)
    }
    // Pro features are the whole-document ones; nothing Instant or single-target is Pro.
    for (const need of feature.needs ?? []) assert.ok(featureAvailability({ needs: [need] }, {}).reason, `${feature.id}: need ${need} has a reason`)
  }
}
const counts = features => ({ local: features.filter(f => f.engine === 'local').length, free: features.filter(f => f.engine === 'ai' && f.tier === 'free').length, pro: features.filter(f => f.tier === 'pro').length })
// "Fix tense" runs on the editor's own tense check, so it is Instant (the plan had it as AI Pro).
assert.deepEqual(counts(RESUME_FEATURES), { local: 20, free: 22, pro: 16 })
assert.deepEqual(counts(LETTER_FEATURES), { local: 4, free: 6, pro: 5 })

// ---- Availability and choices ----
assert.equal(featureAvailability(findFeature('resume', 'summary-rewrite'), ctx({ resumeData: { ...resume(), summary: '' } })).ok, false)
assert.equal(featureAvailability(findFeature('resume', 'tailor'), ctx()).reason, 'Analyse a job (or paste the job post) first.')
assert.equal(featureAvailability(findFeature('resume', 'tailor'), ctx({ job: { title: 'Dev' } })).ok, true)
assert.deepEqual(choicesFor(findFeature('resume', 'bullets-order').questions[0], ctx()).map(option => option.value), ['experience.0', 'experience.1'], 'entries with 2+ bullets only')
assert.deepEqual(choicesFor(findFeature('resume', 'summary-write').questions[0], ctx()).map(option => option.value), ['Frontend Developer', 'Intern', 'Developer'])
assert.equal(choicesFor(findFeature('resume', 'spelling').questions[0], ctx()).find(option => option.value === 'selected').disabled, true, 'needs a selection')
assert.equal(answerFromSelection(findFeature('resume', 'bullet-rewrite').questions[0], { selection: { path: 'projects.0.bullets.0' } }), 'projects.0.bullets.0')
const letter = { ...createLetter(), paragraphs: [{ id: 'p1', kind: 'opening', text: 'Hello Northwind.' }, { id: 'p2', kind: 'closing', text: 'Thanks for reading.' }] }
assert.equal(answerFromSelection(findFeature('letter', 'letter-rewrite').questions[0], { letter, selection: { path: 'letter.paragraph.p2' } }), '1')
assert.deepEqual(questionsToAsk(findFeature('resume', 'spelling'), { scope: 'section' }).map(question => question.id), ['scope', 'section'])
assert.deepEqual(questionsToAsk(findFeature('resume', 'spelling'), { scope: 'whole' }).map(question => question.id), ['scope'])

// ---- Answer checks (the server's view) ----
const throwsAnswer = (feature, answers, extra) => assert.throws(() => checkAnswers(findFeature('resume', feature), answers, ctx(extra)), FeatureAnswerError)
throwsAnswer('summary-shorten', { length: '9 lines' })
throwsAnswer('bullets-order', { entry: 'projects.0' }, undefined)
throwsAnswer('bullet-rewrite', { bullet: 'experience.0.bullets.9', how: 'Shorter' })
throwsAnswer('summary-role', { role: 'x'.repeat(81) })
throwsAnswer('spelling', { scope: 'selected' })
const checked = checkAnswers(findFeature('resume', 'bullet-rewrite'), { bullet: 'experience.1.bullets.1', how: 'Shorter' }, ctx())
assert.equal(checked.labels.bullet, 'Cut load time 40%')
assert.match(featureInstruction(findFeature('resume', 'bullet-rewrite'), checked.answers, checked.labels), /experience\.1\.bullets\.1.*Cut load time 40%/)
assert.equal(checkAnswers(findFeature('resume', 'summary-write'), { role: 'Data Analyst', length: '2 lines' }, ctx()).answers.role, 'Data Analyst', 'roles may be typed')
assert.equal(isProRun(findFeature('resume', 'spelling'), { scope: 'whole' }), true)
assert.equal(isProRun(findFeature('resume', 'spelling'), { scope: 'section' }), false)
assert.deepEqual(answerLog(findFeature('resume', 'bullets-entry'), { entry: 'experience.1' }, ctx()), [{ question: 'Which role or project?', answer: 'Developer at Northwind' }])

// Every AI feature builds its request from sample answers that pass the checks.
const sampleAnswers = (feature, context) => {
  const answers = {}
  for (const question of feature.questions) {
    if (question.when && !Object.entries(question.when).every(([key, value]) => answers[key] === value)) continue
    if (question.kind === 'text') { answers[question.id] = 'Mentored two interns'; continue }
    const option = choicesFor(question, context).find(item => !item.disabled && !item.pro)
    answers[question.id] = option?.value ?? 'Developer'
  }
  return answers
}
for (const feature of [...RESUME_FEATURES, ...LETTER_FEATURES].filter(item => item.engine === 'ai')) {
  const document = LETTER_FEATURES.includes(feature) ? 'letter' : 'resume'
  const context = { ...ctx({ job: { title: 'Frontend Developer', company: 'Northwind' } }), ...(document === 'letter' ? { letter } : {}) }
  const { answers, labels } = checkAnswers(feature, sampleAnswers(feature, context), context)
  const request = featureInstruction(feature, answers, labels)
  assert.ok(request.length > 15 && !request.includes('undefined'), `${feature.id}: request builds (${request})`)
}

// ---- Local checks map onto menu features ----
for (const finding of lintResume(resume())) {
  const id = featureForFinding(finding.id)
  if (id) assert.ok(findFeature('resume', id), `${finding.id} → ${id}`)
}

// ---- Instant resume features ----
const apply = (operations, state = { resumeData: resume(), presentation: {} }) => applyNimbusOperations(state, operations, { elementIds: ['section.experience.heading', 'section.skills.heading', 'summary'] })
const local = (id, answers = {}, extra = {}) => runLocalFeature(id, answers, ctx(extra))
for (const feature of RESUME_FEATURES.filter(item => item.engine === 'local')) {
  const result = local(feature.id, sampleAnswers(feature, ctx()), { selection: { id: 'summary', path: 'summary' }, style: { baseSize: 13.5 } })
  if (result.action) { assert.equal(feature.id, 'letter'); continue }
  assert.ok(Array.isArray(result.operations), `${feature.id}: returns operations`)
  if (result.operations.some(op => op.type !== 'fit_one_page')) assert.ok(apply(result.operations).changed, `${feature.id}: changes the resume`)
}
let result = local('links-tidy')
assert.deepEqual(result.operations.map(op => op.linkIndex), [2, 1], 'the repeated GitHub link and the WhatsApp copy of the phone number')
assert.deepEqual(apply(result.operations).resumeData.links.map(link => link.label), ['GitHub'])
result = local('tense')
assert.equal(apply(result.operations).resumeData.experience[0].bullets[0], 'Built the admin dashboard')
result = local('dates', { style: 'Mon YYYY' })
assert.deepEqual(apply(result.operations).resumeData.experience.map(item => [item.startDate, item.endDate]), [['Jan 2023', 'Mar 2023'], ['May 2024', 'Current']])
assert.equal(apply(local('present', { word: 'Present' }).operations).resumeData.experience[1].endDate, 'Present')
assert.deepEqual(apply(local('punctuation', { stops: 'none' }).operations).resumeData.experience[0].bullets, ['Builds the admin dashboard', 'Wrote tests'])
assert.deepEqual(apply(local('punctuation', { stops: 'stops' }).operations).resumeData.projects[0].bullets, ['Built the board view.'])
assert.deepEqual(apply(local('skills-dedupe').operations).resumeData.skills.tools, ['Git'])
assert.deepEqual(apply(local('entries-newest', { section: 'experience' }).operations).resumeData.experience.map(item => item.company), ['Northwind', 'Acme'])
assert.deepEqual(local('entries-newest', { section: 'education' }).operations, [], 'already in order')
assert.deepEqual(movesFor('projects', [{ name: 'A' }, { name: 'B' }, { name: 'C' }], [2, 0, 1]).map(op => [op.itemIndex, op.toIndex]), [[2, 0]])
assert.equal(apply(local('entry-remove', { entry: 'experience.0' }).operations).resumeData.experience.length, 1)
assert.deepEqual(local('entry-remove', { entry: 'projects.0' }).operations, [{ type: 'hide_section', section: 'projects' }], 'the only entry hides its section instead')
assert.equal(apply(local('education-add', { degree: 'Class XII', institution: 'DPS', years: '2022' }).operations).resumeData.education[1].endDate, '2022')
assert.deepEqual(apply(local('education-add', { degree: 'M.Tech', institution: 'IIT', years: '2026 – 2028' }).operations).resumeData.education[1].startDate, '2026')
assert.deepEqual(apply(local('sections-level', { level: 'Student' }).operations).presentation.sections.order.slice(0, 2), LEVEL_ORDERS.Student.slice(0, 2))
assert.equal(apply(local('section-toggle', { section: 'skills' }).operations).presentation.sections.hidden.skills, true)
assert.equal(local('section-toggle', { section: 'skills' }, { sections: { hidden: { skills: true } } }).operations[0].type, 'show_section')
assert.deepEqual(apply(local('certifications-add', { items: 'AWS CCP\nGoogle Data Analytics' }).operations).resumeData.certifications, ['AWS CCP', 'Google Data Analytics'])
assert.equal(local('text-size', { size: 'smaller' }, { style: { baseSize: 12 } }).operations.length, 0, 'never below 9pt')
assert.equal(local('text-size', { size: 'bigger' }, { style: { baseSize: 13.5 } }).operations[0].baseSize, 14.5)
assert.equal(local('spacing', { feel: 'crowded' }).operations[0].density, 'spacious')
assert.equal(local('reset-format', { scope: 'selected' }).operations.length, 0, 'needs a selection')
assert.equal(local('link-add', { url: 'linkedin.com/in/asha', label: 'LinkedIn' }).operations[0].type, 'append_link')
assert.equal(apply(local('link-add', { url: 'linkedin.com/in/asha', label: 'LinkedIn' }).operations).resumeData.links.length, 4)

// ---- Instant letter features ----
const letterState = { letter, resumeData: resume() }
let letterResult = runLocalLetterFeature('letter-address', { name: 'Priya Shah', title: 'Engineering Manager', company: 'Northwind' })
let applied = applyLetterOperations(letterState, letterResult.operations).letter
assert.equal(applied.recipient.name, 'Priya Shah')
assert.equal(applied.salutation, 'Dear Priya Shah,')
assert.equal(applied.signoff, 'Yours sincerely,')
applied = applyLetterOperations(letterState, runLocalLetterFeature('letter-address', { company: 'Northwind' }).operations).letter
assert.equal(applied.salutation, 'Dear Hiring Manager,')
assert.equal(applied.signoff, 'Yours faithfully,')
letterResult = runLocalLetterFeature('letter-subject', { subject: 'Application for Frontend Developer' })
applied = applyLetterOperations(letterState, letterResult.operations).letter
assert.equal(applied.showSubject, true)
assert.deepEqual(runLocalLetterFeature('letter-spacing', { feel: 'crowded' }).operations, [{ type: 'set_letter_spacing', spacing: 'spacious' }])
assert.deepEqual(runLocalLetterFeature('letter-fit').operations, [{ type: 'fit_one_page' }])
assert.deepEqual(letterSuggestions({ suggestFrom: 'subject' }, { role: 'Designer' })[0], 'Application for Designer')

console.log('nimbusFeatures: all checks passed')
