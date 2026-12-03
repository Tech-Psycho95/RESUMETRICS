// Mock interview, the rules that do not need a model (docs/interview-and-features-plan.md): what a round must cover,
// the numbered resume and job lines every question has to point at, date oddities, and the checks a drafted question
// must pass before it can be asked. Pure, so Node tests cover it.
import { findInventedFacts, sourceTextOf } from './factGuard.js'
import { parseResumeDate } from './resumeLint.js'

const list = value => Array.isArray(value) ? value : []
const strip = value => String(value ?? '').replace(/\[\/?[bius]\]/g, '').replace(/\s+/g, ' ').trim()

export const KINDS = Object.freeze({
  opening: 'The first, warm-up question (difficulty 1): asks them to introduce themselves or talk through their path, naming something particular from their resume and this job. No scenario, no drill-down yet.',
  motivation: 'Why this role, this company, this move. Pushes past a rehearsed answer by tying it to their own history.',
  claim: 'Drills into one claim on the resume: measured how, against what, over how long, what exactly happened.',
  ownership: 'Separates their own part from the team’s: decisions they made, what would not have happened without them.',
  tradeoff: 'What they gave up, what they would do differently, how they chose between two good things.',
  gap: 'Presses on something the job asks for that the resume does not show, or on an oddity in the dates.',
  behaviour: 'A real past situation (conflict, failure, pressure, feedback), anchored to one of their roles or projects.',
  dilemma: 'A hard situation from this industry and role that has no easy answer, which they must talk through.',
  close: 'Closing matters an interviewer really raises: notice period, expectations of the role, their questions for the company.'
})

export const ROUNDS = Object.freeze({
  hr: { label: 'HR screen', quick: { opening: 1, motivation: 2, claim: 1, behaviour: 1 }, full: { opening: 1, motivation: 3, claim: 2, gap: 1, behaviour: 2, close: 1 } },
  manager: { label: 'Hiring manager', quick: { opening: 1, claim: 1, ownership: 1, tradeoff: 1, behaviour: 1 }, full: { opening: 1, motivation: 1, claim: 2, ownership: 2, tradeoff: 1, behaviour: 2, gap: 1 } },
  role: { label: 'Role knowledge', quick: { opening: 1, claim: 1, dilemma: 2, gap: 1 }, full: { opening: 1, claim: 2, dilemma: 4, tradeoff: 1, gap: 2 } },
  mixed: { label: 'Mixed', quick: { opening: 1, motivation: 1, claim: 1, dilemma: 1, gap: 1 }, full: { opening: 1, motivation: 2, claim: 2, ownership: 1, dilemma: 2, gap: 1, behaviour: 1 } }
})
export const coverageFor = (round, length) => (ROUNDS[round] ?? ROUNDS.mixed)[length === 'full' ? 'full' : 'quick']

// Angles a session leans on, picked afresh each time so two interviews on one resume differ.
export const ANGLES = Object.freeze(['numbers and how they were measured', 'their part against the team’s', 'what they gave up', 'a time it went wrong', 'disagreeing with someone senior', 'pressure and competing deadlines', 'the first 90 days in this job', 'explaining their work to an outsider', 'an ethical line in this industry', 'deciding with too little information', 'learning something from zero', 'a customer, patient, parent or user who was unhappy'])

/** Numbered lines a question points at: R… from the resume (data or plain text), J… from the job post. */
export function resumeLines(resume) {
  const lines = []
  const add = text => { const value = strip(text); if (value) lines.push({ id: `R${lines.length + 1}`, text: value.slice(0, 220) }) }
  if (typeof resume === 'string') {
    resume.split(/\r?\n/).forEach(line => add(line.replace(/^\s*[•●▪◦*·>–—-]+\s*/, '')))
    return lines.slice(0, 90)
  }
  add(resume?.headline && `Headline: ${resume.headline}`)
  strip(resume?.summary).split(/(?<=[.!?])\s+/).forEach(sentence => add(sentence && `Summary: ${sentence}`))
  for (const item of list(resume?.experience)) {
    add(`Role: ${[item.role, item.company].filter(Boolean).join(' at ')}${item.startDate || item.endDate ? ` (${[item.startDate, item.endDate].filter(Boolean).join(' – ')})` : ''}`)
    list(item.bullets).forEach(add)
  }
  for (const item of list(resume?.projects)) {
    add(`Project: ${[item.name, item.description].filter(Boolean).join(' — ')}${list(item.techStack).length ? ` (${item.techStack.join(', ')})` : ''}`)
    list(item.bullets).forEach(add)
  }
  for (const item of list(resume?.education)) add(`Education: ${[item.degree, item.institution].filter(Boolean).join(', ')} ${[item.startDate, item.endDate].filter(Boolean).join(' – ')}`)
  for (const [group, values] of Object.entries(resume?.skills ?? {})) if (list(values).length) add(`Skills (${group}): ${values.join(', ')}`)
  list(resume?.certifications).forEach(value => add(`Certification: ${value}`))
  list(resume?.achievements).forEach(value => add(`Achievement: ${value}`))
  return lines.slice(0, 90)
}

export const jobLines = (jobText = '') => String(jobText).split(/\r?\n/).map(line => strip(line.replace(/^\s*[•●▪◦*·>–—-]+\s*/, ''))).filter(line => line.length > 2).slice(0, 40)
  .map((text, index) => ({ id: `J${index + 1}`, text: text.slice(0, 220) }))

const monthsOf = (value, now) => {
  if (/present|current|now|ongoing|till date/i.test(String(value ?? ''))) return now.getFullYear() * 12 + now.getMonth()
  const date = parseResumeDate(value)
  return date ? date.year * 12 + (date.month ?? 6) - 1 : null
}

/** Gaps, short stays and overlaps between jobs, worked out from the dates (never guessed by the model). */
export function timelineNotes(resume, now = new Date()) {
  const jobs = list(resume?.experience).map(item => ({ item, start: monthsOf(item.startDate, now), end: monthsOf(item.endDate, now), current: /present|current|now|ongoing|till date/i.test(String(item.endDate ?? '')) }))
    .filter(job => job.start !== null && job.end !== null).sort((a, b) => a.start - b.start)
  const name = job => [job.item.role, job.item.company].filter(Boolean).join(' at ')
  const notes = []
  let latest = null
  for (const job of jobs) {
    if (latest && job.start - latest.end > 4) notes.push(`A gap of ${job.start - latest.end - 1} months between ${name(latest)} and ${name(job)}.`)
    if (latest && latest.end - job.start > 3) notes.push(`${name(job)} overlaps ${name(latest)} by ${Math.min(latest.end, job.end) - job.start} months.`)
    const months = job.end - job.start + 1
    if (!job.current && months < 9 && !/intern|trainee|apprentice|volunteer|contract|freelance/i.test(`${job.item.role} ${job.item.company}`)) notes.push(`${name(job)} lasted only ${months} months.`)
    if (!latest || job.end > latest.end) latest = job
  }
  if (latest && !latest.current) {
    const since = now.getFullYear() * 12 + now.getMonth() - latest.end
    if (since > 4) notes.push(`No role listed for the last ${since} months, since ${name(latest)} ended.`)
  }
  return notes.slice(0, 5)
}

// ---- Checks on a drafted question ----
const STOP = new Set('about above after again against also always among another answer any anything around because been before being between both build built can could describe did does doing during each even every example experience first from give given had has have having here how into its just kind last like made make many may might more most much must never new now off often once only other our out over own part people please role same say see should since situation some something still such take team tell than that the their them then there these they thing things this those through time times today too under until upon use used using very walk want was way were what when where whether which while who why will with within without work worked working would year years you your yourself company job position interview question'.split(' '))
const tokens = text => (strip(text).toLowerCase().match(/[\p{L}\p{N}]+(?:[.+#][\p{L}\p{N}]+)*%?/gu) ?? [])
const stem = word => word.length > 4 ? word.replace(/(ings|ing|ers|ed|es|s)$/, '') : word
/** Words that tie a sentence to one person or job: numbers, and words that are not interview filler. */
export const distinctive = text => new Set(tokens(text).filter(word => /\d/.test(word) || (word.length >= 3 && !STOP.has(word))).map(stem))

/** Names (employers, tools, places) and figures in these lines. */
function namesAndFigures(texts) {
  const found = texts.flatMap(value => (strip(value).match(/(?<=\S\s)\p{Lu}[\p{L}\p{N}+#.]{2,}|\d+(?:\.\d+)?%?/gu) ?? []))
  return new Set(found.flatMap(value => [...distinctive(value)]))
}

export const similarity = (a, b) => {
  const first = distinctive(a)
  const second = distinctive(b)
  if (!first.size || !second.size) return 0
  const shared = [...first].filter(word => second.has(word)).length
  return shared / (first.size + second.size - shared)
}

// Nothing an employer may not ask about the person, or that invites bias. Work situations may mention a patient's
// illness or a pupil's family, so these match questions about the candidate's own life.
const BANNED = /\b(?:how old are you|your age|date of birth|are you (?:married|single|pregnant|engaged)|your (?:marriage|spouse|husband|wife|partner'?s|boyfriend|girlfriend|family plans|pregnancy|religion|caste|community|health|illness(?:es)?|disabilit\w+|medical history|mental health|sexual orientation|political \w+|nationality|mother tongue|father|mother|parents)|marital status|do you (?:have|plan to have|want) (?:any )?(?:children|kids)|your (?:children|kids)(?! in)|planning (?:a family|to have (?:children|kids))|which (?:caste|religion|community|political party)|do you (?:have|suffer from) (?:any )?(?:illness|disabilit\w+|medical condition))\b/i
// Questions anyone could be asked; allowed only when they carry something particular to this person or job.
const STOCK = /\b(tell (?:me|us) about yourself|greatest (?:weakness|strength)|biggest (?:weakness|strength)|where do you see yourself|why should we hire you|what motivates you|describe yourself in|your strengths and weaknesses|how do you handle stress)\b/i
// A warm-up invites them to talk through their path; models like to write a drill-down and call it one.
const INVITES = /\b(?:(?:walk|take|talk) (?:me|us) (?:from|through (?:how you (?:got|came|moved|went)|your (?:path|journey|background|route|career|experience|work|time)))|introduce|about (?:yourself|your (?:path|journey|background|career))|how (?:did|have) you (?:get|got|come|came|move|end)|what (?:brought|brings|drew|draws|led) you|your (?:path|journey|background|career))\b/i
const DRILLS = /\b(?:most|hardest|toughest|biggest|difficult\w*|challeng\w+|hurdles?|disagree\w*|conflict|mistake|fail\w*|(?:a|the) (?:time|moment)|decided?)\b/i
// The company hiring is not one they work at, unless the resume names it.
const worksThere = (question, company, resumeText) => {
  const name = String(company ?? '').trim()
  if (!name || list(resumeText).join(' ').toLowerCase().includes(name.toLowerCase())) return false
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`\\b(?:(?:current|present) (?:role|job|position|work|post) (?:at|with)|your time (?:at|with)) ${escaped}`, 'i').test(question)
}
const QUOTED_KINDS = new Set(['opening', 'motivation', 'claim', 'ownership', 'tradeoff', 'gap', 'behaviour'])
const ALLOWED_NAMES = new Set(['hr', 'kpi', 'kpis', 'cv', 'ok', 'q', 'a'])

/** A drafted question as it would be said: models write line numbers and typographic hyphens into it. */
export const spoken = question => strip(question)
  .replace(/[\u2010\u2011]/g, '-')
  .replace(/\s*[([]\s*(?:[RJ]\d+[\s,;&]*(?:and\s+)?)+[)\]]/g, '')
  .replace(/\s*;\s*(\p{Ll}|\p{Lu})/gu, (_, letter) => `. ${letter.toUpperCase()}`)
  .replace(/\s*\(([^()]{1,80})\)/g, ', $1,')
  .replace(/,\s*([,.?!])/g, '$1')
  .replace(/\s+([,.?!])/g, '$1')

// "Your first 90 days", "the next six months": a stretch of time being asked about, not a claim about the person.
const TIME_AHEAD = /\b(?:first|next|coming)\s+\d+\s+(?:days?|weeks?|months?|years?)\b/gi
// Questions about a claim or a past situation must stand on something from the person's own resume.
const NEEDS_RESUME = new Set(['claim', 'ownership', 'tradeoff', 'behaviour'])

/**
 * Why a drafted question cannot be asked, or '' when it can.
 * context: { lines: Map id → text, resumeText, jobText, company, anchors: Set of job title / company words,
 * asked: [text] }.
 */
export function rejectReason(candidate, context) {
  const question = spoken(candidate?.question)
  if (!KINDS[candidate?.kind]) return 'unknown kind'
  const count = question.split(/\s+/).filter(Boolean).length
  if (count < 8) return 'too short to be a real question'
  if (count > 60) return 'too long to ask aloud'
  if ((question.match(/\?/g)?.length ?? 0) > 2) return 'several questions in one'
  if (BANNED.test(question)) return 'touches something an interviewer must not ask'
  if (worksThere(question, context.company, context.resumeText)) return 'speaks as if they already work for the company hiring'
  if (candidate.kind === 'opening' && (!INVITES.test(question) || DRILLS.test(question))) return 'an opening only invites them to talk through their path'
  if (/[{}\[\]]|\b[RJ]\d+\b/.test(question)) return 'written like a document, not said aloud'
  const refs = list(candidate.refs).filter(id => context.lines.has(id))
  if (!refs.length) return 'not tied to a resume or job line'
  if (NEEDS_RESUME.has(candidate.kind) && !refs.some(id => !id.startsWith('J'))) return 'not built on anything from the resume'
  const cited = distinctive(refs.map(id => context.lines.get(id)).join(' '))
  const words = distinctive(question)
  const strong = namesAndFigures([...context.lines.values()])
  const particular = [...words].filter(word => cited.has(word) || context.anchors.has(word) || strong.has(word))
  if (!particular.length) return 'nothing in it is particular to this person or job'
  if (STOCK.test(question) && particular.length < 2) return 'a stock question'
  if (QUOTED_KINDS.has(candidate.kind)) {
    const source = sourceTextOf(context.resumeText, context.jobText)
    const invented = findInventedFacts(question.replace(TIME_AHEAD, ' '), source, { allow: ALLOWED_NAMES }).filter(fact => ['number', 'name', 'skill'].includes(fact.kind))
    if (invented.length) return `states something neither the resume nor the job says (${invented.map(fact => fact.value).join(', ')})`
  }
  if (list(context.asked).some(other => similarity(other, question) >= 0.45)) return 'too close to a question already used'
  return ''
}

// ---- Choosing the set ----
/** A repeatable random source, so a session's choices can be reproduced from its seed. */
export function seeded(seed = Date.now()) {
  let state = (Number(seed) >>> 0) || 1
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296 }
}
export const sample = (values, count, random) => [...values].map(value => [random(), value]).sort((a, b) => a[0] - b[0]).slice(0, count).map(entry => entry[1])

/**
 * Fill the coverage from questions that passed ({ kind, question, difficulty, score }), best first with a little
 * chance, never two that test the same thing. Returns { questions (in asking order), missing: { kind: count } }.
 */
export function selectQuestions(passed, coverage, random = Math.random) {
  const chosen = []
  const missing = {}
  for (const [kind, needed] of Object.entries(coverage)) {
    const pool = passed.filter(item => item.kind === kind && (kind !== 'opening' || (Number(item.difficulty) || 1) <= 2)).map(item => [(item.score ?? 0) + random() * 0.9, item]).sort((a, b) => b[0] - a[0]).map(entry => entry[1])
    let taken = 0
    for (const item of pool) {
      if (taken >= needed) break
      if (chosen.some(other => similarity(other.question, item.question) >= 0.4)) continue
      chosen.push(item)
      taken += 1
    }
    if (taken < needed) missing[kind] = needed - taken
  }
  // An opening is a warm-up; a hard one is not an opening.
  const place = item => (item.kind === 'opening' ? 0 : item.kind === 'close' ? 100 : Number(item.difficulty) || 3)
  return { questions: chosen.map(item => [place(item) + random() * 0.5, item]).sort((a, b) => a[0] - b[0]).map(entry => entry[1]), missing }
}
