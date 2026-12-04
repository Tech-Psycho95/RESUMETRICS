// "ATS Adjustment", the mechanical part: every safe, mechanical fix at once, with no AI. Nothing the person wrote is reworded: dates
// written one way, symbols and skill ratings removed, standard headings and order, newest first, repeats and personal
// details out, proven skills listed. Each step is worked out on the result of the one before, and the same operations
// are then applied by the editor, so one Undo takes them all back. Pure.
import { applyNimbusOperations } from './applyNimbusOperations.js'
import { movesFor, resumeChecks } from '../../shared/resumeChecks.js'
import { formatResumeDate, parseResumeDate } from '../../shared/resumeLint.js'
import { followsStandardOrder, sectionForHeading, STANDARD_HEADINGS } from '../../shared/sectionHeadings.js'
import { yearsOfExperience } from '../../shared/jdScoring.js'
import { CONFIGURABLE_SECTIONS, normalizeSectionSettings } from '../editor/sectionSettings.js'

const list = value => (Array.isArray(value) ? value : [])
const PRESENT = /^(present|current|now|till date|to date|ongoing)$/i
// Emoji, stars, ticks, arrows, shapes and the private-use glyphs PDF bullets turn into. Not ©, ® or ™.
const SYMBOLS = /(?![©®™])[\p{Extended_Pictographic}★☆✓✔✗✘➤►▶◆◇■□●○♦❖→⇒➔➜⭐✦✧☐☑☒-️‍]/gu
const LEADING_GLYPH = /^\s*(?:[•·▪‣◦*]|-(?=\s))\s*/
// A rating after a skill: stars or dots, "4/5", "80%", "(4)".
const RATING = /\s*(?:[:\-–|]\s*)?(?:[([]\s*)?(?:[★☆●○■□]+|\d+(?:\.\d+)?\s*\/\s*(?:5|10)|\d{1,3}\s*%|(?<=\()\s*\d\s*(?=\)))(?:\s*[)\]])?\s*$/

export const cleanSymbols = value => {
  const text = String(value ?? '')
  const cleaned = text.replace(LEADING_GLYPH, '').replace(SYMBOLS, '').replace(/[ \t]{2,}/g, ' ').replace(/\s+([,.;:])/g, '$1').trim()
  return cleaned === text.trim() ? text : cleaned
}
export const withoutRating = value => {
  const text = String(value ?? '')
  const cleaned = cleanSymbols(text.replace(RATING, ''))
  return cleaned || text
}

function dateOperations({ resumeData }) {
  return ['experience', 'education'].flatMap(section => list(resumeData[section]).flatMap((item, itemIndex) => ['startDate', 'endDate'].flatMap(field => {
    const value = String(item?.[field] ?? '').trim()
    if (!value) return []
    const date = parseResumeDate(value)
    const next = PRESENT.test(value) ? 'Present' : date?.month ? formatResumeDate(date, 'Mon YYYY') : value
    return next === value ? [] : [{ type: 'set_item_field', section, itemIndex, field, value: next }]
  })))
}

function symbolOperations({ resumeData }) {
  const operations = []
  for (const target of ['headline', 'summary']) {
    const value = String(resumeData[target] ?? '')
    const cleaned = cleanSymbols(value)
    if (value && cleaned && cleaned !== value) operations.push({ type: 'set_field', target, value: cleaned })
  }
  for (const section of ['experience', 'projects']) {
    list(resumeData[section]).forEach((item, itemIndex) => {
      const bullets = list(item?.bullets)
      const cleaned = bullets.map(cleanSymbols).filter(Boolean)
      if (cleaned.length && cleaned.join('\n') !== bullets.join('\n')) operations.push({ type: 'replace_bullets', section, itemIndex, values: cleaned })
    })
  }
  for (const [category, skills] of Object.entries(resumeData.skills ?? {})) {
    const cleaned = [...new Set(list(skills).map(withoutRating).filter(Boolean))]
    if (cleaned.length && cleaned.join('\n') !== list(skills).join('\n')) operations.push({ type: 'replace_skills', category, values: cleaned })
  }
  for (const target of ['certifications', 'achievements', 'languages']) {
    const values = list(resumeData[target]).filter(value => typeof value === 'string')
    const cleaned = values.map(target === 'languages' ? withoutRating : cleanSymbols).filter(Boolean)
    if (cleaned.length && cleaned.join('\n') !== values.join('\n')) operations.push({ type: 'replace_list', target, values: cleaned })
  }
  return operations
}

// Standard headings, and the standard order (Education may come straight after the summary for a fresher).
function sectionOperations({ resumeData, presentation }) {
  const settings = normalizeSectionSettings(presentation?.sections)
  const operations = Object.entries(settings.titles ?? {})
    .filter(([section, title]) => sectionForHeading(title) !== section)
    .map(([section]) => ({ type: 'rename_section', section, title: STANDARD_HEADINGS[section] }))
  const fresher = yearsOfExperience(resumeData) < 2
  if (settings.order?.length && !followsStandardOrder(settings.order, { fresher })) operations.push({ type: 'reorder_sections', order: [...CONFIGURABLE_SECTIONS] })
  return operations
}

// The checks whose Fix is safe to press without reading it first. Removing a repeated bullet stays a choice.
const SAFE_CHECK = /^(duplicate-skills|duplicate-links|filler-skills|unlisted-skills|group-skills|punctuation|tense-|personal-|wording-)/
const checkFix = pattern => ({ resumeData, presentation }) => resumeChecks(resumeData, { sections: presentation?.sections ?? {} }).find(check => pattern.test(check.id) && check.operations?.length)?.operations ?? []

function newestFirst({ resumeData }) {
  return ['experience', 'education'].flatMap(section => {
    const items = list(resumeData[section])
    const value = item => {
      const end = String(item?.endDate || item?.startDate || '').trim()
      if (PRESENT.test(end)) return Number.MAX_SAFE_INTEGER
      const date = parseResumeDate(end)
      return date ? date.year * 12 + (date.month ?? 12) : null
    }
    if (items.length < 2 || items.some(item => value(item) === null)) return []
    const order = items.map((item, index) => ({ index, end: value(item) })).sort((a, b) => b.end - a.end || a.index - b.index).map(entry => entry.index)
    return movesFor(section, items, order)
  })
}

/**
 * { resumeData, presentation, template } → { operations, notes }. notes are what only the person can decide.
 */
export function atsReadyFixes({ resumeData, presentation = {}, template = null }) {
  let state = { resumeData, presentation }
  const operations = []
  // One operation at a time, so a fix that cannot be applied never takes the others with it.
  const run = fix => {
    for (const operation of fix(state)) {
      try {
        const applied = applyNimbusOperations(state, [operation])
        state = { resumeData: applied.resumeData, presentation: applied.presentation }
        operations.push(operation)
      } catch (error) {
        console.warn('One ATS fix could not be applied:', operation.type, error.message)
      }
    }
  }
  run(symbolOperations)
  run(dateOperations)
  // Each check is taken one at a time: its operations quote the text as it is at that moment.
  const done = new Set()
  for (let round = 0; round < 20; round += 1) {
    const check = resumeChecks(state.resumeData, { sections: state.presentation?.sections ?? {} }).find(item => SAFE_CHECK.test(item.id) && item.operations?.length && !done.has(item.id))
    if (!check) break
    done.add(check.id)
    run(checkFix(new RegExp(`^${check.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`)))
  }
  run(newestFirst)
  run(sectionOperations)

  const notes = []
  if (template && (!template.atsProfile?.safe)) notes.push('Your template has columns, icons or a photo, which many systems read badly: pick a single-column one in Templates.')
  else if (template?.supportsPhoto && presentation?.photo?.uploaded && presentation.photo.visible !== false) notes.push('A photo is showing. Most employers’ systems ignore it, and some recruiters would rather not have one.')
  const custom = list(resumeData.customSections).map(section => String(section?.title ?? '').trim()).filter(title => title && !sectionForHeading(title) && title.toLowerCase() !== 'additional information')
  if (custom.length) notes.push(`Consider renaming your own section “${custom[0]}” to “Additional Information”.`)
  return { operations, notes }
}
