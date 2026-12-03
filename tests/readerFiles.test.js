// Awkward resume files, each with the text a person would read from it: columns, headers, tables, spaced headings,
// stored out of order. Plus the checks on what the AI returns. No AI here.
import assert from 'node:assert/strict'
import jspdf from 'jspdf'
import JSZip from 'jszip'
import { Document, Footer, Header, Packer, Paragraph, Table, TableCell, TableRow, ExternalHyperlink, TextRun } from 'docx'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { pageText, piecesFromItems } from '../shared/pdfLayout.js'
import { docxText } from '../shared/docxText.js'
import { checkExtraction } from '../server/services/extractionCheck.js'
import { buildResumeExtractionChunks, normalizeResumeDocument } from '../server/services/resumeExtraction.js'
import { scanUploadedResume } from '../src/utils/atsScan.js'

async function readPdf(draw) {
  const doc = new jspdf.jsPDF({ unit: 'pt' })
  doc.setFontSize(11)
  draw(doc)
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(doc.output('arraybuffer')), verbosity: 0 }).promise
  const page = await pdf.getPage(1)
  const view = page.getViewport({ scale: 1 })
  return pageText(piecesFromItems((await page.getTextContent()).items, view.transform), view.width).split('\n')
}
const column = (doc, x, y, lines) => lines.forEach((line, index) => doc.text(line, x, y + index * 16))
const before = (lines, first, second) => assert.ok(lines.indexOf(first) >= 0 && lines.indexOf(second) > lines.indexOf(first), `${first} should come before ${second}:\n${lines.join('\n')}`)

// ---- PDF ----
const side = ['SKILLS', 'Salesforce', 'Cold calling', 'MS Excel', 'LANGUAGES', 'Hindi', 'English']
const main = ['EXPERIENCE', 'Sales Executive, Nova Insurance', 'Jan 2022 - Present', 'Raised renewals by 18%', 'Sold 220 policies', 'EDUCATION', 'B.Com, DAVV Indore, 2021']
const together = (lines, expected) => { const at = lines.indexOf(expected[0]); assert.deepEqual(lines.slice(at, at + expected.length), expected, lines.join('\n')) }

for (const draw of [
  doc => { doc.text('Asha Rao', 40, 40); side.forEach((line, index) => { doc.text(line, 40, 80 + index * 16); doc.text(main[index], 240, 80 + index * 16) }) },
  doc => { doc.text('Asha Rao', 40, 40); column(doc, 240, 80, main); column(doc, 40, 80, side) },
  // A full-width line above and below the two columns.
  doc => { doc.text('Asha Rao, Sales Executive in health insurance, Indore, asha.rao@example.com', 40, 40); column(doc, 40, 80, side); column(doc, 240, 80, main); doc.text('I confirm that everything written above is true and complete to my knowledge.', 40, 240) }
]) {
  const lines = await readPdf(draw)
  together(lines, side)
  together(lines, main)
}

// One column with dates on the right stays one column: each date stays beside its job.
{
  const lines = await readPdf(doc => {
    doc.text('Meera Iyer', 40, 40)
    let y = 70
    for (const [role, date] of [['Staff Nurse, City Care', 'Jun 2023 - Present'], ['Junior Nurse, Green Valley', 'Jul 2021 - Dec 2022'], ['Intern Nurse, District Hospital', 'Jan 2021 - Jun 2021'], ['Volunteer, Red Cross', 'Jan 2020 - Dec 2020']]) {
      doc.text(role, 40, y); doc.text(date, 555, y, { align: 'right' })
      doc.text('Cared for eight to ten patients on each shift and kept the medication chart up to date.', 52, y + 16)
      y += 40
    }
  })
  assert.ok(lines.includes('Staff Nurse, City Care Jun 2023 - Present'), lines.join('\n'))
  before(lines, 'Staff Nurse, City Care Jun 2023 - Present', 'Junior Nurse, Green Valley Jul 2021 - Dec 2022')
}

// Stored bottom first, read top first.
{
  const lines = await readPdf(doc => { column(doc, 40, 200, ['EDUCATION', 'B.Com, DAVV Indore, 2021']); column(doc, 40, 40, ['Asha Rao', 'asha.rao@example.com']); column(doc, 40, 100, ['EXPERIENCE', 'Sales Executive, Nova Insurance']) })
  assert.deepEqual(lines, ['Asha Rao', 'asha.rao@example.com', 'EXPERIENCE', 'Sales Executive, Nova Insurance', 'EDUCATION', 'B.Com, DAVV Indore, 2021'])
}

// Letters drawn apart are still words.
{
  const lines = await readPdf(doc => { doc.text('ASHA RAO', 40, 40, { charSpace: 4 }); doc.text('WORK EXPERIENCE', 40, 80, { charSpace: 4 }); doc.text('Head Chef, Olive Table', 40, 100) })
  assert.deepEqual(lines, ['ASHA RAO', 'WORK EXPERIENCE', 'Head Chef, Olive Table'])
}

// ---- Word ----
async function readDocx(options) {
  const zip = await JSZip.loadAsync(await Packer.toBuffer(new Document(options)))
  const read = async name => (zip.file(name) ? zip.file(name).async('string') : '')
  const parts = kind => Promise.all(Object.keys(zip.files).filter(name => new RegExp(`^word/${kind}\\d*\\.xml$`).test(name)).map(async name => ({ xml: await read(name), rels: await read(`${name.replace('word/', 'word/_rels/')}.rels`) })))
  const found = docxText({ document: await read('word/document.xml'), rels: await read('word/_rels/document.xml.rels'), headers: await parts('header'), footers: await parts('footer') })
  return { lines: found.text.split('\n'), links: found.links }
}
const cell = lines => new TableCell({ children: lines.map(line => new Paragraph(line)) })

{
  const { lines } = await readDocx({ sections: [{ headers: { default: new Header({ children: [new Paragraph('Asha Rao'), new Paragraph('asha.rao@example.com | +91 90000 12345')] }) }, footers: { default: new Footer({ children: [new Paragraph('linkedin.com/in/asharao')] }) }, children: [new Paragraph('EXPERIENCE'), new Paragraph('Teacher, St. Mary’s School')] }] })
  assert.deepEqual(lines, ['Asha Rao', 'asha.rao@example.com | +91 90000 12345', 'EXPERIENCE', 'Teacher, St. Mary’s School', 'linkedin.com/in/asharao'])
}
{
  const { lines } = await readDocx({ sections: [{ children: [new Paragraph('Asha Rao'), new Table({ rows: [new TableRow({ children: [cell(side), cell(main)] })] })] }] })
  assert.deepEqual(lines, ['Asha Rao', ...side, ...main])
}
{
  const { lines, links } = await readDocx({ sections: [{ children: [new Paragraph({ text: 'Raised renewals & cut errors by 18%', bullet: { level: 0 } }), new Paragraph({ children: [new ExternalHyperlink({ link: 'https://github.com/asharao', children: [new TextRun('GitHub')] })] })] }] })
  assert.deepEqual(lines, ['• Raised renewals & cut errors by 18%', 'GitHub'])
  assert.deepEqual(links, [{ url: 'https://github.com/asharao', text: 'GitHub' }])
}

// ---- A running header on every page keeps its first appearance ----
{
  const header = 'Asha Rao | asha.rao@example.com'
  const chunks = buildResumeExtractionChunks(normalizeResumeDocument({ pages: [{ pageNumber: 1, text: `${header}\nEXPERIENCE\nSales Executive` }, { pageNumber: 2, text: `${header}\nEDUCATION\nB.Com` }] }))
  assert.equal(chunks.map(chunk => chunk.text).join('\n').split(header).length - 1, 1)
}

// ---- Checking the AI's read against the file ----
{
  const raw = 'Asha Rao\nasha.rao@example.com | +91 90000 12345\nEXPERIENCE\nSales Executive, Nova Insurance\n• Raised policy renewals by 18% by calling customers\n• Trained new executives on the billing system every quarter\nEDUCATION\nB.Com, DAVV Indore, 2021\nSKILLS\nTally, MS Excel'
  const read = {
    fullName: 'Asha Rao', email: '', phone: '', skills: { tools: ['Tally', 'MS Excel', 'Salesforce'] }, projects: [], certifications: [], achievements: [],
    experience: [{ role: 'Sales Executive', company: 'Nova Insurance', bullets: ['Raised policy renewals by 18% by calling customers'] }],
    education: [{ degree: 'B.Com', institution: 'DAVV Indore', startDate: '2021', endDate: '' }]
  }
  const { resumeData, check } = checkExtraction(read, raw)
  assert.equal(resumeData.email, 'asha.rao@example.com')
  assert.equal(resumeData.phone, '+91 90000 12345')
  assert.deepEqual(resumeData.skills.tools, ['Tally', 'MS Excel'], 'a skill the file never names is dropped')
  assert.deepEqual(check.removed, ['Salesforce'])
  assert.equal(resumeData.education[0].endDate, '2021', 'a lone year is the year it ended')
  assert.deepEqual(check.missed, ['• Trained new executives on the billing system every quarter'])
  assert.deepEqual(check.unverified, [])
  assert.deepEqual(checkExtraction({ ...read, experience: [{ role: 'Regional Director', company: 'Globex Worldwide', bullets: [] }] }, raw).check.unverified, ['Regional Director', 'Globex Worldwide'])
}

// ---- A partial read is never scored ----
{
  const resume = { fullName: 'Asha Rao', experience: [], education: [], skills: {} }
  assert.equal(scanUploadedResume(resume, { metadata: { fileType: 'pdf', extractionMethod: 'source-fallback', isCompleteParse: false } }), null)
  assert.equal(scanUploadedResume(resume, { metadata: { fileType: 'pdf', extractionMethod: 'ai-partial' } }), null)
  assert.ok(scanUploadedResume(resume, { metadata: { fileType: 'pdf', extractionMethod: 'ai', isCompleteParse: true } }))
}

console.log('readerFiles: all checks passed')
