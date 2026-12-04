// Section headings and their order (shared/sectionHeadings.js).
import assert from 'node:assert/strict'
import { followsStandardOrder, headingsInText, presentSections, sectionForHeading } from '../shared/sectionHeadings.js'

assert.equal(sectionForHeading('WORK EXPERIENCE:'), 'experience')
assert.equal(sectionForHeading('Skills & Tools'), 'skills')
assert.equal(sectionForHeading('My Journey'), null)
assert.deepEqual(headingsInText('Asha Rao\nPROFESSIONAL SUMMARY\ntext\nWork Experience\nx\nEducation\ny').map(item => item.id), ['summary', 'experience', 'education'])
assert.equal(followsStandardOrder(['summary', 'experience', 'projects', 'education', 'skills']), true)
assert.equal(followsStandardOrder(['summary', 'skills', 'experience']), false)
assert.equal(followsStandardOrder(['summary', 'education', 'projects', 'skills']), false)
assert.equal(followsStandardOrder(['summary', 'education', 'projects', 'skills'], { fresher: true }), true)
assert.equal(followsStandardOrder(['summary', 'projects', 'skills', 'education'], { fresher: true }), false)
assert.deepEqual(presentSections({ summary: 'x', projects: [{ name: 'Shop' }], education: [{ degree: 'B.Com' }], skills: { other: ['CRM'] }, languages: [''] }), ['summary', 'projects', 'education', 'skills'])

console.log('sectionHeadings: all checks passed')
