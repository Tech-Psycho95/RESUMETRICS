// What the page's spelling and grammar check shows (engine: Harper, https://github.com/Automattic/harper, Apache-2.0).
// Pure, so Node tests cover it. Resume text is full of names, tools and fragments a prose checker flags by mistake;
// the rules here drop those.
import { stripMarks } from '../editor/inlineMarks.js'

const list = value => (Array.isArray(value) ? value : [])

// Mistakes worth underlining. Style, readability and word-choice advice is left out: resumes are written in fragments.
const SHOWN_KINDS = new Set(['Agreement', 'BoundaryError', 'Capitalization', 'Eggcorn', 'Grammar', 'Malapropism', 'Nonstandard', 'Repetition', 'Spelling', 'Typo', 'Usage', 'WordOrder'])

// Fields that are names, addresses or dates, never checked.
const SKIPPED_PATH = /(^|\.)(fullName|email|phone|links?|linkNames|url|startDate|endDate|years|company|institution|techStack|location|date|recipient)(\.|$)/

export const isCheckedPath = path => Boolean(path) && !SKIPPED_PATH.test(String(path))

/** Words from the person's own names, places, tools and skills, taught to the checker so they are not "mistakes". */
export function knownWords(resume = {}) {
  const values = [
    resume.fullName, resume.location,
    ...list(resume.experience).flatMap(item => [item?.company, item?.location]),
    ...list(resume.education).flatMap(item => [item?.institution, item?.degree, item?.location]),
    ...list(resume.projects).flatMap(item => [item?.name, ...list(item?.techStack)]),
    ...Object.values(resume.skills ?? {}).flat(),
    ...list(resume.certifications), ...list(resume.languages).map(item => (typeof item === 'string' ? item : item?.name))
  ]
  const words = values.filter(value => typeof value === 'string')
    .flatMap(value => stripMarks(value).split(/[^\p{L}\p{N}+#'’.-]+/u))
    .map(word => word.replace(/^[.'’-]+|[.'’-]+$/g, ''))
    .filter(word => word.length > 1 && /\p{L}/u.test(word))
  return [...new Set(words)]
}

/** The dialect the writing already uses: American when its spellings outnumber British ones, otherwise Indian. */
export function dialectOf(text) {
  const american = String(text).match(/\b\w+(?:iz(?:e|ed|es|ing|ation|ations)|yz(?:e|ed|ing))\b|\b(?:color|center|behavior|favorite|honor|labor|catalog|program)\w*/gi)?.length ?? 0
  const british = String(text).match(/\b\w+(?:is(?:ed|ation|ations)|ys(?:ed|ing))\b|\b(?:colour|centre|behaviour|favourite|honour|labour|catalogue|organise|programme)\w*/gi)?.length ?? 0
  return american > british ? 'American' : 'Indian'
}

/** The whole run of non-space characters around [start, end). */
function tokenAround(text, start, end) {
  const from = text.slice(0, start).search(/\S*$/)
  const rest = text.slice(end).search(/\s|$/)
  return text.slice(from, end + rest)
}

/**
 * Whether to underline one finding. finding: { kind, start, end } as UTF-16 offsets into `text`.
 * ignored: Set of lower-case words the person chose to ignore.
 */
export function keepFinding(finding, text, ignored = new Set()) {
  if (!SHOWN_KINDS.has(finding.kind)) return false
  const word = text.slice(finding.start, finding.end)
  if (!word.trim() || ignored.has(word.toLowerCase())) return false
  const token = tokenAround(text, finding.start, finding.end).replace(/^[("'“‘]+|[)"'”’,;:!?.]+$/g, '')
  // Addresses, web links and file paths.
  if (/@|\/\/|www\.|\w\.(?:com|in|org|net|io|dev|co|ai|app|edu)\b|\w\/\w+\./i.test(token)) return false
  if (finding.kind !== 'Spelling' && finding.kind !== 'Capitalization') return true
  // Short forms and product names: ERP, B.Tech, TanStack, S3, iOS.
  if (/\p{L}\.\p{L}/u.test(token)) return false
  if (/\d/.test(word)) return false
  if (word.length > 1 && word === word.toUpperCase()) return false
  if (/\p{Ll}\p{Lu}/u.test(word)) return false
  return true
}

/** Harper counts characters; the DOM counts UTF-16 units. */
export function toUtf16Offsets(text, start, end) {
  const chars = Array.from(text)
  const from = chars.slice(0, start).join('').length
  return { start: from, end: from + chars.slice(start, end).join('').length }
}
