import assert from 'node:assert/strict'
import { resumeChecks } from '../shared/resumeChecks.js'
import { findAiWording } from '../shared/aiWording.js'
import { applyResumeOperations } from '../shared/nimbusResumeOps.js'

const resume = {
  fullName: 'Meera Iyer', email: 'meera@example.com', phone: '9876543210', summary: 'Office coordinator.',
  links: [{ label: 'WhatsApp', url: 'https://wa.me/919876543210' }],
  experience: [
    { role: 'Assistant', company: 'A', startDate: 'Jan 2019', endDate: 'Dec 2020', bullets: ['Handled the front desk and visitor records every day'] },
    { role: 'Coordinator', company: 'B', startDate: 'Jan 2021', endDate: 'Present', bullets: ['Utilized Tally to prepare monthly billing reports', 'Handled the front desk and visitor records every day'] }
  ],
  projects: [], education: [],
  skills: { tools: ['MS Office'], softSkills: ['Team player'], other: ['Excel', 'Figma'] },
  achievements: ['Date of birth: 12 May 1998'], certifications: []
}
const checks = resumeChecks(resume)
const byId = id => checks.find(check => check.id === id)

assert.ok(byId('newest-experience').operations.length)
assert.ok(byId('duplicate-links'))
assert.ok(checks.some(check => check.id.startsWith('repeat-')))
assert.ok(byId('filler-skills'))
assert.match(byId('unlisted-skills').detail, /Tally/)
assert.match(byId('group-skills').detail, /Excel, Figma/)
assert.ok(checks.some(check => check.id.startsWith('personal-achievements')))
const wording = checks.find(check => check.id.startsWith('wording-'))
assert.equal(wording.operations[0].value, 'Used Tally to prepare monthly billing reports')

// Every fix applies cleanly to the resume it was found on.
for (const check of checks.filter(item => item.operations)) {
  const content = check.operations.filter(op => ['move_item', 'remove_link', 'remove_bullet', 'remove_skill', 'remove_list_entry'].includes(op.type))
  if (content.length) assert.doesNotThrow(() => applyResumeOperations(resume, content), check.id)
}

assert.equal(findAiWording('Spearheaded the drive').fixed, 'Led the drive')
assert.equal(findAiWording('A results-driven teacher').fixed, null)
assert.equal(findAiWording('Taught Class 8 maths'), null)

// A tidy resume has nothing to say about order, duplicates or wording.
const tidy = resumeChecks({ fullName: 'A', email: 'a@b.co', summary: 'Teacher.', experience: [{ role: 'Teacher', company: 'S', bullets: ['Taught maths to Class 8'] }], skills: {} })
assert.deepEqual(tidy.filter(check => /^(newest|duplicate|repeat|filler|unlisted|group|personal|wording)/.test(check.id)), [])
console.log('resumeChecks: all checks passed')
