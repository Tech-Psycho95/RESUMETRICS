import assert from 'node:assert/strict'
import { dialectOf, isCheckedPath, keepFinding, knownWords, toUtf16Offsets } from '../src/spelling/spellingCore.js'
import { replacePlainRange } from '../src/editor/inlineMarks.js'

assert.equal(isCheckedPath('experience.0.bullets.1'), true)
assert.equal(isCheckedPath('summary'), true)
assert.equal(isCheckedPath('letter.paragraph.p1'), true)
for (const path of ['fullName', 'email', 'experience.0.company', 'experience.0.startDate', 'links.0.url', 'projects.0.techStack.1', 'letter.recipient.name']) assert.equal(isCheckedPath(path), false, path)

const words = knownWords({ fullName: 'Asha Rao', skills: { tools: ['Tally ERP'] }, education: [{ institution: 'St. Xavier’s College', degree: 'B.Tech' }] })
for (const word of ['Asha', 'Rao', 'Tally', 'ERP', 'B.Tech', 'Xavier’s']) assert.ok(words.includes(word), word)

assert.equal(dialectOf('Optimized and organized the color system'), 'American')
assert.equal(dialectOf('Organised the programme at the centre'), 'Indian')

const finding = (text, word, kind = 'Spelling') => ({ kind, start: text.indexOf(word), end: text.indexOf(word) + word.length })
const keeps = (text, word, kind, ignored) => keepFinding(finding(text, word, kind), text, ignored)
assert.equal(keeps('Maintaning records', 'Maintaning'), true)
assert.equal(keeps('Used the ERP daily', 'ERP'), false)
assert.equal(keeps('Third-year B.Tech student', 'B.'), false)
assert.equal(keeps('See github.com/asharao for code', 'asharao'), false)
assert.equal(keeps('Built with TanStack', 'TanStack'), false)
assert.equal(keeps('Led a team of of five', 'of of', 'Repetition'), true)
assert.equal(keeps('A very long sentence', 'very', 'Style'), false)
assert.equal(keeps('Maintaning records', 'Maintaning', 'Spelling', new Set(['maintaning'])), false)

assert.deepEqual(toUtf16Offsets('😀 teh', 2, 5), { start: 3, end: 6 })

assert.equal(replacePlainRange('Kept [b]recrods[/b] daily', 5, 12, 'records'), 'Kept [b]records[/b] daily')
assert.equal(replacePlainRange('teh end', 0, 3, 'the'), 'the end')
assert.equal(replacePlainRange('of of five', 0, 5, 'of'), 'of five')
console.log('spelling: all checks passed')
