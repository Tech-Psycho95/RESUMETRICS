// "Can software read it?" (docs/scoring-and-skills-plan.md, phase 2): pass or fail with reasons, from facts measured on
// the real file. A check whose fact was not measured is "unchecked" and is never counted as passed.
import { headingsInText, presentSections, STANDARD_HEADINGS } from './sectionHeadings.js'

const check = (id, label, value, fail, level = 'required') => ({
  id, label, level,
  status: value === null || value === undefined ? 'unchecked' : value ? 'pass' : 'fail',
  detail: value === false ? fail : ''
})

/**
 * facts: { columns, tables, textBoxes, images, headerOnlyContact, hiddenText, tinyText } — true, false or absent
 * (absent: not measured). → { verdict: 'pass'|'fail'|'unverified', checks: [{ id, label, level, status, detail }] }
 */
export function checkReadability({ fileType = '', facts = {}, text = '', pages = null, resume = {} } = {}) {
  const known = value => (typeof value === 'boolean' ? !value : null)
  const body = String(text ?? '')
  const found = new Set(headingsInText(body).map(item => item.id))
  const wanted = presentSections(resume).filter(id => ['experience', 'education', 'skills'].includes(id))
  const missing = wanted.filter(id => !found.has(id))
  const email = String(resume.email ?? '').trim().toLowerCase()
  const checks = [
    check('text', 'Text can be selected', body ? body.replace(/\s/g, '').length >= 100 : null, 'The file holds almost no text: it is probably a scan or a picture.'),
    check('columns', 'One column, read top to bottom', known(facts.columns), 'The page has columns, which many systems read across.'),
    check('tables', 'No tables or text boxes', typeof facts.tables === 'boolean' || typeof facts.textBoxes === 'boolean' ? !(facts.tables || facts.textBoxes) : fileType === 'pdf' ? known(facts.columns) : null, 'Text sits in a table or text box, which systems often scramble.'),
    check('contact', 'Contact details in the page itself', facts.headerOnlyContact === true ? false : email && body ? body.toLowerCase().includes(email) : null, 'Your contact details are in the page header, which many systems skip.'),
    check('hidden', 'No hidden or tiny text', typeof facts.hiddenText === 'boolean' ? !(facts.hiddenText || facts.tinyText) : null, 'The file holds text a person cannot read. Systems and recruiters treat that as cheating.'),
    check('pages', 'Two pages at most', pages ? pages <= 2 : null, `${pages} pages: most readers stop at two.`),
    check('headings', 'Standard section headings', body && wanted.length ? !missing.length : null, `No standard heading found for ${missing.map(id => STANDARD_HEADINGS[id]).join(', ')}.`),
    check('symbols', 'No garbled symbols', body ? !/[-�]/.test(body) : null, 'Some characters come out as boxes or question marks.'),
    check('images', 'No photo, icons or graphics', known(facts.images), 'Pictures and icons are ignored, along with any words inside them.', 'advice')
  ]
  const required = checks.filter(item => item.level === 'required')
  const verdict = required.some(item => item.status === 'fail') ? 'fail' : required.some(item => item.status === 'unchecked') ? 'unverified' : 'pass'
  return { verdict, checks }
}

const FACTS = ['columns', 'tables', 'textBoxes', 'images', 'headerOnlyContact', 'hiddenText', 'tinyText']
/** Only the known facts, only as true or false: they arrive from the browser. */
export const cleanFacts = facts => Object.fromEntries(FACTS.filter(key => typeof facts?.[key] === 'boolean').map(key => [key, facts[key]]))

/** The answer without the passed checks: { verdict, failed: [{ label, detail, level }], unchecked: [label] }. */
export const summarizeReadability = ({ verdict, checks }) => ({
  verdict,
  failed: checks.filter(item => item.status === 'fail').map(({ label, detail, level }) => ({ label, detail, level })),
  unchecked: checks.filter(item => item.status === 'unchecked' && item.level === 'required').map(item => item.label)
})

/** What is kept about an uploaded file once its text is gone. */
export function fileCheckOf({ fileType = '', facts: given, text = '', pages = null, resume = {} }) {
  const facts = cleanFacts(given)
  const count = fileType === 'pdf' && Number.isInteger(pages) && pages > 0 ? pages : null
  return { pages: count, hidden: Boolean(facts.hiddenText || facts.tinyText), ...summarizeReadability(checkReadability({ fileType, facts, text, pages: count, resume })) }
}
