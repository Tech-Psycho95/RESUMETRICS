// Instant NIMBUS features for the resume (shared/nimbusFeatures.js, engine 'local'): no AI, no AI edit used.
// Each returns the same operations an AI turn would, so they go through the same applier, preview, Undo and the
// Executed list. Pure: Node tests cover every one of them.
import { lintResume, parseResumeDate, formatResumeDate } from '../../shared/resumeLint.js'
import { bareLink, itemLabel } from '../../shared/nimbusResumeOps.js'
import { MIN_READABLE_BASE_SIZE } from '../../shared/nimbusPlan.js'

const list = value => Array.isArray(value) ? value : []
const strip = value => String(value ?? '').replace(/\[\/?[bius]\]/g, '').trim()
const digits = value => String(value ?? '').replace(/\D/g, '')
const PRESENT = /^(present|current|now|till date|to date|ongoing)$/i
const MAX_BASE_SIZE = 18
const DEFAULT_BASE_SIZE = 13.5
export const DEFAULT_HEADING_ACCENT = '#1d4ed8'

/** Section orders recruiters expect at each stage (sections not listed keep their place after these). */
export const LEVEL_ORDERS = Object.freeze({
  Student: ['summary', 'education', 'projects', 'experience', 'skills', 'achievements', 'certifications', 'languages'],
  Fresher: ['summary', 'projects', 'experience', 'education', 'skills', 'certifications', 'achievements', 'languages'],
  Experienced: ['summary', 'experience', 'projects', 'skills', 'education', 'certifications', 'achievements', 'languages']
})

/** Common names for each section, offered as chips when renaming one. */
export const SECTION_NAME_IDEAS = Object.freeze({
  summary: ['About me', 'Profile', 'Professional summary'],
  experience: ['Work history', 'Professional experience', 'Internships'],
  projects: ['Selected projects', 'Personal projects', 'Academic projects'],
  education: ['Academics', 'Education & training'],
  skills: ['Technical skills', 'Core skills', 'Toolkit'],
  certifications: ['Certificates', 'Courses & certifications'],
  achievements: ['Awards', 'Honours & awards', 'Highlights'],
  languages: ['Languages spoken']
})

const splitList = value => String(value ?? '').split(/\r?\n|,|;/).map(item => item.trim()).filter(Boolean)
const done = (title, operations, message) => ({ title, operations, message })
const nothing = message => ({ title: '', operations: [], message })

// A date for sorting: year * 12 + month; "Present" sorts first.
const sortValue = value => {
  if (PRESENT.test(strip(value))) return Number.MAX_SAFE_INTEGER
  const date = parseResumeDate(value)
  return date ? date.year * 12 + (date.month ?? 12) : -1
}

/** Operations that move a section's entries into `order` (a list of current indexes), one move at a time. */
export function movesFor(section, items, order) {
  const current = items.map((item, index) => ({ item, index }))
  const operations = []
  order.forEach((originalIndex, target) => {
    const at = current.findIndex(entry => entry.index === originalIndex)
    if (at === target) return
    operations.push({ type: 'move_item', section, itemIndex: at, toIndex: target, expect: itemLabel(section, current[at].item) || strip(current[at].item?.name ?? current[at].item?.role ?? '') })
    const [moved] = current.splice(at, 1)
    current.splice(target, 0, moved)
  })
  return operations
}

/**
 * Run one Instant feature. ctx: { resumeData, sections, selection, style: { baseSize, accent } }.
 * Returns { title, operations, message } (operations may be empty, with a message saying why), or { action } for
 * features that open something instead of editing.
 */
export function runLocalFeature(id, answers = {}, ctx = {}) {
  const resume = ctx.resumeData ?? {}
  switch (id) {
    case 'links-tidy': {
      const links = list(resume.links)
      const phone = digits(resume.phone).slice(-10)
      const seen = new Set()
      const remove = []
      links.forEach((link, index) => {
        const url = bareLink(link?.url)
        const repeatsPhone = phone.length >= 8 && /wa\.me|whatsapp|^tel:/i.test(String(link?.url)) && digits(link?.url).endsWith(phone)
        if (url && seen.has(url)) remove.push(index)
        else if (repeatsPhone) remove.push(index)
        if (url) seen.add(url)
      })
      if (!remove.length) return nothing('Your links don’t repeat each other or your phone number.')
      return done('Remove repeated links', remove.reverse().map(linkIndex => ({ type: 'remove_link', linkIndex, expect: links[linkIndex].url || links[linkIndex].label })), `Removed ${remove.length} link${remove.length === 1 ? '' : 's'} that repeated another detail.`)
    }
    case 'link-add': {
      const url = String(answers.url ?? '').trim()
      if (!url) return nothing('Type the link’s address first.')
      return done(`Add your ${answers.label}`, [{ type: 'append_link', value: { label: answers.label ?? '', url } }], `Added your ${answers.label} link.`)
    }
    case 'tense': {
      const operations = lintResume(resume).filter(finding => /^tense-/.test(finding.id)).flatMap(finding => finding.operations ?? [])
      return operations.length ? done('Past tense for finished roles', operations, `Put ${operations.length} bullet${operations.length === 1 ? '' : 's'} into the past tense.`) : nothing('Your finished roles already read in the past tense.')
    }
    case 'education-add': {
      // "2024 – 2028" is a range; a single year ("2023") is when it ended.
      const range = String(answers.years ?? '').split(/\s*(?:–|—|-|\bto\b)\s*/i).map(part => part.trim()).filter(Boolean)
      const [startDate, endDate] = range.length >= 2 ? [range[0], range[1]] : ['', range[0] ?? '']
      const value = { degree: answers.degree, institution: answers.institution ?? '', location: '', startDate, endDate, details: answers.detail ? [answers.detail] : [] }
      return done('Add education', [{ type: 'add_item', section: 'education', value }], `Added ${answers.degree}.`)
    }
    case 'entries-newest': {
      const section = answers.section
      const items = list(resume[section])
      const order = items.map((item, index) => ({ index, end: sortValue(item.endDate || item.startDate), start: sortValue(item.startDate) }))
        .sort((a, b) => b.end - a.end || b.start - a.start || a.index - b.index).map(entry => entry.index)
      const operations = movesFor(section, items, order)
      return operations.length ? done('Newest first', operations, `Sorted ${section} newest first.`) : nothing(`Your ${section} is already newest first.`)
    }
    case 'entry-remove': {
      const [section, indexText] = String(answers.entry ?? '').split('.')
      const index = Number(indexText)
      const item = list(resume[section])[index]
      if (!item) return nothing('That entry is no longer there.')
      // The last entry of a section can't go on its own; hiding the section keeps it safe and off the page.
      if (list(resume[section]).length === 1) return done(`Hide ${section}`, [{ type: 'hide_section', section }], `That was the only ${section} entry, so I hid the section instead. Show it again any time.`)
      return done('Remove the entry', [{ type: 'remove_item', section, itemIndex: index, expect: itemLabel(section, item) || strip(item.name ?? item.role ?? item.degree) }], `Removed “${itemLabel(section, item)}”.`)
    }
    case 'skills-dedupe': {
      const operations = lintResume(resume).find(finding => finding.id === 'duplicate-skills')?.operations ?? []
      return operations.length ? done('Remove duplicate skills', operations, `Removed ${operations.length} duplicate skill${operations.length === 1 ? '' : 's'}.`) : nothing('No skill is listed twice.')
    }
    case 'sections-level':
      return done(`Order for a ${answers.level.toLowerCase()}`, [{ type: 'reorder_sections', order: LEVEL_ORDERS[answers.level] }], `Put your sections in the order recruiters expect from a ${answers.level.toLowerCase()}.`)
    case 'section-rename':
      return done('Rename the section', [{ type: 'rename_section', section: answers.section, title: String(answers.title ?? '').trim().slice(0, 40) }], `Renamed it “${String(answers.title ?? '').trim()}”.`)
    case 'section-toggle': {
      const hidden = Boolean(ctx.sections?.hidden?.[answers.section])
      return done(hidden ? 'Show the section' : 'Hide the section', [{ type: hidden ? 'show_section' : 'hide_section', section: answers.section }], hidden ? 'The section is back on your resume.' : 'Hidden. Its content is kept; show it again any time.')
    }
    case 'certifications-add': {
      const values = splitList(answers.items)
      return values.length ? done('Add certifications', [{ type: 'append_list', target: 'certifications', values }], `Added ${values.length} certification${values.length === 1 ? '' : 's'}.`) : nothing('Type at least one certification.')
    }
    case 'spacing': {
      const density = { crowded: 'spacious', sparse: 'compact', uneven: 'standard' }[answers.feel] ?? 'standard'
      return done({ spacious: 'More room on the page', compact: 'Tighter spacing', standard: 'Even spacing' }[density], [{ type: 'set_layout', density }], { spacious: 'Gave the sections and entries more room.', compact: 'Brought the sections and entries closer together.', standard: 'Evened the spacing out to the template’s own.' }[density])
    }
    case 'fit-page':
      return done('Fit on one page', [{ type: 'fit_one_page' }], '')
    case 'text-size': {
      const current = Number(ctx.style?.baseSize) || DEFAULT_BASE_SIZE
      const step = { smaller: -0.5, bit: 0.5, bigger: 1 }[answers.size] ?? 0
      const baseSize = Math.max(MIN_READABLE_BASE_SIZE, Math.min(MAX_BASE_SIZE, Math.round((current + step) * 2) / 2))
      if (baseSize === current) return nothing(step < 0 ? 'The text is already as small as it can go and stay readable (9pt).' : 'The text is already as big as a resume should be.')
      return done(step < 0 ? 'Smaller text' : 'Bigger text', [{ type: 'set_resume_style', baseSize }], `Text size ${baseSize}px (${Math.round(baseSize * 0.75 * 10) / 10}pt).`)
    }
    case 'headings': {
      const changes = answers.how === 'bolder' ? { fontWeight: 700 } : answers.how === 'bigger' ? { fontScale: 1.15 } : { color: ctx.style?.accent || DEFAULT_HEADING_ACCENT }
      return done('Headings that stand out', [{ type: 'set_element_style', target: 'group:headings', changes }], 'Your section headings stand out more now.')
    }
    case 'reset-format': {
      if (answers.scope === 'selected') {
        if (!ctx.selection?.id) return nothing('Select something on the resume first.')
        return done('Reset the selection', [{ type: 'reset_style', scope: 'element', target: ctx.selection.id }], 'That element is back to the template’s look.')
      }
      return done('Reset all formatting', [{ type: 'reset_style', scope: 'all' }], 'Everything is back to the template’s own look.')
    }
    case 'dates': {
      const operations = ['experience', 'education'].flatMap(section => list(resume[section]).flatMap((item, itemIndex) => ['startDate', 'endDate'].flatMap(field => {
        const date = parseResumeDate(item?.[field])
        if (!date) return []
        const value = formatResumeDate(date, answers.style)
        return value === strip(item[field]) ? [] : [{ type: 'set_item_field', section, itemIndex, field, value }]
      })))
      return operations.length ? done('Consistent dates', operations, `Rewrote ${operations.length} date${operations.length === 1 ? '' : 's'} the same way.`) : nothing('Your dates are already written that way.')
    }
    case 'present': {
      const operations = ['experience', 'education'].flatMap(section => list(resume[section]).flatMap((item, itemIndex) => PRESENT.test(strip(item?.endDate)) && strip(item.endDate) !== answers.word ? [{ type: 'set_item_field', section, itemIndex, field: 'endDate', value: answers.word }] : []))
      return operations.length ? done(`“${answers.word}” everywhere`, operations, `Current roles now all say “${answers.word}”.`) : nothing(`Current roles already say “${answers.word}”.`)
    }
    case 'punctuation': {
      const stops = answers.stops === 'stops'
      const operations = ['experience', 'projects'].flatMap(section => list(resume[section]).flatMap((item, itemIndex) => list(item?.bullets).flatMap((raw, bulletIndex) => {
        const text = String(raw ?? '').trim()
        const plain = strip(text)
        if (!plain) return []
        const ends = /[.!?]$/.test(plain)
        if (stops && !ends) return [{ type: 'set_bullet', section, itemIndex, bulletIndex, expect: plain, value: `${text}.` }]
        if (!stops && /\.$/.test(text) && !/\.\.$/.test(text)) return [{ type: 'set_bullet', section, itemIndex, bulletIndex, expect: plain, value: text.slice(0, -1) }]
        return []
      })))
      return operations.length ? done(stops ? 'Full stops on every bullet' : 'No full stops', operations, `Changed ${operations.length} bullet${operations.length === 1 ? '' : 's'}.`) : nothing('Your bullets already match.')
    }
    case 'letter':
      return { action: 'open-letter' }
    default:
      return nothing('That feature isn’t available here.')
  }
}
