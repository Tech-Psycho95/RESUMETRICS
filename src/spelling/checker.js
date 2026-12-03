// Loads Harper the first time a page is checked (about 8 MB compressed, cached by the browser after that) and keeps
// one checker, running in a web worker, for the whole app.
import { dialectOf, keepFinding, toUtf16Offsets } from './spellingCore.js'

let loading = null
const cache = new Map()
let taught = ''
let dialect = ''

async function load() {
  loading ??= (async () => {
    const [harper, { slimBinary }] = await Promise.all([import('harper.js'), import('harper.js/slimBinary')])
    const linter = new harper.WorkerLinter({ binary: slimBinary, dialect: harper.Dialect.Indian })
    await linter.setup()
    return { linter, harper }
  })().catch(error => { loading = null; throw error })
  return loading
}

/** Teach the person's own words and match the dialect to what they wrote. */
async function prepare(words, sample) {
  const { linter, harper } = await load()
  const nextDialect = dialectOf(sample)
  const key = words.join('\n')
  if (nextDialect !== dialect) {
    dialect = nextDialect
    await linter.setDialect(harper.Dialect[nextDialect])
    cache.clear()
    taught = ''
  }
  if (key !== taught) {
    taught = key
    await linter.importWords(words)
    cache.clear()
  }
  return linter
}

/**
 * Mistakes in each text: [[{ kind, start, end, message, suggestions: [string] }]], offsets in UTF-16 units.
 * A suggestion is the full replacement for [start, end).
 */
export async function checkTexts(texts, { words = [], ignored = new Set() } = {}) {
  const linter = await prepare(words, texts.join('\n'))
  const results = []
  for (const text of texts) {
    if (!cache.has(text)) {
      const lints = await linter.lint(text, { language: 'plaintext' })
      cache.set(text, lints.map(lint => {
        const span = lint.span()
        const offsets = toUtf16Offsets(text, span.start, span.end)
        const original = text.slice(offsets.start, offsets.end)
        return {
          kind: lint.lint_kind(),
          ...offsets,
          message: lint.message(),
          // SuggestionKind: 0 replace, 1 remove, 2 insert after.
          suggestions: lint.suggestions().slice(0, 3).map(item => item.kind() === 1 ? '' : item.kind() === 2 ? original + item.get_replacement_text() : item.get_replacement_text())
        }
      }))
      if (cache.size > 600) cache.delete(cache.keys().next().value)
    }
    results.push(cache.get(text).filter(finding => keepFinding(finding, text, ignored)))
  }
  return results
}
