// The ATS scan shown to a person: the Refile ATS Standard (shared/atsStandard.js) run on an uploaded resume and on
// the edited draft, with the result grouped into sub-scores. Deterministic: the same resume always scores the same.
import { evaluateAts } from '../../shared/atsStandard.js'

const WEIGHT = { required: 3, recommended: 1 }
const GROUP_ORDER = ['file', 'layout', 'sections', 'content']
const GROUP_HINT = {
  file: 'Can an ATS open and read the file?',
  layout: 'Is the page laid out so text is read in order?',
  sections: 'Standard headings, order and the core sections',
  content: 'Contact details, dates, skills, bullets and summary'
}

/** The full result trimmed to what the page needs, plus a sub-score for each group of rules. */
function compact(result) {
  const rules = result.rules.map(({ id, group, groupLabel, level, label, status, score, detail, fix }) => ({ id, group, groupLabel, level, label, status, score, detail, fix }))
  const groups = GROUP_ORDER.map(id => {
    const checked = rules.filter(rule => rule.group === id && rule.status !== 'unchecked')
    const total = checked.reduce((sum, rule) => sum + WEIGHT[rule.level], 0)
    return {
      id,
      label: rules.find(rule => rule.group === id)?.groupLabel ?? id,
      hint: GROUP_HINT[id],
      score: total ? Math.round(checked.reduce((sum, rule) => sum + WEIGHT[rule.level] * rule.score, 0) / total * 100) : null,
      rules: rules.filter(rule => rule.group === id)
    }
  })
  return {
    score: result.score,
    qualified: result.qualified,
    complete: result.complete,
    coverage: result.coverage,
    dimensions: result.dimensions,
    passScore: result.passScore,
    standard: result.standard,
    required: result.required,
    checkedRules: rules.filter(rule => rule.status !== 'unchecked').length,
    groups,
    problems: rules.filter(rule => rule.status === 'fail').length
  }
}

/** Page numbers named by a "No selectable text was found on page(s) 2, 3" warning. */
const unreadablePages = metadata => [...(metadata?.warnings ?? []).join(' ').matchAll(/No selectable text was found on pages? ([\d, ]+)/g)]
  .flatMap(match => match[1].split(',').map(value => Number.parseInt(value, 10))).filter(Number.isFinite)

/** False when part of the file never reached the result: pages without text, or a read the AI could not finish. */
export const readInFull = metadata => !metadata || (metadata.isCompleteParse !== false && (!metadata.extractionMethod || metadata.extractionMethod === 'ai'))

/**
 * An uploaded file's resume: what the file and its text show. Layout and fonts of a file are not known, so those rules
 * stay out. null when the file was not read in full: there is no honest score for half a resume.
 */
export function scanUploadedResume(resumeData, { metadata, fileName, text } = {}) {
  if (!readInFull(metadata)) return null
  const type = metadata?.fileType
  return compact(evaluateAts(resumeData, {
    file: { type, name: fileName, textLayer: type === 'pdf' ? (metadata?.rawCharCount ?? 1) >= 100 : undefined, unreadablePages: unreadablePages(metadata), encrypted: false },
    pages: type === 'pdf' ? metadata?.totalPages ?? null : null,
    text: text || '',
    requireComplete: true
  }))
}

const isFontColourDark = value => typeof value === 'string' && value.startsWith('#')

/**
 * The edited draft as it will print. The template tells us the layout; the photo and fonts come from the editor.
 * `sections` is the printed order when known.
 */
export function scanDraftResume(resumeData, { template, presentation, fontFamily, fontColor, useGlobalTextColor, globalFontSize, pages, text } = {}) {
  const photoShown = Boolean(presentation?.photo?.uploaded) && presentation.photo.visible !== false
  const size = Number(globalFontSize)
  const profile = template?.atsProfile ?? {}
  return compact(evaluateAts(resumeData, {
    layout: {
      columns: template ? Boolean(profile.columns ?? template.layout === 'two-column') : undefined,
      images: template ? Boolean(profile.images || photoShown) : undefined,
      contactInBody: template && typeof profile.contactInBody === 'boolean' ? profile.contactInBody : undefined,
      font: fontFamily || template?.defaultTheme?.fontFamily || undefined,
      bodySize: Number.isFinite(size) && size > 0 ? size : undefined,
      textColor: useGlobalTextColor && isFontColourDark(fontColor) ? fontColor : undefined
    },
    pages: pages ?? null,
    text: text || '',
    // This is a DOM preflight, not a claim that the browser's PDF writer produced a
    // readable artifact. printResume performs a second text-presence check immediately
    // before opening the print dialog.
    file: { type: 'pdf', textLayer: Boolean(String(text || '').trim()), encrypted: false },
    requireComplete: true
  }))
}
