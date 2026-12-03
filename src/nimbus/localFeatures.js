// NIMBUS tools that run in the browser with no AI (shared/nimbusFeatures.js, engine 'local'). Each returns operations
// the editor's applier accepts, or an action that opens another page. Pure.

/** Run one tool: { title, operations, message } or { action }. */
export function runLocalFeature(id) {
  if (id === 'tailor') return { action: 'open-tailor' }
  if (id === 'one-page') return { title: 'Fit to one page', operations: [{ type: 'fit_one_page' }], message: '' }
  return { title: '', operations: [], message: 'That tool isn’t available here.' }
}
