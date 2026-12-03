// Rejects AI-written resume text that introduces facts the user never gave. Wording changes are fine; new facts are
// not. It has to work for every career, so besides numbers, links and the skill dictionaries it checks:
//   - names: acronyms, product-style words and proper nouns ("ACLS", "QuickBooks", "Cerner");
//   - short fields (a skill, a company, a degree) word for word;
//   - claims of leading people, and of certificates, licences, awards and publications.
// Not caught: a vague outcome with no number or name ("improved satisfaction"). The person approves every change.
import { knownSkillsIn } from './roleAnalysis.js'
import { generalSkillsIn } from './generalSkills.js'

const stripMarks = value => String(value ?? '').replace(/\[\/?[bius]\]/g, '')
const normalise = value => stripMarks(value).toLowerCase().replace(/[–—]/g, '-').replace(/\s+/g, ' ')

// Numbers as people write them: 40%, 1.5k, $2M, 2023, 3x, 10+.
const NUMBER = /(?:[$€£₹]\s?)?\d[\d,]*(?:\.\d+)?\s?(?:%|\+|x|k|m|bn|b|lakh|crore|million|billion|thousand)?/gi
const LINK = /\b(?:https?:\/\/|www\.)[^\s)]+|\b[\w.+-]+@[\w-]+\.[\w.]+/gi

// "Data modeling" is not a new skill when the resume says "data model": compare word stems, not exact endings.
const stem = word => word.length > 5 ? word.replace(/(ling|ing|ed|es|s)$/, '') : word
// Ordinary words in a sentence ("worked with the team"), not claims; listing one as a skill is still checked.
const PROSE_SKILLS = new Set(['teamwork', 'communication', 'leadership', 'problem solving'])
// Framework names that are also everyday words ("the next two years"): in a sentence only the full name counts.
const EVERYDAY = { 'next.js': /\bnext\.?js\b/i, 'express.js': /\bexpress(?:\.js|js)\b/i }
const stemsIn = (skill, source) => {
  const words = skill.toLowerCase().split(/[^a-z0-9+#]+/).filter(word => word.length > 1)
  return words.length > 0 && words.every(word => source.includes(stem(word)))
}

const digitsOf = value => value.replace(/[^\d.]/g, '').replace(/^\.|\.$/g, '')

// ---- Words ----
const SMALL_WORDS = new Set('a an and as at by for from in into of on or per the to via with vs'.split(' '))
// Capitalised words that are never a claim by themselves.
const NOT_CLAIMS = new Set(('i im ive id present current ongoing cv ok january february march april may june july august september october november december ' +
  'jan feb mar apr jun jul aug sep sept oct nov dec monday tuesday wednesday thursday friday saturday sunday').split(' '))

const splitWords = value => String(value ?? '').toLowerCase().replace(/['’]s\b/g, '').split(/[^\p{L}\p{N}+#]+/u).filter(Boolean)
const base = word => word.length > 4 ? word.replace(/(ings|ing|ers|er|ed|es|s)$/, '') : word.replace(/(?<=..)s$/, '')

function indexOfSource(source) {
  const list = splitWords(source)
  const words = new Set(list)
  for (const word of list) words.add(base(word))
  // First letters of the meaningful words in order, so "BLS" is met by "Basic Life Support".
  const initials = list.filter(word => !SMALL_WORDS.has(word)).map(word => word[0]).join('')
  return { words, initials, text: source }
}

const grounded = (word, index) => NOT_CLAIMS.has(word) || SMALL_WORDS.has(word) || word.length < 2 || /^\d+$/.test(word) ||
  index.words.has(word) || index.words.has(base(word)) || (word.length >= 5 && index.text.includes(word))

const TOKEN = /[\p{L}\p{N}][\p{L}\p{N}+#&'’.-]*/gu
const isAcronym = token => /^[\p{Lu}\p{N}&]{2,}s?$/u.test(token) && (token.match(/\p{Lu}/gu)?.length ?? 0) >= 2
const isProductName = token => /\p{Ll}\p{Lu}/u.test(token)
const isCapitalised = token => /^\p{Lu}/u.test(token)

function tokenGrounded(token, index) {
  const clean = token.replace(/[.'’-]+$/, '')
  if (isAcronym(clean)) {
    const letters = clean.replace(/s$/, '').toLowerCase()
    return NOT_CLAIMS.has(letters) || index.words.has(letters) || index.words.has(clean.toLowerCase()) || (letters.length >= 3 && index.initials.includes(letters))
  }
  const whole = clean.toLowerCase()
  return index.text.includes(whole) || splitWords(clean).every(word => grounded(word, index))
}

/** Names in running text that the source never mentions. */
function newNames(text, index, allow) {
  const found = []
  // A new sentence, line or "·"-separated part starts with a capital for grammar's sake, not because it is a name.
  for (const part of text.split(/(?<=[.!?:;])\s+|\n+|\s[•·|–—-]\s/)) {
    const tokens = part.match(TOKEN) ?? []
    const content = tokens.filter(token => !SMALL_WORDS.has(token.toLowerCase()))
    // "Frontend Developer" is capitalised as a title; only acronyms and product names count there.
    const titleCase = content.length > 0 && content.every(isCapitalised)
    tokens.forEach((token, position) => {
      const name = isAcronym(token) || isProductName(token) || (!titleCase && position > 0 && isCapitalised(token))
      if (!name) return
      const clean = token.replace(/[.'’-]+$/, '')
      if (allow.has(clean.toLowerCase()) || tokenGrounded(clean, index)) return
      found.push({ kind: 'name', value: clean })
    })
  }
  return found
}

/** A short field (skill, company, degree…) must be made of words the person already gave. */
function newTerm(text, index, allow) {
  const unknown = (text.match(TOKEN) ?? []).filter(token => !allow.has(token.toLowerCase()) && !tokenGrounded(token, index))
  return unknown.length ? [{ kind: 'name', value: text.trim() }] : []
}

// Leading people is a claim of its own: "Led a team of nurses" needs some sign of leadership in the source.
const LEADS_PEOPLE = /\b(?:led|lead|leading|manag(?:ed|es|ing)|supervis(?:ed|es|ing)|mentor(?:ed|s|ing)|head(?:ed|ing)|oversaw|oversee(?:s|ing)?|coach(?:ed|es|ing)|direct(?:ed|ing))\b[^.;]{0,45}?\b(?:teams?|staff|members?|people|employees|reports|interns?|juniors?|volunteers|students|nurses|engineers|developers|designers|agents|crew|associates)\b|\bteam (?:lead|leader|manager)\b/i
const LEADERSHIP_SOURCE = /\b(?:led|lead|leader|leading|leadership|manag\w+|supervis\w+|mentor\w*|head(?:ed)?|oversaw|oversee\w*|coach\w*|captain|president|director|directed|in[- ]charge)\b/i
const CREDENTIALS = [
  ['certified', /\bcertifi(?:ed|cate|cates|cation|cations)\b/i],
  ['licensed', /\blicen[cs](?:e|ed|es|ing|ure)\b/i],
  ['accredited', /\baccredit\w+/i],
  ['award', /\baward(?:s|ed|-winning)?\b|\bwinner\b/i],
  ['published', /\bpublish(?:ed|es|ing)?\b|\bpublication/i],
  ['patent', /\bpatent(?:s|ed)?\b/i]
]

// A result tacked onto the end ("…, ensuring accuracy", "…to facilitate handover") is a claim when the person never
// said it. The pattern list follows mzupan/tech-resume's lint (MIT, THIRD_PARTY_NOTICES.md).
const OUTCOME_VERBS = 'ensur|improv|increas|enhanc|foster|facilitat|boost|streamlin|reduc|strengthen|maximi[sz]|promot|enabl|driv'
const OUTCOME_RIDER = new RegExp(`(?:,\\s*(?:thereby\\s+)?(?:${OUTCOME_VERBS})(?:e|es|ed|ing)?|\\bto\\s+(?:${OUTCOME_VERBS})e?|\\b(?:resulting in|leading to))\\b[^.;]*`, 'gi')

// "Skilled in X, Y and Z": each thing claimed must be mostly made of words the person used.
const ABILITY_LIST = /\b(?:skilled|proficient|experienced|expert|expertise|trained|adept|competent|knowledgeable|knowledge|specialis\w+|specializ\w+)\s+(?:in|with|of)\s+([^.;:]+)/gi
const GENERIC = new Set('various strong good excellent solid wide range including such all both other related work working skills tasks setting environment their its'.split(' '))

function newAbilities(text, index) {
  const found = []
  for (const [, listed] of text.matchAll(ABILITY_LIST)) {
    for (const item of listed.split(/,|\band\b|&/i)) {
      const words = (item.match(TOKEN) ?? []).filter(word => word.length > 2 && !SMALL_WORDS.has(word.toLowerCase()) && !GENERIC.has(word.toLowerCase()))
      const known = words.filter(word => tokenGrounded(word, index)).length
      if (words.length && known * 2 < words.length) found.push({ kind: 'claim', value: item.trim().slice(0, 80) })
    }
  }
  return found
}

function newClaims(text, source) {
  const found = []
  for (const match of text.match(OUTCOME_RIDER) ?? []) {
    const verb = match.match(new RegExp(`${OUTCOME_VERBS}|resulting|leading`, 'i'))?.[0].toLowerCase()
    if (verb && !source.includes(verb)) found.push({ kind: 'claim', value: match.replace(/^,\s*/, '').trim().slice(0, 80) })
  }
  const leads = text.match(LEADS_PEOPLE)
  if (leads && !LEADERSHIP_SOURCE.test(source)) found.push({ kind: 'claim', value: leads[0] })
  for (const [, pattern] of CREDENTIALS) {
    const match = text.match(pattern)
    if (match && !pattern.test(source)) found.push({ kind: 'claim', value: match[0] })
  }
  return found
}

/** Collect every text value in a resume (or any JSON) into one searchable string. */
export function sourceTextOf(...sources) {
  const parts = []
  const walk = value => {
    if (value == null) return
    if (typeof value === 'string' || typeof value === 'number') parts.push(String(value))
    else if (Array.isArray(value)) value.forEach(walk)
    else if (typeof value === 'object') Object.values(value).forEach(walk)
  }
  sources.forEach(walk)
  return normalise(parts.join('\n'))
}

/**
 * Facts in `proposed` that are not supported by `source` (a string from sourceTextOf).
 * term: the text is one short field (a skill, company or degree), checked word for word.
 * allow: lower-case words that are fine here (a letter's greeting words).
 * Returns [{ kind: 'number'|'skill'|'link'|'name'|'claim', value }].
 */
export function findInventedFacts(proposed, source, { term = false, allow = new Set() } = {}) {
  const raw = stripMarks(proposed)
  const text = normalise(proposed)
  const sourceDigits = new Set((source.match(NUMBER) ?? []).map(digitsOf).filter(Boolean))
  const invented = []
  for (const match of text.match(NUMBER) ?? []) {
    const digits = digitsOf(match)
    if (!digits) continue
    // Ordinals and list markers like "1." in prose are not claims; single digits written as words are fine too.
    const money = /^[$€£₹]/.test(match.trim())
    const percent = match.includes('%')
    if (percent || money) {
      const plain = source.replace(/(\d),(?=\d)/g, '$1')
      const value = digits.replace(/\./g, '\\.')
      const backed = percent ? new RegExp(`(^|[^\\d.])${value}\\s?(%|percent|per cent)`).test(plain) : new RegExp(`([$€£₹]|rs\\.?|inr|rupees?)\\s?${value}(?![\\d])|(^|[^\\d.])${value}\\s?(rupees|dollars|lakh|crore)`).test(plain)
      if (!backed) invented.push({ kind: 'number', value: match.trim() })
      continue
    }
    if (sourceDigits.has(digits) || source.includes(match.trim())) continue
    invented.push({ kind: 'number', value: match.trim() })
  }
  for (const [skillsIn, flexible] of [[knownSkillsIn, true], [generalSkillsIn, false]]) {
    const inSource = new Set(skillsIn(source).map(skill => skill.toLowerCase()))
    for (const skill of skillsIn(raw)) {
      const key = skill.toLowerCase()
      if (inSource.has(key) || source.includes(key) || (flexible && stemsIn(skill, source)) || (!term && PROSE_SKILLS.has(key))) continue
      if (!term && EVERYDAY[key] && !EVERYDAY[key].test(raw)) continue
      invented.push({ kind: 'skill', value: skill })
    }
  }
  const links = raw.match(LINK) ?? []
  for (const link of text.match(LINK) ?? []) {
    if (!source.includes(link.toLowerCase())) invented.push({ kind: 'link', value: link })
  }
  const index = indexOfSource(source)
  // Links were checked above; their pieces are not names.
  const prose = links.reduce((value, link) => value.replace(link, ' '), raw)
  const names = term ? newTerm(prose, index, allow) : newNames(prose, index, allow)
  const reported = invented.map(item => item.value.toLowerCase())
  invented.push(...names.filter(item => !reported.some(value => value.includes(item.value.toLowerCase()) || item.value.toLowerCase().includes(value))))
  invented.push(...newClaims(prose, source))
  invented.push(...newAbilities(prose, index).filter(item => !invented.some(other => item.value.toLowerCase().includes(other.value.toLowerCase()))))
  return [...new Map(invented.map(item => [`${item.kind}:${item.value}`, item])).values()]
}

export function describeInventedFacts(facts) {
  return facts.map(fact => fact.kind === 'number' ? `the figure “${fact.value}”`
    : fact.kind === 'skill' ? `the skill “${fact.value}”`
      : fact.kind === 'link' ? `the link “${fact.value}”`
        : fact.kind === 'claim' ? `the claim “${fact.value}”` : `the name “${fact.value}”`).join(', ')
}
