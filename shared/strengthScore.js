// "How strong is it?" (docs/scoring-and-skills-plan.md, phase 2): what a resume says, out of 100, worked out by code so
// the same resume always gets the same number. Strict on purpose: format can never rescue empty content, nothing is
// counted as passed unless it was checked, and every lost point names the line and what would win it back. Whether the
// file can be read by software is a separate answer (shared/readability.js); fit to a job is Job tailoring.
import { fingerprint } from './nimbusResumeOps.js'
import { findAiWording } from './aiWording.js'
import { textHasTerm, yearsOfExperience } from './jdScoring.js'
import { lintResume, parseResumeDate } from './resumeLint.js'

export const PARTS = Object.freeze([
  { id: 'results', label: 'Results', max: 30 },
  { id: 'substance', label: 'Substance', max: 25 },
  { id: 'backing', label: 'Skills backed by your work', max: 15 },
  { id: 'completeness', label: 'Completeness and consistency', max: 15 },
  { id: 'writing', label: 'Writing', max: 10 },
  { id: 'focus', label: 'Focus', max: 5 }
])
export const bandOf = score => (score >= 85 ? { id: 'strong', label: 'Strong' } : score >= 70 ? { id: 'good', label: 'Good' } : score >= 50 ? { id: 'needs-work', label: 'Needs work' } : { id: 'weak', label: 'Weak' })

const list = value => (Array.isArray(value) ? value : [])
const strip = value => String(value ?? '').replace(/\[\/?[bius]\]/g, '').replace(/\s+/g, ' ').trim()
const short = (value, max = 90) => { const text = strip(value); return text.length > max ? `${text.slice(0, max - 1)}…` : text }
const wordsOf = value => strip(value).split(' ').filter(Boolean)
const round = value => Math.round(value * 10) / 10
const PRESENT = /^(present|current|now|till date|to date|ongoing)$/i

// ---- Results: a measure is a number that sizes the work; years, versions and codes are not ----
const NOT_MEASURES = [
  /\b(?:19|20)\d{2}\b/g,
  /\b(?:react|angular|vue|python|java|php|html|css|node|windows|ios|android|iso|class|grade|std|standard|level|phase|tier|type|web|office|excel|tally|ic|section)\s*[-.]?\s*\d+(?:\.\d+)*\b/gi,
  /\b[a-z]+\d+[a-z0-9]*\b|\b\d+(?:d|g|k\b(?!\s*\+?\s*\p{L}))\b/giu,
  /\b24\s*[/x]\s*7\b/gi,
  /\d{9,}/g
]
const NUMBER_WORD = /\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozens?|hundreds?|thousands?|zero|half|double[d]?)\b/i
export const hasMeasure = line => {
  const rest = NOT_MEASURES.reduce((text, pattern) => text.replace(pattern, ' '), strip(line))
  return /\d/.test(rest) || NUMBER_WORD.test(rest)
}
const OUTCOME = /\b(?:increas|reduc|decreas|cutting|cut\b|sav(?:ed|ing)|grew|grow(?:ing|th)|rais|improv|boost|lower(?:ed|ing)|achiev|exceed|surpass|won\b|winning|award|generat|earn(?:ed|ing)|doubl|tripl|halv|eliminat|prevent|accelerat|shorten|retain|recover|ranked|topped|reached|zero\b|ahead of|under budget|within (?:\S+ ){0,3}budget|on[- ]time|avoid|without (?:a|any) |no missed|from \S+.{0,25}? to \S+|pass rate|renewals?\b|enquiries\b)/i
const creditFor = line => {
  const measured = hasMeasure(line)
  const outcome = OUTCOME.test(line)
  return measured && outcome ? 1 : measured ? .6 : outcome ? .35 : 0
}

// ---- Substance ----
const WEAK_OPENER = /^(?:i\s+(?:am|was|have been)\b|(?:was|were)\b|responsible\b|work(?:ed|ing)? (?:on|with|as|in)\b|help(?:ed|ing)?\b|assist(?:ed|ing)?\b|involved\b|tasked\b|particip|duties\b|in charge\b|did\b|doing\b|looked after\b|dealt\b|work\b)/i
const ACTIONS = new Set(('led built designed developed created implemented launched delivered improved increased reduced cut managed owned drove shipped scaled migrated wrote mentored coordinated organised organized streamlined resolved researched trained established introduced refactored integrated deployed maintained supported collaborated negotiated achieved won tested configured presented produced planned executed guided conducted prepared handled contributed enhanced generated secured reviewed taught ran set made grew saved raised converted published documented monitored cared administered gave kept took sold drew cooked served drove repaired installed audited reconciled counselled counseled recorded scheduled arranged booked collected delivered packed stocked processed answered resolved built ' +
  'lead build design develop create manage own drive write mentor coordinate organise organize resolve research train maintain support collaborate negotiate test present produce plan prepare handle review teach run make provide care administer give keep take sell cook serve repair install audit reconcile record schedule arrange book collect deliver pack stock process answer chair oversee supervise coach').split(' '))
const actionCredit = line => {
  const text = strip(line).replace(/^[•\-*]\s*/, '')
  if (WEAK_OPENER.test(text)) return 0
  const first = text.split(/[^\p{L}-]/u)[0].toLowerCase()
  return ACTIONS.has(first) || (first.length > 4 && first.endsWith('ed')) ? 1 : .4
}
const VAGUE = /\b(?:various|etc\.?|stuff|things|many tasks|day[- ]to[- ]day|other work|some work|nicely|properly|good work|hard ?working|team player)\b/i
const cleanLine = line => wordsOf(line).length >= 4 && wordsOf(line).length <= 35 && !VAGUE.test(line) && !findAiWording(line)

// ---- Skills ----
const NOT_HARD = /^(?:communication|leadership|team ?work|team player|problem[- ]solving|time management|multi ?tasking|hard ?working|honest(?:y)?|punctual(?:ity)?|sincer(?:e|ity)|dedicat(?:ed|ion)|quick learner|fast learner|self[- ]?motivated|adaptab(?:le|ility)|positive attitude|attention to detail|detail[- ]oriented|passionate|motivated|flexible|interpersonal(?: skills)?|decision[- ]making|critical thinking|creativity|english|hindi|marathi|tamil|telugu|bengali|gujarati|kannada|punjabi|urdu|french|german|spanish)$/i
const hardSkills = resume => [...new Map(Object.entries(resume.skills ?? {}).filter(([group]) => group !== 'softSkills').flatMap(([, values]) => list(values)).map(strip)
  .filter(skill => skill && !NOT_HARD.test(skill)).map(skill => [skill.toLowerCase(), skill])).values()]
// "IV cannulation" is shown by "cannulated": each word of the skill, by its first five letters.
const shownIn = (skill, work) => textHasTerm(work, skill) || (() => {
  const stems = (skill.toLowerCase().match(/\p{L}{4,}/gu) ?? []).map(word => word.slice(0, 5))
  return stems.length > 0 && stems.every(stem => work.toLowerCase().includes(stem))
})()

// ---- Text that is not words, or one word over and over ----
const SMASH = /(\p{L})\1\1|asdf|qwer|zxcv|hjkl|sdfg|[bcdfghjklmnpqrstvwxz]{6,}/iu
const isNonsense = word => SMASH.test(word) || (word.length >= 3 && !/[aeiouy]/i.test(word) && word !== word.toUpperCase())
const STOPWORDS = new Set('the and for with from that this was were are has have had our their his her its per all any into over under than then them they you your will can not but also as of to in on at by an a or is be it we my me i'.split(' '))

/**
 * context: { pages, misspelled: [word] | null (null: spelling not checked), hiddenText: bool, now }
 * → { score, band, parts: [{ id, label, points, max, lost: [{ points, line, why }] }], caps: [{ max, why }], spellingChecked }
 */
export function scoreStrength(resume = {}, { pages = null, misspelled = null, hiddenText = false, now = new Date() } = {}) {
  const jobs = list(resume.experience)
  const projects = list(resume.projects)
  const rows = [...jobs.flatMap((item, entry) => list(item.bullets).map(raw => ({ section: 'experience', entry, text: strip(raw) }))),
    ...projects.flatMap((item, entry) => list(item.bullets).map(raw => ({ section: 'projects', entry, text: strip(raw) })))].filter(row => row.text)
  const seen = new Set()
  const repeats = []
  // A copied line adds nothing: only its first appearance counts.
  const bullets = rows.filter(row => {
    const key = fingerprint(row.text)
    if (seen.has(key)) { repeats.push(row); return false }
    seen.add(key)
    return true
  })
  const summary = strip(resume.summary)
  const years = yearsOfExperience(resume, now)
  const parts = Object.fromEntries(PARTS.map(part => [part.id, { ...part, points: 0, lost: [] }]))
  const lose = (id, points, why, line = '') => { if (points > .05) parts[id].lost.push({ points: round(points), why, line: short(line) }) }

  // Results (30)
  {
    const credits = bullets.map(row => creditFor(row.text))
    const average = credits.length ? credits.reduce((sum, value) => sum + value, 0) / credits.length : 0
    const points = 30 * Math.min(1, average / .75) * Math.min(1, bullets.length / 3)
    parts.results.points = points
    if (!bullets.length) lose('results', 30, 'There are no bullets, so no work and no result is shown.')
    else {
      const short_ = 30 - points
      const gaps = bullets.map((row, index) => ({ row, credit: credits[index], gap: 1 - credits[index] })).filter(item => item.gap > 0).sort((a, b) => b.gap - a.gap)
      const total = gaps.reduce((sum, item) => sum + item.gap, 0)
      for (const item of gaps) {
        lose('results', total ? short_ * item.gap / total : 0, item.credit === .6 ? 'Gives a size but not what changed because of you.' : item.credit === .35 ? 'Claims an outcome with no figure behind it.' : 'No result and no figure: say how many, how much or what changed.', item.row.text)
      }
      if (bullets.length < 3) lose('results', 30 * (1 - bullets.length / 3) * Math.min(1, average / .75), 'Fewer than three bullets in all.')
    }
  }

  // Substance (25): enough said per role (10), what was done rather than duties (10), plain and specific (5)
  {
    const entries = (jobs.length ? jobs.map((item, entry) => ({ section: 'experience', entry, name: [item.role, item.company].filter(Boolean).join(' at ') }))
      : projects.map((item, entry) => ({ section: 'projects', entry, name: item.name || 'Project' })))
    const weights = entries.map((_, index) => (index === 0 ? 3 : index === 1 ? 2 : 1))
    const values = entries.map(item => {
      const count = bullets.filter(row => row.section === item.section && row.entry === item.entry).length
      return { count, value: count === 0 ? 0 : count === 1 ? .4 : count === 2 ? .7 : count <= 7 ? 1 : .8 }
    })
    const totalWeight = weights.reduce((sum, value) => sum + value, 0)
    const coverage = totalWeight ? values.reduce((sum, item, index) => sum + item.value * weights[index], 0) / totalWeight : 0
    entries.forEach((item, index) => {
      const lost = 10 * (1 - values[index].value) * weights[index] / totalWeight
      lose('substance', lost, values[index].count > 7 ? 'Too many bullets: keep the five that matter.' : `Only ${values[index].count} bullet${values[index].count === 1 ? '' : 's'}: a recent role needs three to five.`, item.name)
    })
    if (!entries.length) lose('substance', 10, 'No experience and no projects.')
    const actions = bullets.map(row => actionCredit(row.text))
    const action = bullets.length ? actions.reduce((sum, value) => sum + value, 0) / bullets.length : 0
    bullets.forEach((row, index) => lose('substance', 10 * (1 - actions[index]) / bullets.length, actions[index] === 0 ? 'Describes a duty or help given, not what you did.' : 'Does not open with what you did (Led, Built, Taught…).', row.text))
    const clean = bullets.length ? bullets.filter(row => cleanLine(row.text)).length / bullets.length : 0
    bullets.filter(row => !cleanLine(row.text)).forEach(row => lose('substance', 5 / bullets.length, wordsOf(row.text).length > 35 ? 'Too long to be read in one pass.' : 'Too vague, too short or stock wording.', row.text))
    if (!bullets.length) lose('substance', 15, 'Nothing is written about what you did.')
    parts.substance.points = 10 * coverage + 10 * action + 5 * clean
  }

  // Skills backed by the work (15)
  {
    const skills = hardSkills(resume)
    const work = [...bullets.map(row => row.text), ...projects.flatMap(item => [item.description, ...list(item.techStack)]), ...list(resume.certifications), ...list(resume.education).flatMap(item => list(item.details))].filter(Boolean).join('\n')
    const backed = skills.filter(skill => shownIn(skill, work))
    const share = skills.length ? backed.length / skills.length : 0
    parts.backing.points = 15 * Math.min(1, share / .5) * Math.min(1, skills.length / 5)
    if (!skills.length) lose('backing', 15, 'No concrete skills are listed (tools, methods, equipment, procedures).')
    else {
      if (skills.length < 5) lose('backing', 15 * (1 - skills.length / 5), `Only ${skills.length} concrete skill${skills.length === 1 ? '' : 's'} listed.`)
      const unbacked = skills.filter(skill => !backed.includes(skill))
      if (share < .5) lose('backing', 15 * (1 - share / .5) * Math.min(1, skills.length / 5), 'Listed but never shown in your work. Mention where you used each, or drop it.', unbacked.join(', '))
    }
  }

  // Completeness and consistency (15)
  {
    let points = 0
    const check = (value, max, why, line) => { points += max * value; lose('completeness', max * (1 - value), why, line) }
    check(strip(resume.fullName) ? 1 : 0, 1, 'No name.')
    check(/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(strip(resume.email)) ? 1 : 0, 1.5, 'No working email address.')
    check(strip(resume.phone).replace(/\D/g, '').length >= 10 ? 1 : 0, 1.5, 'No phone number.')
    const dated = jobs.map(item => {
      const start = parseResumeDate(item.startDate)
      const end = PRESENT.test(strip(item.endDate)) ? { month: 1 } : parseResumeDate(item.endDate)
      return !start || !end ? 0 : start.month && end.month ? 1 : .5
    })
    check(dated.length ? dated.reduce((sum, value) => sum + value, 0) / dated.length : 0, 4, jobs.length ? 'Give every job a start and end month and year.' : 'No jobs or internships with dates.')
    const courses = list(resume.education).map(item => [strip(item.degree), strip(item.institution), parseResumeDate(item.endDate) || /present|expected|pursuing/i.test(strip(item.endDate))].filter(Boolean).length / 3)
    check(courses.length ? courses.reduce((sum, value) => sum + value, 0) / courses.length : 0, 3, courses.length ? 'Give each course its degree, institution and year.' : 'No education.')
    check(Object.values(resume.skills ?? {}).flat().filter(Boolean).length ? 1 : 0, 2, 'No skills section.')
    const styles = new Set(jobs.flatMap(item => [item.startDate, item.endDate]).map(value => parseResumeDate(value)?.style).filter(style => style && style !== 'YYYY'))
    check(jobs.length && styles.size <= 1 ? 1 : 0, 1, jobs.length ? 'Dates are written in more than one way.' : 'No dated history to be consistent.')
    const starts = jobs.map(item => parseResumeDate(item.startDate)).map(date => (date ? date.year * 12 + (date.month ?? 1) : null)).filter(value => value !== null)
    check(starts.length && starts.every((value, index) => !index || value <= starts[index - 1]) ? 1 : 0, 1, 'Jobs are not newest first.')
    parts.completeness.points = points
  }

  // Writing (10): earned only on what is actually written, then marked down
  {
    const sentences = bullets.length + (summary ? summary.split(/[.!?]+\s/).length : 0)
    const base = 10 * Math.min(1, sentences / 6)
    if (base < 10) lose('writing', 10 - base, 'Too little is written to show how you write.')
    let points = base
    const mark = (cost, why, line) => { const taken = Math.min(points, cost); points -= taken; lose('writing', taken, why, line) }
    bullets.filter(row => /\b(?:I|I'm|my|me)\b/.test(row.text)).slice(0, 3).forEach(row => mark(1, 'Written in the first person.', row.text))
    repeats.slice(0, 2).forEach(row => mark(2, 'The same line appears again.', row.text))
    const lint = lintResume(resume)
    lint.filter(finding => finding.id.startsWith('tense-')).slice(0, 3).forEach(finding => mark(1, 'A finished role is described in the present tense.', finding.title))
    if (lint.some(finding => finding.id === 'punctuation')) mark(1, 'Some bullets end with a full stop and some do not.')
    bullets.filter(row => /\b(\p{L}{2,})\s+\1\b/iu.test(row.text)).slice(0, 2).forEach(row => mark(1, 'A word is written twice.', row.text))
    bullets.filter(row => /^\p{Ll}/u.test(row.text)).slice(0, 4).forEach(row => mark(.5, 'Starts with a small letter.', row.text))
    if (misspelled?.length) mark(Math.min(4, misspelled.length * .5), `${misspelled.length} spelling mistake${misspelled.length === 1 ? '' : 's'}.`, misspelled.slice(0, 6).join(', '))
    parts.writing.points = points
  }

  // Focus (5)
  {
    const allWords = [summary, ...bullets.map(row => row.text)].join(' ').split(/\s+/).length
    const length = pages ?? Math.max(1, Math.ceil(allWords / 450))
    const fits = years < 5 ? (length <= 1 ? 2 : length === 2 ? 1 : 0) : (length <= 2 ? 2 : length === 3 ? 1 : 0)
    lose('focus', 2 - fits, `${length} pages${years < 5 ? ' with under five years of experience' : ''}.`)
    const count = wordsOf(summary).length
    const sized = count >= 20 && count <= 90 ? 1 : 0
    lose('focus', 1 - sized, !count ? 'No summary.' : 'A summary of two to four lines reads best.', summary)
    const role = strip(resume.headline || jobs[0]?.role).toLowerCase().split(/[^\p{L}]+/u).filter(word => word.length > 3)
    const named = count && role.some(word => summary.toLowerCase().includes(word)) ? 1 : 0
    lose('focus', 1 - named, 'The summary does not name your role.', summary)
    const headline = strip(resume.headline) ? 1 : 0
    lose('focus', 1 - headline, 'No headline under your name.')
    parts.focus.points = fits + sized + named + headline
  }

  // Hard limits, so that tidy format can never rescue empty content.
  const caps = []
  const cap = (applies, max, why) => { if (applies) caps.push({ max, why }) }
  cap(!jobs.length && !projects.length, 40, 'No experience and no projects.')
  cap(!bullets.length, 35, 'Nothing is written under any role or project.')
  cap(bullets.length > 0 && bullets.length < 3, 45, 'Fewer than three different bullets in all.')
  cap(!strip(resume.email) && !strip(resume.phone), 50, 'No email and no phone number.')
  // Being tidy cannot stand in for results.
  cap(bullets.length > 0 && !bullets.some(row => hasMeasure(row.text)), 60, 'Not one bullet has a figure: no size, no change, no result.')
  // Strong (85+) needs at least one bullet in four to show a measured result; the fewer there are, the lower the limit.
  const proven = bullets.length ? bullets.filter(row => creditFor(row.text) === 1).length / bullets.length : 0
  cap(bullets.length > 0 && proven < .25, Math.round(74 + 40 * proven), 'Strong needs at least one bullet in four to show a measured result.')
  const prose = [summary, ...bullets.map(row => row.text)].join(' ').match(/\p{L}{3,}/gu) ?? []
  cap(prose.length >= 4 && prose.filter(isNonsense).length / prose.length > .2, 20, 'Much of the text is not real words.')
  const everything = [summary, ...rows.map(row => row.text), ...Object.values(resume.skills ?? {}).flat()].join(' ').toLowerCase().match(/\p{L}{3,}/gu) ?? []
  const counts = everything.filter(word => !STOPWORDS.has(word)).reduce((map, word) => map.set(word, (map.get(word) ?? 0) + 1), new Map())
  const [stuffed, times] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? ['', 0]
  cap(times >= 12 && times / everything.length > .07, 50, `“${stuffed}” is repeated ${times} times, which reads as keyword stuffing.`)
  cap(hiddenText, 40, 'The file holds text a reader cannot see.')

  const ordered = PARTS.map(part => ({ ...parts[part.id], points: round(Math.max(0, Math.min(part.max, parts[part.id].points))), lost: parts[part.id].lost.sort((a, b) => b.points - a.points) }))
  const earned = ordered.reduce((sum, part) => sum + part.points, 0)
  const score = Math.round(Math.min(earned, ...caps.map(item => item.max)))
  return { score, band: bandOf(score), parts: ordered, caps: caps.sort((a, b) => a.max - b.max), spellingChecked: misspelled !== null }
}
