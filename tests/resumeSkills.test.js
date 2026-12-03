// The resume-editing tools: "Make it ATS-ready" (no AI) and the checks that hold the AI tools to their word.
import assert from 'node:assert/strict'
import { atsReadyFixes, cleanSymbols, withoutRating } from '../src/nimbus/atsReady.js'
import { applyNimbusOperations } from '../src/nimbus/applyNimbusOperations.js'
import { checkFeatureTurn } from '../server/nimbus/nimbusEngine.js'
import { findFeature } from '../shared/nimbusFeatures.js'

assert.equal(withoutRating('Excel ★★★★☆'), 'Excel')
assert.equal(withoutRating('Python - 80%'), 'Python')
assert.equal(withoutRating('Tally (4/5)'), 'Tally')
assert.equal(withoutRating('Hindi: ●●●○○'), 'Hindi')
for (const kept of ['C (programming)', 'ISO 9001', 'Microsoft 365', 'Web 2.0', 'English (Fluent)']) assert.equal(withoutRating(kept), kept)
assert.equal(cleanSymbols('• Managed ➤ the ward ✅'), 'Managed the ward')
for (const kept of ['Cut costs by 10-15%', 'Windows® support', 'Full-stack work']) assert.equal(cleanSymbols(kept), kept)

const resumeData = {
  fullName: 'Asha Rao', email: 'asha.rao@example.com', phone: '+91 90000 12345', headline: 'Sales Executive ⭐', summary: '', links: [],
  skills: { tools: ['Tally ★★★★', 'Excel - 90%', 'Tally'], other: ['Hardworking'] },
  experience: [
    { role: 'Counter Staff', company: 'City Mart', startDate: '01/2019', endDate: '12/2021', bullets: ['• Handled billing', 'Resolve customer complaints'] },
    { role: 'Sales Executive', company: 'Nova Insurance', startDate: 'January 2022', endDate: 'till date', bullets: ['✔ Raised renewals by 18%'] }
  ],
  projects: [], education: [{ degree: 'B.Com', institution: 'DAVV Indore', startDate: '', endDate: '2019', details: [] }],
  certifications: [], achievements: [], languages: ['Hindi 5/5', 'English']
}
const presentation = { sections: { titles: { experience: 'My Journey' }, order: ['skills', 'education', 'experience'] } }
const { operations, notes } = atsReadyFixes({ resumeData, presentation, template: { atsProfile: { safe: false } } })
const after = applyNimbusOperations({ resumeData, presentation }, operations)
const result = after.resumeData
assert.equal(result.experience[0].company, 'Nova Insurance', 'newest first')
assert.deepEqual([result.experience[0].startDate, result.experience[0].endDate], ['Jan 2022', 'Present'])
assert.deepEqual([result.experience[1].startDate, result.experience[1].endDate], ['Jan 2019', 'Dec 2021'])
assert.equal(result.education[0].endDate, '2019', 'a lone year stays a year')
assert.deepEqual(result.experience[0].bullets, ['Raised renewals by 18%'])
assert.equal(result.headline, 'Sales Executive')
assert.deepEqual(result.skills.tools, ['Tally', 'Excel'])
assert.deepEqual(result.skills.other, [], 'a filler skill is removed')
assert.deepEqual(result.languages, ['Hindi', 'English'])
assert.equal(after.presentation.sections.titles.experience, 'Experience')
assert.ok(after.presentation.sections.order.indexOf('experience') < after.presentation.sections.order.indexOf('education'))
assert.match(notes.join(' '), /single-column/)
// Run again on the result: nothing is left, so it never loops or churns.
assert.deepEqual(atsReadyFixes({ resumeData: result, presentation: after.presentation }).operations, [])

// ---- What the AI tools may not do ----
const resume = { headline: 'Nurse', experience: [{ role: 'Nurse', bullets: ['Cared for 12 patients a shift', 'Trained 3 new nurses'] }], projects: [] }
const turn = operation => ({ mode: 'suggest', items: [{ operations: [operation] }] })
const reorder = findFeature('resume', 'strongest-first')
assert.doesNotThrow(() => checkFeatureTurn(turn({ type: 'replace_bullets', section: 'experience', itemIndex: 0, values: ['Trained 3 new nurses', 'Cared for 12 patients a shift'] }), reorder, resume))
assert.throws(() => checkFeatureTurn(turn({ type: 'replace_bullets', section: 'experience', itemIndex: 0, values: ['Trained 3 new nurses brilliantly', 'Cared for 12 patients a shift'] }), reorder, resume), /new order/)
assert.throws(() => checkFeatureTurn(turn({ type: 'replace_bullets', section: 'experience', itemIndex: 0, values: ['Trained 3 new nurses'] }), reorder, resume), /new order/)
assert.throws(() => checkFeatureTurn(turn({ type: 'move_item', section: 'experience', itemIndex: 0, toIndex: 1 }), reorder, resume), /newest first/)
const english = findFeature('resume', 'fix-english')
assert.throws(() => checkFeatureTurn(turn({ type: 'set_bullet', section: 'experience', itemIndex: 0, bulletIndex: 0, value: 'Cared for many patients each shift' }), english, resume), /12 went missing/)
assert.doesNotThrow(() => checkFeatureTurn(turn({ type: 'set_bullet', section: 'experience', itemIndex: 0, bulletIndex: 0, value: 'Cared for 12 patients per shift' }), english, resume))
const headline = findFeature('resume', 'headline')
assert.throws(() => checkFeatureTurn({ mode: 'edit', steps: [{ operations: [{ type: 'set_field', target: 'headline', value: 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen' }] }] }, headline, resume), /at most 14 words/)

console.log('resumeSkills: all checks passed')
