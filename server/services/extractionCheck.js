// The AI's read of a resume, checked against the file itself. Code, not another model: an email or phone it missed
// is taken from the text, a skill the file never names is dropped, anything else that cannot be found is flagged,
// and the lines of the file that did not make it into the result are listed so the person can see them.
import { sectionForHeading } from '../../shared/sectionHeadings.js'

const squash = value => String(value ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
const wordsOf = value => String(value ?? '').toLowerCase().match(/\p{L}{3,}/gu) ?? []
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i
const PHONE = /(?:\+\d{1,3}[ -]?)?(?:\(?\d{2,5}\)?[ -]?)?\d{3,5}[ -]?\d{4,6}/g
const YEAR = /^(?:19|20)\d{2}$/
// Words a reformatted result does not need to repeat.
const FILLER = new Set(['the', 'and', 'for', 'with', 'from', 'present', 'current', 'jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec', 'january', 'february', 'march', 'april', 'june', 'july', 'august', 'september', 'october', 'november', 'december', 'email', 'phone', 'mobile', 'address', 'page'])

const phoneIn = text => [...String(text).matchAll(PHONE)].map(match => match[0].trim()).find(value => { const digits = value.replace(/\D/g, ''); return digits.length >= 10 && digits.length <= 13 }) ?? ''

function allValues(value, into = []) {
  if (typeof value === 'string') into.push(value)
  else if (Array.isArray(value)) value.forEach(item => allValues(item, into))
  else if (value && typeof value === 'object') Object.values(value).forEach(item => allValues(item, into))
  return into
}

/** → { resumeData, check: { recovered: [field], removed: [skill], unverified: [text], missedCount, missed: [line] } } */
export function checkExtraction(resumeData, rawText) {
  const data = structuredClone(resumeData)
  const raw = String(rawText ?? '')
  const source = squash(raw)
  const sourceWords = new Set(wordsOf(raw))
  const check = { recovered: [], removed: [], unverified: [], missedCount: 0, missed: [] }
  // Found as written, or with nearly all of its words somewhere in the file (a heading split across lines).
  const found = (value, needed = .75) => {
    const text = squash(value)
    if (text.length < 2 || source.includes(text)) return true
    const words = wordsOf(value)
    return words.length > 0 && words.filter(word => sourceWords.has(word)).length / words.length >= needed
  }

  const digits = raw.replace(/\D/g, '')
  if (data.email && !raw.toLowerCase().includes(data.email.toLowerCase())) data.email = ''
  if (!data.email && EMAIL.test(raw)) { data.email = raw.match(EMAIL)[0]; check.recovered.push('email') }
  if (data.phone && !digits.includes(data.phone.replace(/\D/g, '').slice(-10))) data.phone = ''
  if (!data.phone && phoneIn(raw)) { data.phone = phoneIn(raw); check.recovered.push('phone') }

  for (const [group, skills] of Object.entries(data.skills ?? {})) {
    data.skills[group] = skills.filter(skill => {
      const kept = found(skill, 1)
      if (!kept) check.removed.push(skill)
      return kept
    })
  }
  // A lone year on a course is the year it was finished.
  for (const item of data.education ?? []) {
    if (!item.endDate && YEAR.test(String(item.startDate ?? '').trim())) { item.endDate = item.startDate; item.startDate = '' }
  }

  const claims = [
    data.fullName,
    ...(data.experience ?? []).flatMap(item => [item.role, item.company, ...(item.bullets ?? [])]),
    ...(data.projects ?? []).flatMap(item => [item.name, ...(item.bullets ?? [])]),
    ...(data.education ?? []).flatMap(item => [item.degree, item.institution]),
    ...(data.certifications ?? []), ...(data.achievements ?? [])
  ]
  check.unverified = claims.filter(value => value && !found(value)).slice(0, 8)

  const kept = new Set(wordsOf(allValues(data).join(' ')))
  const missed = raw.split('\n').map(line => line.trim()).filter(line => {
    if (/^\[page \d+\]$/i.test(line) || sectionForHeading(line.replace(/^[•\-*]\s*/, ''))) return false
    const words = wordsOf(line).filter(word => !FILLER.has(word))
    return words.length >= 3 && words.filter(word => kept.has(word)).length / words.length < .5
  })
  check.missedCount = missed.length
  check.missed = missed.slice(0, 8).map(line => line.slice(0, 160))
  return { resumeData: data, check }
}
