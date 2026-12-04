// NIMBUS tools (docs/nimbus-audit-plan.md): the few jobs worth handing to NIMBUS. Everything mechanical is in the
// Checks list (shared/resumeChecks.js) or done by hand on the page. One catalogue for the browser (the tool list and
// its questions) and the server (answer checks, the request the model sees, the operations each tool may return,
// Free/Pro and the per-resume AI-edit allowance).
//
// engine: 'local' runs in the browser with no AI; 'ai' is a model call on the server and counts as one AI edit when
//         it comes back with a result.
// tier:   'free' or 'pro'. proIf(answers) makes one answer Pro (the whole resume or letter).
// mode:   what the model must return: 'edit' or 'suggest'. review: an edit is shown as suggestions with the text
//         before and after, so nothing changes until the person accepts it.
// ops:    the only operations a tool may return; the server rejects the rest.
// hidden: not in the list; started from another tool's result.
import { itemLabel } from './nimbusResumeOps.js'

const list = value => Array.isArray(value) ? value : []
const strip = value => String(value ?? '').replace(/\[\/?[bius]\]/g, '').replace(/\s+/g, ' ').trim()
const short = (value, max = 56) => { const text = strip(value); return text.length > max ? `${text.slice(0, max - 1)}…` : text }

export const SECTION_LABELS = Object.freeze({ summary: 'Summary', experience: 'Experience', projects: 'Projects', education: 'Education', skills: 'Skills', certifications: 'Certifications', achievements: 'Achievements', languages: 'Languages' })
export const MAX_ANSWER = 600
export const MAX_LONG_ANSWER = 4000
// Follow-ups within one task (answering a question NIMBUS asked, or carrying out one of its suggestions).
export const MAX_FOLLOW_UPS = 8

// ---- Question builders ----
const options = values => values.map(value => typeof value === 'string' ? { value, label: value } : value)
const choice = (id, text, values, extra = {}) => ({ id, text, kind: 'choice', choices: options(values), ...extra })
const typed = (id, text, { max = MAX_ANSWER, optional = false, placeholder = '', ...extra } = {}) => ({ id, text, kind: 'text', max, optional, placeholder, ...extra })
const entry = (id, text, sections, extra = {}) => ({ id, text, kind: 'entry', sections, ...extra })
const bullet = (id, text, extra = {}) => ({ id, text, kind: 'bullet', fromSelection: true, ...extra })
const paragraph = (id, text, extra = {}) => ({ id, text, kind: 'paragraph', fromSelection: true, ...extra })
// A role: chips from the last one chosen, the headline and the roles on the resume, or typed.
const role = (id, text, extra = {}) => ({ id, text, kind: 'choice', suggest: 'roles', allowTyped: true, max: 80, choices: [], ...extra })

// The typing box on the editing tools: optional, and as long as the person likes.
const note = text => typed('note', text, { max: MAX_LONG_ANSWER, optional: true, placeholder: 'Type as much as you like, or press Skip…' })
const TYPED_RULE = 'Take from it what matters for this task and follow it as far as this task allows. Whatever it says to leave alone or not to say comes before the task: obey that exactly. What it says I did or know is a fact you may use; a wish, a target or a job’s requirements are not things I have done.'
const asked = a => a.note ? `\nWhat I typed for you, in my own words. ${TYPED_RULE}\n"""${a.note}"""` : ''
const aim = a => `What I am aiming for, in my own words: """${a.role}""". Work out the role and what to stress from it. ${TYPED_RULE}`
const AIM_QUESTION = 'Which role are you aiming at? Pick one, or type as much as you like about what you want.'

const BULLET_SECTIONS = ['experience', 'projects']
const NO_FACTS = 'Use only facts already on the resume or given in this request; never invent numbers, names, tools or dates.'
// What a strong bullet is, in one place for every tool that writes them.
export const BULLET_RULES = 'Each bullet starts with a past-tense action verb (present tense for a current role), says what was done, and stays under 30 words. Add what came of it only when the resume or the person states it: otherwise stop after what was done, with no ending such as "ensuring…", "improving…", "increasing…" or "to facilitate…". No "I", "me" or "my". Plain words: no "spearheaded", "leveraged", "utilised" or "results-driven". Keep every number, name and tool of the text you replace.'

// ---------------------------------------------------------------------------------------------------------------
// Resume tools
// ---------------------------------------------------------------------------------------------------------------
export const RESUME_FEATURES = Object.freeze([
  { id: 'tailor', label: 'Tailor to a job', blurb: 'Match your resume to a job post, change by change.', engine: 'local', tier: 'pro', questions: [] },
  { id: 'ats-ready', label: 'ATS Adjustment', blurb: 'Fixes dates, symbols, headings and order. Type anything else you want adjusted.', engine: 'local', tier: 'free', withInput: 'ats-note',
    questions: [note('Anything in particular to adjust? For example the job or system you are applying to.')] },
  { id: 'fix-english', label: 'Fix my English', blurb: 'Grammar and clear wording, line by line. Your facts stay.', engine: 'ai', tier: 'free', mode: 'suggest', review: true, ops: ['set_bullet', 'set_field'], fields: ['summary', 'headline'], needs: ['bullets'], keepFacts: true,
    questions: [note('Anything to keep in mind? For example British spelling, or a tone you like.')],
    prompt: a => `Correct the English of my summary (set_field summary), headline and every experience and project bullet (set_bullet): grammar, spelling, punctuation, articles, tense (present for a role that is still current, past for one that ended), and sentences that are hard to follow. No “I” or “my” in bullets. Change only what has a mistake or is unclear, and change as little as that needs: keep my meaning, every fact, number, name and tool, and my spelling style (British, Indian or American). Do not add results, adjectives or claims, and do not make plain sentences fancier. Reply mode "suggest" with one item per line you changed, kind rewrite, whose title names the mistake in a few words. If the English is already right, say so in conversation mode. ${NO_FACTS}${asked(a)}` },
  { id: 'improve-bullets', label: 'Improve bullets', blurb: 'Stronger, shorter bullets, shown before and after.', engine: 'ai', tier: 'free', mode: 'suggest', review: true, ops: ['set_bullet'], needs: ['bullets'],
    proIf: a => a.scope === 'whole',
    questions: [
      choice('scope', 'Which bullets?', [{ value: 'bullet', label: 'One bullet' }, { value: 'entry', label: 'One role or project' }, { value: 'whole', label: 'The whole resume', pro: true }], { selectionValue: 'bullet' }),
      bullet('bullet', 'Which bullet?', { when: { scope: 'bullet' } }),
      entry('entry', 'Which role or project?', BULLET_SECTIONS, { withBullets: true, when: { scope: 'entry' } })
    ],
    prompt: (a, labels) => `${a.scope === 'bullet' ? `Improve one bullet (set_bullet ${a.bullet}, currently “${labels.bullet}”) and change no other.` : a.scope === 'entry' ? `Improve the bullets of ${labels.entry} (${a.entry}) with set_bullet and change no other entry.` : 'Go through every experience and project bullet and improve them with set_bullet.'} Change only bullets that have a real problem: a weak or duty opener ("Responsible for", "Worked on", "Helped"), more than 30 words, vague wording, or an outcome the resume supports but the bullet leaves out. Reply mode "suggest" with one item per bullet, kind rewrite, whose title names the problem in a few words (for example "Opens with a duty, not an action"). Leave good bullets alone; if none need work, say so in conversation mode. ${BULLET_RULES} ${NO_FACTS}` },
  { id: 'results-first', label: 'Reorder results', blurb: 'Moves the outcome you already state to the front of the line.', engine: 'ai', tier: 'pro', mode: 'suggest', review: true, ops: ['set_bullet'], needs: ['bullets'], keepFacts: true,
    questions: [note('Anything to stress? For example which results matter most to you.')],
    prompt: a => `Find experience and project bullets that already state an outcome (a number, a change, something that improved, was won or delivered) but bury it after the activity, and rewrite each so the outcome comes first, then how: “Raised policy renewals by 18% by calling customers before expiry”. Use set_bullet. Only reorder and tighten what the bullet already says: never add an outcome, a number or a cause, and leave bullets with no stated outcome alone. Reply mode "suggest" with one item per bullet, kind rewrite, whose title names the outcome now leading. If none state a buried outcome, say so in conversation mode. ${BULLET_RULES} ${NO_FACTS}${asked(a)}` },
  { id: 'strongest-first', label: 'Lead with your best', blurb: 'Reorders bullets and projects for a role. No wording changes.', engine: 'ai', tier: 'free', mode: 'suggest', review: true, ops: ['replace_bullets', 'move_item'], needs: ['bullets'], reorderOnly: true,
    questions: [role('role', AIM_QUESTION, { max: MAX_LONG_ANSWER })],
    prompt: a => `${aim(a)}\nReorder my resume so what matters most for that aim is read first. Within each experience and project entry, put the strongest and most relevant bullets first with replace_bullets, whose values are exactly my existing bullets for that entry, copied character for character, only in a new order. Put the most relevant projects first with move_item (section projects). Never move jobs or education: they stay newest first. Change no wording and add or drop nothing. Reply mode "suggest" with one item per entry you would reorder, kind reorder, whose title says what now leads and why. If the order is already right, say so in conversation mode.` },
  { id: 'headline', label: 'Headline for your role', blurb: 'The line under your name, aimed at the job you want.', engine: 'ai', tier: 'free', mode: 'edit', review: true, ops: ['set_field'], fields: ['headline'], maxWords: 14, aimed: true,
    questions: [role('role', AIM_QUESTION, { max: MAX_LONG_ANSWER })],
    prompt: a => `${aim(a)}\nWrite the headline under my name (set_field headline) for that aim: at most 12 words, shaped as “role · area of work · strength”. Every part must be something my resume actually shows: never add a strength, area or duty it does not mention. Use the role title I am aiming at only if my experience shows I have done that work. If it does not, lead with what I am now. Either way the headline must name the role I am aiming for, as the aim if I have not done it (“… moving into …”). Follow it with one or two real strengths from my resume. No sentences, no “I”, no stock words such as “passionate” or “results-driven”. ${NO_FACTS}` },
  { id: 'summary', label: 'Summary', blurb: 'Write or rewrite it for the role you want.', engine: 'ai', tier: 'free', mode: 'edit', review: true, ops: ['set_field'], fields: ['summary'],
    questions: [role('role', 'Which role should it aim at?'), choice('length', 'How long should it be?', ['1 line', '2 lines', '3 lines'])],
    prompt: a => `Write my professional summary (set_field summary) for a ${a.role} role, about ${a.length} long, leading with the experience, projects and skills on my resume that matter most for that role. Replace the current summary if there is one. No "I", "me" or "my", and no stock phrases such as "results-driven" or "passionate". ${NO_FACTS}` },
  { id: 'add-notes', label: 'Add from my notes', blurb: 'Paste notes about a job, project or award; NIMBUS writes it in.', engine: 'ai', tier: 'free', mode: 'edit', review: true,
    ops: ['add_item', 'set_item_field', 'set_item_list', 'replace_bullets', 'append_bullets', 'append_list', 'append_skills'],
    questions: [
      typed('notes', 'Paste or type what you did. Plain notes are fine.', { max: MAX_LONG_ANSWER, placeholder: 'A job, a project, an award or a certificate…' }),
      typed('links', 'Any links? (optional)', { max: 300, optional: true, placeholder: 'A web address' })
    ],
    prompt: a => `Put what these notes describe on my resume. Decide what each part is: a job or internship (experience), a project, more detail for an entry already there, an achievement or a certification. A new job or project: add_item. Something already on the resume: change that entry in place (append_bullets, replace_bullets, set_item_field) and do not ask whether to replace it. An award: append_list achievements. A certificate or licence: append_list certifications. Then add with append_skills only the main tools or skills the notes name that Skills lacks. ${BULLET_RULES} A job needs a role and an employer: if the notes give neither, ask (mode question). Never invent dates; a single year is the end date only. Notes: ${a.notes}${a.links ? `\nLinks: ${a.links}` : ''}` },
  { id: 'one-page', label: 'Fit to one page', blurb: 'Tightens spacing and size first, then suggests what to cut.', engine: 'local', tier: 'free', questions: [], then: 'one-page-cut' },
  { id: 'ats-note', label: 'ATS Adjustment', blurb: 'Adjusts for what you typed.', engine: 'ai', tier: 'free', mode: 'suggest', review: true, hidden: true, ops: ['set_bullet', 'set_field', 'append_skills', 'remove_skill', 'set_item_field'], fields: ['summary', 'headline'], keepFacts: true,
    questions: [typed('note', 'What should be adjusted?', { max: MAX_LONG_ANSWER })],
    prompt: a => `Adjust my resume so that applicant tracking systems read and match it better, doing what I ask below. Use the standard names for the skills, tools and job titles I already have (spell out a short form once beside it), and add a skill only when my resume or my words show I have it. Never pad with keywords, and describe no work as bigger or different than my line does. Reply mode "suggest" with one item per change, whose title says what it helps an ATS find. If nothing honest would help, say so in conversation mode. ${BULLET_RULES} ${NO_FACTS}${asked(a)}` },
  { id: 'one-page-cut', label: 'Suggest what to cut', blurb: 'What can honestly go to get to one page.', engine: 'ai', tier: 'pro', mode: 'suggest', review: true, hidden: true, legacy: 'one-page',
    ops: ['remove_bullet', 'remove_item', 'remove_list_entry', 'remove_skill', 'remove_link', 'set_bullet', 'set_field'], fields: ['summary'],
    questions: [],
    prompt: () => 'Suggest the smallest safe set of cuts needed for one page. Prefer duplicate or weak bullets, a redundant summary, generic filler skills and duplicate links; shorten long bullets before removing content. Never remove a degree, current education, a real skill or the newest experience. If one page would need an important loss, say so instead of forcing it.' }
])

// ---------------------------------------------------------------------------------------------------------------
// Cover letter tools
// ---------------------------------------------------------------------------------------------------------------
const LETTER_NO_FACTS = 'Use only facts from RESUME, JOB, LETTER or this request; never invent company facts, numbers or names.'
const LETTER_VOICE = 'Plain, direct sentences. No "I am writing to apply", no "passionate", "team player" or "hard-working", no exclamation marks.'
export const LETTER_FEATURES = Object.freeze([
  { id: 'letter-write', label: 'Write my letter', blurb: 'A short letter for this job, built on one real story.', engine: 'ai', tier: 'pro', mode: 'edit', review: true, ops: ['replace_paragraphs', 'set_letter_field'],
    questions: [
      typed('job', 'Which role and company? (leave empty to use the job post)', { max: 160, optional: true, placeholder: 'Office Manager at Northwind' }),
      typed('why', 'What drew you to this company? (optional)', { max: 600, optional: true, placeholder: 'Their work, a product, a value…' }),
      choice('tone', 'Which tone?', ['Formal', 'Warm', 'Confident'])
    ],
    prompt: a => `Write my cover letter with replace_paragraphs (opening, proof, fit, closing)${a.job ? ` for ${a.job}` : ''}, 180 to 300 words in all. The opening names the role once and my strongest match. The proof tells one real piece of work from RESUME with its context, answering two or three things JOB asks for; do not restate resume bullets one after another. ${a.why ? `Why this company, in my words: ${a.why}.` : 'I gave no reason for this company, so keep the fit paragraph to facts in JOB and claim no special interest.'} The closing is one or two sentences with a plain next step. Tone: ${a.tone.toLowerCase()}. Do not name a recipient that is not in LETTER or JOB. ${LETTER_VOICE} ${LETTER_NO_FACTS}` },
  { id: 'letter-rewrite', label: 'Rewrite', blurb: 'Make a paragraph clearer, shorter or warmer, or add one.', engine: 'ai', tier: 'free', mode: 'edit', review: true, ops: ['set_paragraph', 'insert_paragraph', 'remove_paragraph'],
    proIf: a => a.scope === 'whole',
    questions: [
      choice('scope', 'What should change?', [{ value: 'paragraph', label: 'One paragraph' }, { value: 'new', label: 'Add a paragraph' }, { value: 'whole', label: 'The whole letter', pro: true }], { selectionValue: 'paragraph' }),
      paragraph('paragraph', 'Which paragraph?', { when: { scope: 'paragraph' } }),
      typed('about', 'What should it say?', { max: 800, placeholder: 'The opening, why this company, a project…', when: { scope: 'new' } }),
      choice('how', 'How should it read?', ['Clearer', 'Shorter', 'More specific', 'Warmer', 'More formal', 'More confident'], { when: { scope: ['paragraph', 'whole'] } })
    ],
    prompt: (a, labels) => a.scope === 'new'
      ? `Add ONE paragraph to my letter with insert_paragraph, placed where it belongs (an opening first, a closing last, anything else before the closing). It should say: ${a.about}. Change no other paragraph. ${LETTER_VOICE} ${LETTER_NO_FACTS}`
      : a.scope === 'paragraph'
        ? `Rewrite only paragraph ${a.paragraph} (“${labels.paragraph}”) with set_paragraph to be ${a.how.toLowerCase()}. Keep its facts. Change no other paragraph. ${LETTER_VOICE} ${LETTER_NO_FACTS}`
        : `Rewrite the letter's paragraphs with set_paragraph to be ${a.how.toLowerCase()}${a.how === 'Shorter' ? ', under 250 words in all (remove_paragraph only for one that adds nothing)' : ''}. Keep every fact. ${LETTER_VOICE} ${LETTER_NO_FACTS}` }
])

const CATALOGUES = { resume: RESUME_FEATURES, letter: LETTER_FEATURES }
export const featuresFor = document => CATALOGUES[document === 'letter' ? 'letter' : 'resume']
export const findFeature = (document, id) => featuresFor(document).find(feature => feature.id === id) ?? null
export const isProRun = (feature, answers = {}) => feature.tier === 'pro' || Boolean(feature.proIf?.(answers))

// ---- Preconditions ----
const entries = (resume, sections = ['experience', 'projects', 'education']) => sections.flatMap(section => list(resume?.[section]).map((item, index) => ({ section, index, item })))
const bulletsOf = resume => BULLET_SECTIONS.flatMap(section => list(resume?.[section]).flatMap(item => list(item?.bullets))).filter(text => strip(text))
const NEEDS = {
  bullets: [ctx => bulletsOf(ctx.resumeData).length > 0, 'Add a bullet to a role or project first.']
}
/** { ok, reason } for opening a tool with the document as it is now. */
export function featureAvailability(feature, ctx = {}) {
  for (const need of feature.needs ?? []) {
    const [test, reason] = NEEDS[need] ?? []
    if (test && !test(ctx)) return { ok: false, reason }
  }
  return { ok: true, reason: '' }
}

// ---- Choices for a question (the chips, and what the server accepts) ----
const entryLabel = (section, item, index) => short(itemLabel(section, item)) || `${SECTION_LABELS[section]} entry ${index + 1}`
const selectionBullet = selection => /^(experience|projects|education)\.\d+\.(bullets|details)\.\d+$/.test(String(selection?.path ?? '')) ? selection.path : null
export const paragraphIndexOfPath = (letter, path) => {
  const id = String(path ?? '').match(/^letter\.paragraph\.(.+)$/)?.[1]
  const index = id ? list(letter?.paragraphs).findIndex(item => item.id === id) : -1
  return index >= 0 ? index : null
}
const readPath = (source, path) => String(path).split('.').reduce((current, key) => current?.[/^\d+$/.test(key) ? Number(key) : key], source)

/** The chips a question offers: [{ value, label, pro? }]. Empty for typed questions. */
export function choicesFor(question, ctx = {}) {
  const resume = ctx.resumeData ?? {}
  if (question.kind === 'entry') {
    return entries(resume, question.sections)
      .filter(({ item }) => !question.withBullets || list(item.bullets).filter(strip).length > 0)
      .map(({ section, index, item }) => ({ value: `${section}.${index}`, label: entryLabel(section, item, index) }))
  }
  if (question.kind === 'bullet') {
    return ['experience', 'projects', 'education'].flatMap(section => list(resume[section]).flatMap((item, itemIndex) => {
      const key = section === 'education' ? 'details' : 'bullets'
      return list(item?.[key]).map((text, bulletIndex) => ({ value: `${section}.${itemIndex}.${key}.${bulletIndex}`, label: short(text, 70) })).filter(option => option.label)
    }))
  }
  if (question.kind === 'paragraph') {
    return list(ctx.letter?.paragraphs).map((item, index) => ({ value: String(index), label: `${index + 1}. ${short(item.text, 60) || '(empty)'}` })).filter((option, index) => strip(ctx.letter.paragraphs[index].text))
  }
  if (question.suggest === 'roles') {
    const roles = [ctx.targetRole, strip(resume.headline).split(/[|·,–-]/)[0], ...list(resume.experience).map(item => strip(item.role))].map(value => strip(value)).filter(value => value && value.length <= 60)
    return [...new Set(roles)].slice(0, 4).map(value => ({ value, label: value }))
  }
  return question.choices ?? []
}

const holds = (when, answers) => Object.entries(when).every(([key, value]) => Array.isArray(value) ? value.includes(answers[key]) : answers[key] === value)
/** Questions still to ask, in order, given the answers so far (conditional ones only when their condition holds). */
export const questionsToAsk = (feature, answers = {}) => (feature.questions ?? []).filter(question => !question.when || holds(question.when, answers))

/** An answer the selection on the page already gives (a selected bullet or paragraph), or undefined. */
export function answerFromSelection(question, ctx = {}) {
  const bulletPath = selectionBullet(ctx.selection)
  const paragraphIndex = paragraphIndexOfPath(ctx.letter, ctx.selection?.path)
  if (question.selectionValue === 'bullet') return bulletPath ? 'bullet' : undefined
  if (question.selectionValue === 'paragraph') return paragraphIndex === null ? undefined : 'paragraph'
  if (!question.fromSelection) return undefined
  if (question.kind === 'bullet') return bulletPath ?? undefined
  if (question.kind === 'paragraph') return paragraphIndex === null ? undefined : String(paragraphIndex)
  return undefined
}

export class FeatureAnswerError extends Error {
  constructor(message) { super(message); this.name = 'FeatureAnswerError' }
}

/**
 * Checks every answer against what the question offered (the server never trusts the browser's chips).
 * Returns { answers, labels }: labels carry the human text for entries, bullets and paragraphs the prompt quotes.
 */
export function checkAnswers(feature, raw = {}, ctx = {}) {
  const input = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const answers = {}
  const labels = {}
  for (const question of questionsToAsk(feature, input)) {
    const value = input[question.id]
    const empty = value === undefined || value === null || (typeof value === 'string' && !value.trim())
    if (empty) {
      if (question.optional) continue
      throw new FeatureAnswerError(`Answer “${question.text}” first.`)
    }
    if (typeof value !== 'string') throw new FeatureAnswerError(`The answer to “${question.text}” must be text.`)
    const text = value.trim()
    if (question.kind === 'text') {
      if (text.length > (question.max ?? MAX_ANSWER)) throw new FeatureAnswerError(`The answer to “${question.text}” is too long.`)
      answers[question.id] = text
      continue
    }
    const match = choicesFor(question, ctx).find(option => option.value === text)
    if (match) { answers[question.id] = text; labels[question.id] = match.label; continue }
    if (question.allowTyped && text.length <= (question.max ?? MAX_ANSWER)) { answers[question.id] = text; labels[question.id] = text; continue }
    throw new FeatureAnswerError(`“${text.slice(0, 40)}” isn’t one of the choices for “${question.text}”.`)
  }
  if (labels.bullet) labels.bullet = strip(readPath(ctx.resumeData ?? {}, answers.bullet))
  if (labels.paragraph) labels.paragraph = short(ctx.letter?.paragraphs?.[Number(answers.paragraph)]?.text, 80)
  labels.jobTitle = ctx.job?.title ?? ''
  return { answers, labels }
}

/**
 * The person's own words in a run's answers: what they typed. The prompt built around them is ours and is never
 * treated as a source of facts (it names tools and verbs as examples).
 */
export const personWords = (feature, answers = {}) => (feature.questions ?? [])
  .filter(question => question.kind === 'text' || question.allowTyped)
  .map(question => answers[question.id]).filter(Boolean)

/** The request the model sees for one tool run. */
export const featureInstruction = (feature, answers, labels) => feature.prompt?.(answers, labels) ?? feature.label

/** Readable "question → answer" lines for the history list. */
export function answerLog(feature, answers = {}, ctx = {}) {
  return questionsToAsk(feature, answers).filter(question => answers[question.id] !== undefined && answers[question.id] !== '').map(question => {
    const value = answers[question.id]
    const option = question.kind === 'text' ? null : choicesFor(question, ctx).find(item => item.value === value)
    return { question: question.text, answer: option?.label ?? String(value) }
  })
}
