// The strict score and the "can software read it" check (docs/scoring-and-skills-plan.md, phase 2). The expected
// bands are the point: resumes of very different quality must land far apart, and format must never rescue content.
import assert from 'node:assert/strict'
import jspdf from 'jspdf'
import JSZip from 'jszip'
import { Document, Packer, Paragraph, Table, TableCell, TableRow } from 'docx'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { bandOf, hasMeasure, PARTS, scoreStrength } from '../shared/strengthScore.js'
import { checkReadability } from '../shared/readability.js'
import { docxFacts, mergeFacts, pdfPageFacts } from '../shared/fileFacts.js'
import { piecesFromItems } from '../shared/pdfLayout.js'
import { broken, ordinary, strong } from './fixtures/strengthResumes.js'

const now = new Date('2026-12-04')
const score = (resume, context = {}) => scoreStrength(resume, { pages: 1, now, ...context })

assert.equal(PARTS.reduce((sum, part) => sum + part.max, 0), 100)
for (const [name, resume] of Object.entries(strong)) assert.ok(score(resume).score >= 85, `${name}: ${score(resume).score}`)
for (const [name, resume] of Object.entries(ordinary)) {
  const result = score(resume)
  assert.ok(result.score >= 45 && result.score <= 69, `${name}: ${result.score}`)
}
const limits = { duties: 40, emptyJob: 35, noWork: 35, gibberish: 20, copied: 45, contactOnly: 15 }
for (const [name, max] of Object.entries(limits)) assert.ok(score(broken[name]).score <= max, `${name}: ${score(broken[name]).score} > ${max}`)

// The same resume always scores the same, and every lost point is explained.
{
  const result = score(ordinary.teacher)
  assert.deepEqual(score(ordinary.teacher), result)
  assert.equal(result.band.id, bandOf(result.score).id)
  const lost = result.parts.flatMap(part => part.lost)
  assert.ok(lost.length > 3 && lost.every(item => item.why && item.points > 0))
  assert.ok(lost.some(item => item.line.includes('Responsible for preparing question papers')), 'a lost point names its line')
  assert.equal(result.spellingChecked, false, 'spelling not checked is said, not assumed')
  assert.ok(score(ordinary.teacher, { misspelled: ['teh', 'recieve', 'studnet'] }).score < result.score)
}

// Adding a measured result raises the score; adding filler does not.
{
  const teacher = ordinary.teacher
  const better = { ...teacher, experience: [{ ...teacher.experience[0], bullets: ['Raised the Class 10 pass rate from 82% to 94% over two years', ...teacher.experience[0].bullets.slice(1)] }] }
  assert.ok(score(better).score >= score(teacher).score + 5, `${score(teacher).score} → ${score(better).score}`)
  assert.ok(score({ ...teacher, skills: { other: [...teacher.skills.other, 'Hardworking', 'Team player', 'Punctual'] } }).score <= score(teacher).score)
}

// Limits.
assert.ok(score({ ...strong.nurse, email: '', phone: '' }).score <= 50)
assert.ok(score(strong.nurse, { hiddenText: true }).score <= 40)
{
  const stuffed = { ...strong.sales, summary: `${strong.sales.summary} ${'insurance '.repeat(30)}` }
  assert.ok(score(stuffed).score <= 50, `keyword stuffing: ${score(stuffed).score}`)
}

// A number that is a year, a version or a code is not a result.
for (const line of ['Used React 18 and Python 3', 'Worked there in 2024', 'Taught Class 10 students', 'Followed ISO 9001', 'Stored files in S3', 'Gave 24/7 support']) assert.equal(hasMeasure(line), false, line)
for (const line of ['Served 40 tables a night', 'Raised sales by 18%', 'Trained three nurses', 'Saved ₹2 lakh a year', 'Cut waiting from 35 to 20 minutes']) assert.equal(hasMeasure(line), true, line)

// ---- Can software read it? Facts measured on real files ----
const readPdf = async draw => {
  const doc = new jspdf.jsPDF({ unit: 'pt' })
  doc.setFontSize(11)
  draw(doc)
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(doc.output('arraybuffer')), verbosity: 0 }).promise
  const page = await pdf.getPage(1)
  const view = page.getViewport({ scale: 1 })
  const pieces = piecesFromItems((await page.getTextContent()).items, view.transform)
  return mergeFacts([pdfPageFacts({ pieces, width: view.width, operatorList: await page.getOperatorList(), OPS: pdfjs.OPS })])
}
const lines = ['Asha Rao', 'asha.rao@example.com', 'EXPERIENCE', 'Sales Executive, Nova Insurance', 'Raised renewals by 18% by calling customers', 'EDUCATION', 'B.Com, DAVV Indore, 2021', 'SKILLS', 'CRM, Salesforce, Billing']
const plain = doc => lines.forEach((line, index) => doc.text(line, 40, 40 + index * 18))
const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

const clean = await readPdf(plain)
assert.deepEqual(clean, { columns: false, images: false, hiddenText: false, tinyText: false })
assert.equal((await readPdf(doc => { plain(doc); doc.setTextColor(255, 255, 255); doc.text('manager leadership excel sales', 40, 400) })).hiddenText, true, 'white text on a white page')
assert.equal((await readPdf(doc => { doc.setFillColor(20, 30, 60); doc.rect(0, 0, 600, 80, 'F'); doc.setTextColor(255, 255, 255); doc.text('Asha Rao', 40, 40); doc.setTextColor(0, 0, 0); plain(doc) })).hiddenText, false, 'white text on a dark band is meant to be read')
assert.equal((await readPdf(doc => { plain(doc); doc.setFontSize(2); doc.text('manager leadership', 40, 420) })).tinyText, true)
assert.equal((await readPdf(doc => { plain(doc); doc.addImage(pixel, 'PNG', 400, 40, 60, 60) })).images, true)
assert.equal((await readPdf(doc => { for (let index = 0; index < 7; index += 1) { doc.text(`Skill number ${index}`, 40, 80 + index * 16); doc.text(`Did the work of line ${index}`, 260, 80 + index * 16) } })).columns, true)

const resume = { fullName: 'Asha Rao', email: 'asha.rao@example.com', experience: [{ role: 'Sales Executive' }], education: [{ degree: 'B.Com' }], skills: { other: ['CRM'] } }
const text = lines.join('\n').padEnd(140, ' .')
const verdict = options => checkReadability({ fileType: 'pdf', facts: { ...clean, tables: false }, text, pages: 1, resume, ...options })
assert.equal(verdict().verdict, 'pass', JSON.stringify(verdict().checks.filter(item => item.status !== 'pass')))
assert.equal(verdict({ facts: { ...clean, columns: true } }).verdict, 'fail')
assert.equal(verdict({ facts: {} }).verdict, 'unverified', 'nothing measured is never a pass')
assert.equal(verdict({ pages: null }).verdict, 'unverified')
assert.equal(verdict({ facts: { ...clean, images: true } }).verdict, 'pass', 'a photo is advice, not a failure')
assert.equal(verdict({ text: 'Asha Rao' }).verdict, 'fail', 'a scan')

// Word: a table, and contact details only in the header.
{
  const cell = value => new TableCell({ children: [new Paragraph(value)] })
  const zip = await JSZip.loadAsync(await Packer.toBuffer(new Document({ sections: [{ children: [new Paragraph('Asha Rao'), new Table({ rows: [new TableRow({ children: [cell('SKILLS'), cell('EXPERIENCE')] })] })] }] })))
  const facts = docxFacts({ document: await zip.file('word/document.xml').async('string') })
  assert.equal(facts.tables, true)
  assert.equal(facts.hiddenText, false)
  assert.equal(docxFacts({ document: '<w:p><w:r><w:t>Work</w:t></w:r></w:p>', headers: [{ xml: '<w:t>asha.rao@example.com</w:t>' }] }).headerOnlyContact, true)
}

console.log('strengthScore: all checks passed')
