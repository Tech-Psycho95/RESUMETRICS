import assert from 'node:assert/strict'
import { findInventedFacts, sourceTextOf } from '../shared/factGuard.js'

const resume = {
  summary: 'Engineer who built search for 2M users.',
  experience: [{ role: 'Intern', company: 'Acme', startDate: 'Jun 2024', bullets: ['Cut page load time by 40% using React and Redis'] }],
  skills: { languages: ['JavaScript', 'Python'] }
}
const source = sourceTextOf(resume, 'Make it sound stronger')

// Rewording with the same facts passes.
assert.deepEqual(findInventedFacts('Reduced page load time 40% with [b]React[/b] and Redis caching', source), [])
assert.deepEqual(findInventedFacts('Built search used by 2M people', source), [])
// New metrics, years and skills are caught.
assert.deepEqual(findInventedFacts('Cut load time by 60% for 5,000 users', source).map(f => f.value), ['60%', '5,000'])
assert.deepEqual(findInventedFacts('Led migration to Kubernetes in 2021', source).map(f => `${f.kind}:${f.value}`), ['number:2021', 'skill:Kubernetes'])
// Facts the user supplies in their request are allowed.
const withRequest = sourceTextOf(resume, 'Add that I mentored 3 interns and used Docker')
assert.deepEqual(findInventedFacts('Mentored 3 interns; containerised services with Docker', withRequest), [])
// Links must exist somewhere.
assert.equal(findInventedFacts('See https://example.com/demo', source)[0].kind, 'link')
console.log('factGuard: all checks passed')

// Every career, not only software: names, acronyms, leading people and credentials must come from the person.
const kinds = (text, src, options) => findInventedFacts(text, src, options).map(f => `${f.kind}:${f.value}`)
const nurse = sourceTextOf({ experience: [{ role: 'Staff Nurse', company: 'City Hospital', bullets: ['Cared for patients on a medical ward'] }] })
assert.deepEqual(kinds('Administered ACLS and BLS protocols on a medical ward', nurse), ['name:ACLS', 'name:BLS'])
assert.deepEqual(kinds('Managed patients using Epic and Cerner', nurse), ['name:Epic', 'name:Cerner'])
assert.match(kinds('Led a team of nurses on a medical ward', nurse).join(), /^claim:Led a team/)
assert.deepEqual(kinds('Certified in patient care', nurse), ['claim:Certified'])
assert.deepEqual(kinds('Cerner', nurse, { term: true }), ['name:Cerner'])
assert.deepEqual(kinds('Provided care to ward patients at City Hospital.', nurse), [])
assert.deepEqual(kinds('Staff Nurse', nurse, { term: true }), [])
// An acronym for words already there is the same fact.
assert.deepEqual(kinds('Trained in BLS', sourceTextOf('Completed Basic Life Support training')), [])
// A teacher, a salesperson and a designer.
const teacher = sourceTextOf({ experience: [{ role: 'Teacher', bullets: ['Taught maths to Class 8 and mentored two students'] }] })
assert.deepEqual(kinds('Mentored students and taught Class 8 maths', teacher), [])
assert.deepEqual(kinds('Taught maths using Moodle', teacher), ['name:Moodle'])
const sales = sourceTextOf({ experience: [{ role: 'Sales Executive', bullets: ['Sold insurance plans to walk-in customers'] }] })
assert.deepEqual(kinds('Sold insurance plans and kept records in Salesforce', sales), ['skill:CRM', 'name:Salesforce'])
const designer = sourceTextOf({ summary: 'Graphic designer making posters in Adobe Illustrator' })
assert.deepEqual(kinds('Designed award-winning posters in Illustrator', designer), ['claim:award-winning'])
assert.deepEqual(kinds('Posters designed in Adobe Illustrator', designer), [])
console.log('factGuard careers: all checks passed')

// Results tacked on by the model are claims; the person's own results pass.
const notes = sourceTextOf('Catalogued 300 books and ran the Saturday reading hour')
assert.match(kinds('Catalogued 300 books, improving inventory accuracy', notes).join(), /^claim:improving/)
assert.match(kinds('Ran the Saturday reading hour to facilitate learning', notes).join(), /claim:to facilitate/)
assert.deepEqual(kinds('Catalogued 300 books and ran the Saturday reading hour', notes), [])
assert.deepEqual(kinds('Redesigned the rota, reducing missed shifts', sourceTextOf('The new rota reduced missed shifts')), [])
// "Teamwork" in a sentence is ordinary English; as a listed skill it must be the person's.
assert.deepEqual(kinds('Nurse who values collaboration on a busy ward', nurse), [])
assert.deepEqual(kinds('Teamwork', nurse, { term: true }), ['skill:Teamwork'])
console.log('factGuard outcomes: all checks passed')

// Abilities listed in a sentence must be the person's own.
const ward = sourceTextOf('Staff Nurse. Responsible for patients on the medical ward. Worked on shift handover notes')
assert.deepEqual(kinds('Skilled in clinical assessment, medication administration and patient handover.', ward), ['claim:clinical assessment', 'claim:medication administration'])
assert.deepEqual(kinds('Experienced in medical ward patient care and shift handover documentation.', ward), [])
console.log('factGuard abilities: all checks passed')

// A percentage must be a percentage the person gave, not just the same digits.
const shop = sourceTextOf('Added barcode scanning for 30 pilot stores and cut errors by 61%. Revenue of ₹5,000 a day.')
assert.deepEqual(kinds('Handled 30% more volume', shop), ['number:30%'])
assert.deepEqual(kinds('Cut errors by 61% across 30 pilot stores, with ₹5,000 daily', shop), [])
console.log('factGuard percentages: all checks passed')
