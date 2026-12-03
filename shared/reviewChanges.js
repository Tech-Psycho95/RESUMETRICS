// Turns a tool's result into suggestions the person accepts one at a time, each with the text before and after, so
// nothing on the page changes until they say so (NIMBUS tools marked `review`).
import { itemLabel } from './nimbusResumeOps.js'

const list = value => Array.isArray(value) ? value : []
const strip = value => String(value ?? '').replace(/\[\/?[bius]\]/g, '').trim()
const lines = values => list(values).map(strip).filter(Boolean).join('\n')

const entryText = value => [
  [value.role ?? value.name ?? value.degree, value.company ?? value.institution].filter(Boolean).join(', '),
  [value.startDate, value.endDate].filter(Boolean).join(' – '),
  value.description, lines(value.techStack ? [value.techStack.join(', ')] : []), lines(value.bullets), lines(value.details)
].map(strip).filter(Boolean).join('\n')

/** { before, after } for one operation against the resume and letter as they are now, or null (nothing to read). */
export function changeText(operation, { resumeData = {}, letter = null } = {}) {
  const item = list(resumeData[operation.section])[operation.itemIndex] ?? {}
  const paragraphs = list(letter?.paragraphs)
  switch (operation.type) {
    case 'set_field': return { before: strip(resumeData[operation.target]), after: strip(operation.value) }
    case 'set_bullet': return { before: strip(operation.expect), after: strip(operation.value) }
    case 'remove_bullet': return { before: strip(operation.expect), after: '' }
    case 'append_bullets': return { before: '', after: lines(operation.values) }
    case 'replace_bullets': return { before: lines(item.bullets), after: lines(operation.values) }
    case 'append_skills': return { before: '', after: `Skills: ${list(operation.values).join(', ')}` }
    case 'remove_skill': return { before: `Skill: ${operation.value}`, after: '' }
    case 'append_list': return { before: '', after: lines(operation.values) }
    case 'remove_list_entry': return { before: strip(operation.expect), after: '' }
    case 'remove_item': return { before: strip(operation.expect) || itemLabel(operation.section, item), after: '' }
    case 'remove_link': return { before: strip(operation.expect), after: '' }
    case 'add_item': return { before: '', after: entryText(operation.value ?? {}) }
    case 'set_item_field': return { before: strip(item[operation.field]), after: strip(operation.value) }
    case 'set_item_list': return { before: list(item[operation.field]).join(', '), after: list(operation.values).join(', ') }
    case 'set_paragraph': return { before: strip(paragraphs[operation.index]?.text), after: strip(operation.text) }
    case 'insert_paragraph': return { before: '', after: strip(operation.text) }
    case 'remove_paragraph': return { before: strip(paragraphs[operation.index]?.text), after: '' }
    case 'replace_paragraphs': return { before: paragraphs.map(entry => strip(entry.text)).filter(Boolean).join('\n\n'), after: list(operation.values).map(strip).join('\n\n') }
    case 'set_letter_field': return { before: '', after: strip(operation.value) }
    default: return null
  }
}

const withChanges = (item, document) => ({
  ...item,
  changes: list(item.operations).map(operation => changeText(operation, document)).filter(change => change && change.before !== change.after)
})

/** A validated turn → the same turn, with any direct edit turned into suggestions and every one showing its change. */
export function asReview(turn, document) {
  if (turn.mode === 'edit') {
    const items = turn.steps.map((step, position) => withChanges({ id: `i${position + 1}`, title: step.title, why: '', kind: 'rewrite', impact: 'medium', operations: step.operations }, document))
    const { steps: _steps, ...rest } = turn
    return { ...rest, mode: 'suggest', items, message: turn.message || 'Here is what I’d change.' }
  }
  if (turn.mode === 'suggest') return { ...turn, items: turn.items.map(item => item.operations ? withChanges(item, document) : item) }
  return turn
}
