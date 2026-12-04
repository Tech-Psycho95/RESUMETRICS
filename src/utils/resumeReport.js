// The two answers shown about a resume, on upload and before export: how strong it is (shared/strengthScore.js) and
// whether software can read it (shared/readability.js). Worked out by code, the same way every time.
import { scoreStrength } from '../../shared/strengthScore.js'
import { checkReadability } from '../../shared/readability.js'
import { knownWords } from '../spelling/spellingCore.js'

const list = value => (Array.isArray(value) ? value : [])
const strip = value => String(value ?? '').replace(/\[\/?[bius]\]/g, '').trim()
const NEAR_WHITE = /^#(?:f[a-f0-9]){3}$|^#fff$/i

/**
 * Misspelled words in the summary and bullets, or null when the checker could not run: then spelling is shown as not
 * checked rather than counted as correct. check is src/spelling/checker.js checkTexts (loaded only when needed).
 */
export async function misspelledIn(resume, { check = null, wait = 20_000 } = {}) {
  const texts = [resume?.summary, ...['experience', 'projects'].flatMap(section => list(resume?.[section]).flatMap(item => list(item?.bullets)))].map(strip).filter(Boolean)
  if (!texts.length) return []
  let timer
  try {
    const run = async () => (check ?? (await import('../spelling/checker.js')).checkTexts)(texts, { words: knownWords(resume) })
    const results = await Promise.race([run(), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timed out')), wait) })])
    return [...new Set(results.flatMap((findings, index) => findings.filter(finding => finding.kind === 'Spelling').map(finding => texts[index].slice(finding.start, finding.end))))]
  } catch (error) {
    console.warn('Spelling was not checked for the score:', error?.message)
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** False when part of the file never reached the result: pages without text, or a read the AI could not finish. */
export const readInFull = metadata => !metadata || (metadata.isCompleteParse !== false && (!metadata.extractionMethod || metadata.extractionMethod === 'ai'))

/**
 * An uploaded file. facts and text come from the reader (src/utils/extractResumeDocument.js); without them the
 * file checks show as unchecked. null when the file was not read in full: there is no honest score for half a resume.
 */
export function uploadReport(resume, { metadata, facts = null, text = '', misspelled = null, now = new Date() } = {}) {
  if (!resume || !readInFull(metadata)) return null
  const fileType = metadata?.fileType ?? ''
  const pages = fileType === 'pdf' ? metadata?.totalPages ?? null : null
  const measured = facts ?? {}
  return {
    strength: scoreStrength(resume, { pages, misspelled, hiddenText: Boolean(measured.hiddenText || measured.tinyText), now }),
    readability: checkReadability({ fileType, facts: measured, text, pages, resume })
  }
}

/** The draft as it will print: the template says how the page is laid out, `text` is what is on it. */
export function draftReport(resume, { template, presentation, fontColor, useGlobalTextColor, pages = null, text = '', misspelled = null, now = new Date() } = {}) {
  const profile = template?.atsProfile ?? {}
  const photo = Boolean(template?.supportsPhoto && presentation?.photo?.uploaded && presentation.photo.visible !== false)
  const hidden = Boolean(useGlobalTextColor && NEAR_WHITE.test(String(fontColor ?? '')))
  const facts = template ? {
    columns: Boolean(profile.columns ?? template.layout === 'two-column'),
    tables: false, textBoxes: false,
    images: Boolean(profile.images || photo),
    headerOnlyContact: profile.contactInBody === false,
    hiddenText: hidden, tinyText: false
  } : {}
  return {
    strength: scoreStrength(resume, { pages, misspelled, hiddenText: hidden, now }),
    readability: checkReadability({ fileType: 'pdf', facts, text, pages, resume })
  }
}

/** The lost points that would raise the score most, across all parts. */
export const biggestGains = (strength, count = 3) => strength.parts
  .flatMap(part => part.lost.map(item => ({ ...item, part: part.label })))
  .sort((a, b) => b.points - a.points)
  .slice(0, count)
