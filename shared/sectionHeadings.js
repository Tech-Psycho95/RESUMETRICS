// The section headings software recognises, and the order they are expected in. Used by the readability check
// (shared/readability.js), the upload reader's own check and "ATS Adjustment".

/** Section ids in the standard order, with the heading printed for each. */
export const STANDARD_HEADINGS = Object.freeze({
  summary: 'Summary', experience: 'Experience', projects: 'Projects', education: 'Education',
  skills: 'Skills', certifications: 'Certifications', achievements: 'Achievements', languages: 'Languages'
})
const STANDARD_ORDER = Object.freeze(Object.keys(STANDARD_HEADINGS))
// Headings recognised for each section (lower case).
const ALIASES = Object.freeze({
  summary: ['summary', 'professional summary', 'career summary', 'profile', 'professional profile', 'objective', 'career objective'],
  experience: ['experience', 'work experience', 'professional experience', 'employment history', 'work history', 'employment', 'internships', 'internship experience'],
  projects: ['projects', 'academic projects', 'personal projects', 'key projects'],
  education: ['education', 'academic background', 'educational qualifications', 'qualifications', 'academic qualifications'],
  skills: ['skills', 'technical skills', 'key skills', 'core skills', 'skills and tools', 'core competencies'],
  certifications: ['certifications', 'certificates', 'licenses and certifications', 'licences and certifications'],
  achievements: ['achievements', 'awards', 'honors', 'honours', 'awards and achievements', 'accomplishments'],
  languages: ['languages']
})

const strip = value => String(value ?? '').replace(/\[\/?[bius]\]/g, '').replace(/\s+/g, ' ').trim()
const list = value => (Array.isArray(value) ? value : [])
const normalise = value => strip(value).toLowerCase().replace(/[:：]$/, '').replace(/&/g, 'and').replace(/\s+/g, ' ').trim()

/** Sections that have content, in the standard order. */
export function presentSections(resume = {}) {
  const filled = value => list(value).filter(item => strip(item)).length > 0
  const has = {
    summary: Boolean(strip(resume.summary)),
    experience: list(resume.experience).length > 0,
    projects: list(resume.projects).length > 0,
    education: list(resume.education).length > 0,
    skills: Object.values(resume.skills ?? {}).some(filled),
    certifications: filled(resume.certifications),
    achievements: filled(resume.achievements),
    languages: filled(resume.languages)
  }
  return STANDARD_ORDER.filter(id => has[id])
}

/** The section a printed heading names, or null when software would not recognise it. */
export function sectionForHeading(heading) {
  const name = normalise(heading)
  return Object.entries(ALIASES).find(([, aliases]) => aliases.includes(name))?.[0] ?? null
}

/** Standard headings found as lines of a document's text: [{ id, line }] in document order, first of each. */
export function headingsInText(text) {
  const found = []
  String(text ?? '').split(/\r?\n/).forEach((raw, line) => {
    const value = raw.trim()
    if (!value || value.length > 40) return
    const id = sectionForHeading(value)
    if (id && !found.some(item => item.id === id)) found.push({ id, line })
  })
  return found
}

/** True when `order` keeps the standard order, letting Education come straight after the summary for freshers. */
export function followsStandardOrder(order, { fresher = false } = {}) {
  const rank = id => STANDARD_ORDER.indexOf(id)
  const known = order.filter(id => rank(id) >= 0)
  const inOrder = ids => ids.every((id, index) => index === 0 || rank(ids[index - 1]) < rank(id))
  if (inOrder(known)) return true
  if (!fresher) return false
  const rest = known.filter(id => id !== 'education')
  const before = known.slice(0, known.indexOf('education'))
  return inOrder(rest) && before.every(id => id === 'summary')
}
