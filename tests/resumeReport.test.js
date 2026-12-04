// The report the screens show: upload and draft, spelling, and never a pass for something not checked.
import assert from 'node:assert/strict'
import { biggestGains, draftReport, misspelledIn, uploadReport } from '../src/utils/resumeReport.js'
import { ordinary, strong } from './fixtures/strengthResumes.js'

const now = new Date('2026-12-04')
const resume = strong.nurse
const text = ['Meera Iyer', resume.email, 'Summary', resume.summary, 'Experience', ...resume.experience.flatMap(job => job.bullets), 'Education', 'B.Sc Nursing', 'Skills', 'Handover'].join('\n')
const facts = { columns: false, images: false, hiddenText: false, tinyText: false }

const upload = uploadReport(resume, { metadata: { fileType: 'pdf', totalPages: 1, extractionMethod: 'ai' }, facts, text, misspelled: [], now })
assert.ok(upload.strength.score >= 85)
assert.equal(upload.readability.verdict, 'pass', JSON.stringify(upload.readability.checks.filter(item => item.status !== 'pass')))
assert.equal(upload.strength.spellingChecked, true)
// Without the file's facts (a resume reopened later) nothing about the file is claimed.
assert.equal(uploadReport(resume, { metadata: { fileType: 'pdf' }, now }).readability.verdict, 'unverified')
assert.ok(uploadReport(resume, { metadata: { fileType: 'pdf' }, facts: { ...facts, hiddenText: true }, text, now }).strength.score <= 40)
assert.equal(uploadReport(resume, { metadata: { extractionMethod: 'source-fallback' } }), null)

const template = { layout: 'single-column', atsProfile: { columns: false, images: false, contactInBody: true } }
const draft = draftReport(resume, { template, pages: 1, text, now })
assert.equal(draft.readability.verdict, 'pass')
assert.equal(draft.strength.score >= 85, true)
assert.equal(draft.strength.spellingChecked, false)
assert.equal(draftReport(resume, { template: { ...template, atsProfile: { columns: true } }, pages: 1, text, now }).readability.verdict, 'fail')
assert.ok(draftReport(resume, { template, pages: 1, text, useGlobalTextColor: true, fontColor: '#ffffff', now }).strength.score <= 40, 'white text')
// A photo only counts on a template that prints one.
assert.equal(draftReport(resume, { template, presentation: { photo: { uploaded: true } }, pages: 1, text, now }).readability.checks.find(item => item.id === 'images').status, 'pass')

const gains = biggestGains(uploadReport(ordinary.teacher, { metadata: {}, now }).strength)
assert.equal(gains.length, 3)
assert.ok(gains[0].points >= gains[2].points && gains[0].part && gains[0].why)

// Spelling: the words found, and null (not checked) when the checker cannot run.
const check = async texts => texts.map(value => (value.includes('recieve') ? [{ kind: 'Spelling', start: value.indexOf('recieve'), end: value.indexOf('recieve') + 7 }, { kind: 'Style', start: 0, end: 1 }] : []))
assert.deepEqual(await misspelledIn({ experience: [{ bullets: ['Helped patients recieve care', 'Kept records'] }] }, { check }), ['recieve'])
assert.equal(await misspelledIn(resume, { check: async () => { throw new Error('no checker') } }), null)
assert.equal(await misspelledIn(resume, { check: () => new Promise(() => {}), wait: 20 }), null)
assert.deepEqual(await misspelledIn({ experience: [] }, { check }), [])

console.log('resumeReport: all checks passed')
