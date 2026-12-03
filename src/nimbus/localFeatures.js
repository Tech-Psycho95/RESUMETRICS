// NIMBUS tools that run in the browser with no AI (shared/nimbusFeatures.js, engine 'local'). Each returns operations
// the editor's applier accepts, or an action that opens another page. Pure.

import { atsReadyFixes } from './atsReady.js'

// The fixes are applied at once, so what changed is said plainly.
const CHANGES = {
  set_item_field: 'dates written one way', replace_bullets: 'bullets tidied', set_bullet: 'bullets tidied', set_field: 'symbols removed',
  replace_skills: 'skill ratings removed', remove_skill: 'extra or repeated skills removed', append_skills: 'skills your work shows added',
  replace_list: 'lists tidied', remove_list_entry: 'personal details removed', remove_link: 'repeated links removed',
  move_item: 'newest put first', rename_section: 'standard headings', reorder_sections: 'standard section order'
}
const changedBy = operations => {
  const lines = [...new Set(operations.map(operation => CHANGES[operation.type] ?? 'small fixes'))].join(', ')
  return `${lines[0].toUpperCase()}${lines.slice(1)}`
}

/** Run one tool: { title, operations, message } or { action }. state: { resumeData, presentation, template }. */
export function runLocalFeature(id, state = {}) {
  if (id === 'ats-ready') {
    if (!state.resumeData) return { title: '', operations: [], message: 'Open a resume first.' }
    const { operations, notes } = atsReadyFixes(state)
    const done = operations.length ? `${changedBy(operations)}. Undo takes it all back.` : 'Nothing mechanical is left to fix for an ATS.'
    return { title: 'Make it ATS-ready', operations, message: [done, ...notes].join(' ') }
  }
  if (id === 'tailor') return { action: 'open-tailor' }
  if (id === 'one-page') return { title: 'Fit to one page', operations: [{ type: 'fit_one_page' }], message: '' }
  return { title: '', operations: [], message: 'That tool isn’t available here.' }
}
