// "React", "Excel", "Next" and "Express" are also everyday words: a job post or resume for any career must not be read
// as naming the technology, and a technical one must still be read.
import assert from 'node:assert/strict'
import { knownSkillsIn } from '../shared/roleAnalysis.js'
import { textHasTerm, resumeTextParts } from '../shared/jdScoring.js'
import { extractJd } from '../shared/jdExtract.js'
import { findInventedFacts, sourceTextOf } from '../shared/factGuard.js'

const EVERYDAY = ['React', 'Next.js', 'Express.js', 'Excel']
const found = text => knownSkillsIn(text).filter(skill => EVERYDAY.includes(skill))

for (const sentence of [
  'Express yourself clearly and calmly', 'Plan the next shift handover', 'You will excel if you react quickly',
  'React to alarms without delay', 'Excel at multitasking', 'Ability to react to patient deterioration',
  'Helped callers express concerns and planned next steps', 'Next, you will learn the till.', 'Worked for American Express.',
  'Raised the pass rate over the next two years', 'We express our values and want people who excel in a busy team',
  'Express Delivery rider for a courier company'
]) assert.deepEqual(found(sentence), [], sentence)

for (const [text, expected] of [
  ['React, Next, Node, Express', ['React', 'Next.js', 'Express.js']],
  ['Experience with Express and MongoDB', ['Express.js']],
  ['Built REST APIs in Express.', ['Express.js']],
  ['Built an Express server with JWT authentication', ['Express.js']],
  ['Developed Express APIs for billing', ['Express.js']],
  ['Built a Next app with server rendering', ['Next.js']],
  ['node/express backend', ['Express.js']],
  ['MongoDB, Express, React and Node', ['React', 'Express.js']],
  ['Next.js and nextjs work', ['Next.js']],
  ['Express', ['Express.js']], ['Next', ['Next.js']], ['react', ['React']], ['excel', ['Excel']],
  ['Moved the dashboard from Angular to React in 2023', ['React']],
  ['We are hiring a react developer', ['React']],
  ['Advanced Excel: pivot tables and lookups', ['Excel']],
  ['Prepared the monthly report in MS Excel', ['Excel']],
  ['Skills\nPrisma\nExpress\nJest', ['Express.js']]
]) assert.deepEqual(found(text), expected, text)

// A resume's own lists still count, and its prose does not.
const resume = { skills: { other: ['Prisma', 'Express', 'Jest'] }, projects: [{ name: 'Shop', description: 'An online shop', techStack: ['Next', 'Prisma'] }] }
for (const skill of ['Express.js', 'Next.js']) assert.equal(textHasTerm(resumeTextParts(resume).all, skill), true, skill)
const nurse = { experience: [{ role: 'Nurse', company: 'City Care', bullets: ['React quickly to alarms and express concerns to doctors before the next round'] }] }
for (const term of ['React', 'Express.js', 'Express', 'Next']) assert.equal(textHasTerm(resumeTextParts(nurse).all, term), false, term)

assert.deepEqual(extractJd('Support Executive\nRequirements:\n- You will excel if you react quickly').mustHave.filter(skill => EVERYDAY.includes(skill)), [])

// The fact check: ordinary words are not new skills, and a listed skill backs the one written about it.
assert.deepEqual(findInventedFacts('I plan to excel and react well over the next two years', sourceTextOf('I work hard')).filter(fact => fact.kind === 'skill'), [])
assert.deepEqual(findInventedFacts('Built APIs with Node.js and Express', sourceTextOf(['Node.js', 'Express'])).filter(fact => fact.kind === 'skill'), [])
assert.ok(findInventedFacts('Built APIs with Node.js and Express', sourceTextOf(['Node.js'])).some(fact => fact.value === 'Express.js'))

console.log('everydaySkills: all checks passed')
