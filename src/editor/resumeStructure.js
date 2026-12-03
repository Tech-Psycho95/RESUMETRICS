// Removing and adding parts of the resume from the format panel: one field, one bullet or link, a whole
// entry, or a whole section. Pure functions over (resumeData, sectionSettings), shared by the panel and tests.
//
// "Pending" parts are empty fields the person just asked to add. The page shows them with placeholder text
// until they are typed into, so an empty part that was never asked for stays off the page (and out of the PDF).
import { CONFIGURABLE_SECTIONS, isSectionHidden, normalizeSectionSettings, sectionTitleFor } from './sectionSettings.js'

const list = value => Array.isArray(value) ? value : []
const filled = value => Array.isArray(value) ? value.some(item => String(item ?? '').trim()) : Boolean(String(value ?? '').trim())

export const ENTRY_SECTIONS = Object.freeze(['experience', 'projects', 'education'])
const LIST_SECTIONS = ['certifications', 'achievements']
const SKILL_CATEGORIES = ['languages', 'frameworks', 'tools', 'databases', 'softSkills', 'other']

const sectionLabels = { summary: 'Summary', experience: 'Experience', projects: 'Projects', education: 'Education', skills: 'Skills', certifications: 'Certifications', achievements: 'Achievements', languages: 'Languages' }
const singular = { experience: 'experience entry', projects: 'project', education: 'education entry', certifications: 'certification', achievements: 'achievement' }
const titleField = { experience: 'role', projects: 'name', education: 'degree' }
const fieldLabels = {
  role: 'role', company: 'company', location: 'location', startDate: 'start date', endDate: 'end date',
  name: 'name', description: 'description', techStack: 'tech stack', degree: 'degree', institution: 'institution',
  headline: 'headline', phone: 'phone', email: 'email', fullName: 'name', footerText: 'footer', dates: 'dates'
}
// The parts of an entry that can be taken off the page on their own (the title goes with the whole entry).
const optionalParts = {
  experience: ['company', 'location', 'dates'],
  projects: ['techStack', 'description'],
  education: ['institution', 'location', 'dates']
}
// "dates" is one part on the page: the start and end date together.
const DATE_FIELDS = ['startDate', 'endDate']
const partFields = part => part === 'dates' ? DATE_FIELDS : [part]
const partOf = field => DATE_FIELDS.includes(field) ? 'dates' : field
const skillLabels = { languages: 'Languages', frameworks: 'Frameworks', tools: 'Tools', databases: 'Databases', softSkills: 'Soft skills', other: 'Other skills' }
export const skillCategoryLabel = category => skillLabels[category] ?? category

const newEntry = {
  experience: () => ({ role: '', company: '', location: '', startDate: '', endDate: '', bullets: [] }),
  projects: () => ({ name: '', description: '', techStack: [], bullets: [], links: [] }),
  education: () => ({ degree: '', institution: '', location: '', startDate: '', endDate: '', details: [] })
}
// The parts a new entry shows straight away, so the person can see where to type. Each can be removed on its own.
const newEntryParts = {
  experience: ['company', 'startDate', 'endDate', 'bullets.0'],
  projects: ['techStack', 'description', 'bullets.0'],
  education: ['institution', 'startDate', 'endDate', 'details.0']
}

/** An entry with nothing typed yet (just added here or in the form), which shows every placeholder. */
export function isBlankEntry(item) {
  return !item || !Object.entries(item).some(([key, value]) => key !== 'id' && filled(value))
}

/** True when a section has anything on it the person typed. */
export function sectionHasContent(resumeData, id) {
  if (id === 'skills') return Object.values(resumeData?.skills ?? {}).some(filled)
  if (ENTRY_SECTIONS.includes(id)) return list(resumeData?.[id]).length > 0
  return filled(resumeData?.[id])
}

const sectionName = (settings, id) => sectionTitleFor(settings, id, sectionLabels[id] ?? 'Section')
const entryTitle = (section, item) => {
  const title = String(item?.[titleField[section]] ?? item?.company ?? item?.institution ?? '').replace(/\[\/?[bius]\]/g, '').trim()
  return title.length > 32 ? `${title.slice(0, 30)}…` : title
}
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`

function sectionRemoval(resumeData, settings, id) {
  const name = sectionName(settings, id)
  const count = ENTRY_SECTIONS.includes(id) || LIST_SECTIONS.includes(id) ? list(resumeData?.[id]).filter(item => typeof item === 'string' ? item.trim() : true).length : 0
  const what = count ? `its ${plural(count, singular[id] ?? 'entry')}` : 'what is in it'
  return { id: `remove-section-${id}`, label: `Remove ${name} section`, action: { type: 'remove_section', section: id }, confirm: `This removes the ${name} heading and ${what}. Ctrl+Z brings it back.` }
}

function sectionAdditions(resumeData, id) {
  if (ENTRY_SECTIONS.includes(id) || LIST_SECTIONS.includes(id)) return [{ id: `add-${id}`, label: `Add ${singular[id]}`, action: { type: 'add_entry', section: id } }]
  if (id === 'skills') {
    return SKILL_CATEGORIES.filter(category => !filled(resumeData?.skills?.[category]))
      .map(category => ({ id: `add-skills-${category}`, label: skillCategoryLabel(category), action: { type: 'add_part', path: `skills.${category}` } }))
  }
  return []
}

/**
 * What the panel can remove or add for the selected element.
 * Returns { crumb, removals: [{ id, label, action, confirm? }], additions: [...], additionsLabel, linkTarget } or null.
 */
export function structureFor(selection, resumeData, sectionSettings = {}) {
  if (!selection?.id || !resumeData) return null
  const settings = sectionSettings ?? {}
  const heading = /^section\.([^.]+)\.heading$/.exec(selection.id)
  if (heading) {
    const id = heading[1]
    if (!CONFIGURABLE_SECTIONS.includes(id)) return null
    const additions = sectionAdditions(resumeData, id)
    const rename = { section: id, value: settings.titles?.[id] ?? '', placeholder: sectionLabels[id] }
    return { crumb: sectionName(settings, id), rename, removals: [sectionRemoval(resumeData, settings, id)], additions, additionsLabel: id === 'skills' ? 'Add a skill group' : '' }
  }

  const path = selection.path
  if (!path) return null
  const parts = path.split('.')
  const [section, indexText, field, itemIndexText] = parts

  if (ENTRY_SECTIONS.includes(section) && Number.isInteger(Number(indexText))) {
    const index = Number(indexText)
    const item = resumeData[section]?.[index]
    if (!item) return null
    const noun = singular[section]
    const title = entryTitle(section, item)
    const removals = []
    if (['bullets', 'details', 'links'].includes(field) && Number.isInteger(Number(itemIndexText))) {
      // A line being added sits one past the typed ones, and can be removed like them.
      const at = Number(itemIndexText)
      if (at < list(item[field]).length || (field !== 'links' && at === list(item[field]).length)) {
        removals.push({ id: 'remove-line', label: `Remove this ${field === 'links' ? 'link' : field === 'details' ? 'detail' : 'bullet'}`, action: { type: 'remove_list_item', path } })
      }
    } else if (optionalParts[section].includes(partOf(field))) {
      // The selected part is on the page (typed, or a placeholder being added), so it can always come off.
      const part = partOf(field)
      removals.push({ id: 'remove-field', label: `Remove ${fieldLabels[part] ?? part}`, action: { type: 'clear_field', path: `${section}.${index}.${part}` } })
    }
    removals.push({ id: 'remove-entry', label: `Remove whole ${noun}`, action: { type: 'remove_entry', section, index } })

    const additions = []
    const add = (part, label) => additions.push({ id: `add-${part}`, label, action: { type: 'add_part', path: `${section}.${index}.${part}` } })
    if (section === 'projects') {
      if (!filled(item.techStack)) add('techStack', 'Tech stack')
      if (!filled(item.description)) add('description', 'Description')
      add('bullets', 'Bullet')
    }
    const noDates = !DATE_FIELDS.some(key => filled(item[key]))
    if (section === 'experience') {
      if (!filled(item.company)) add('company', 'Company')
      if (noDates) add('dates', 'Dates')
      if (!filled(item.location)) add('location', 'Location')
      add('bullets', 'Bullet')
    }
    if (section === 'education') {
      if (!filled(item.institution)) add('institution', 'Institution')
      if (noDates) add('dates', 'Dates')
      if (!filled(item.location)) add('location', 'Location')
      add('details', 'Detail')
    }
    return {
      crumb: `${sectionName(settings, section)} › ${title || `New ${noun}`}`,
      removals, additions, additionsLabel: `Add to this ${noun}`,
      linkTarget: section === 'projects' ? { section, index } : null
    }
  }

  if (LIST_SECTIONS.includes(section) && Number.isInteger(Number(indexText))) {
    return {
      crumb: sectionName(settings, section),
      removals: [{ id: 'remove-line', label: `Remove this ${singular[section]}`, action: { type: 'remove_list_item', path } }],
      additions: [{ id: `add-${section}`, label: `Another ${singular[section]}`, action: { type: 'add_entry', section } }],
      additionsLabel: 'Add'
    }
  }

  if (section === 'links' && Number.isInteger(Number(indexText))) {
    return { crumb: 'Header › Link', removals: [{ id: 'remove-link', label: 'Remove this link', action: { type: 'remove_list_item', path: `links.${indexText}` } }], additions: [] }
  }
  if (section === 'skills' && indexText) {
    return {
      crumb: `${sectionName(settings, 'skills')} › ${skillCategoryLabel(indexText)}`,
      removals: [{ id: 'remove-field', label: `Remove ${skillCategoryLabel(indexText).toLowerCase()}`, action: { type: 'clear_field', path } }, sectionRemoval(resumeData, settings, 'skills')],
      additions: sectionAdditions(resumeData, 'skills'), additionsLabel: 'Add a skill group'
    }
  }
  if (['summary', 'skills', 'languages'].includes(path)) {
    return { crumb: sectionName(settings, path), removals: [sectionRemoval(resumeData, settings, path)], additions: path === 'skills' ? sectionAdditions(resumeData, 'skills') : [], additionsLabel: 'Add a skill group' }
  }
  if (['headline', 'phone', 'location'].includes(path)) {
    return filled(resumeData[path]) || path === 'headline'
      ? { crumb: 'Header', removals: [{ id: 'remove-field', label: `Remove ${fieldLabels[path] ?? path}`, action: { type: 'clear_field', path } }], additions: [] }
      : null
  }
  return null
}

/** Sections the person can put (back) on the page from the whole-resume panel. */
export function addableSections(resumeData, sectionSettings = {}) {
  return CONFIGURABLE_SECTIONS
    .filter(id => isSectionHidden(sectionSettings, id) || !sectionHasContent(resumeData, id))
    .map(id => ({ id: `add-section-${id}`, label: sectionLabels[id], action: { type: 'add_section', section: id } }))
}

const withHidden = (settings, id, hidden) => {
  const next = { ...settings, hidden: { ...(settings.hidden ?? {}) } }
  if (hidden) next.hidden[id] = true
  else delete next.hidden[id]
  return normalizeSectionSettings(next)
}

function emptySection(resumeData, id) {
  if (id === 'skills') resumeData.skills = Object.fromEntries(Object.keys(resumeData.skills ?? {}).map(category => [category, []]))
  else if (id === 'summary') resumeData.summary = ''
  else resumeData[id] = []
}

/**
 * Applies one panel action. Returns { resumeData, sectionSettings, pending, cleared, select, message }
 * or null when the action no longer fits the resume (it changed underneath).
 *   pending: paths of empty parts to show with placeholders; cleared: paths a removal took off the page (they stop
 *   showing as placeholders); select: the path to put the cursor in.
 */
export function applyStructureAction(resumeData, sectionSettings, action) {
  if (!resumeData || !action?.type) return null
  const next = structuredClone(resumeData)
  let settings = normalizeSectionSettings(sectionSettings)
  const done = (extra = {}) => ({ resumeData: next, sectionSettings: settings, pending: [], cleared: [], select: null, message: '', ...extra })

  // An empty name gives the section its usual heading back.
  if (action.type === 'rename_section') {
    if (!CONFIGURABLE_SECTIONS.includes(action.section)) return null
    const titles = { ...(settings.titles ?? {}), [action.section]: String(action.title ?? '').trim() }
    settings = normalizeSectionSettings({ ...settings, titles })
    return done()
  }

  if (action.type === 'clear_field') {
    const parts = action.path.split('.')
    if (parts.length === 1) {
      if (['fullName', 'email'].includes(parts[0])) return null
      next[parts[0]] = ''
      return done({ message: `Removed the ${fieldLabels[parts[0]] ?? parts[0]}` })
    }
    if (parts[0] === 'skills') {
      if (!next.skills?.[parts[1]]) return null
      next.skills[parts[1]] = []
      return done({ message: `Removed ${skillCategoryLabel(parts[1]).toLowerCase()}` })
    }
    const [section, indexText, field] = parts
    const item = next[section]?.[Number(indexText)]
    if (!item || !field || field === titleField[section]) return null
    const fields = partFields(field)
    fields.forEach(key => { item[key] = Array.isArray(item[key]) ? [] : '' })
    // The entry stays selected (on its title), so the other parts still being added to it keep showing.
    return done({ cleared: fields.map(key => `${section}.${indexText}.${key}`), select: `${section}.${indexText}.${titleField[section]}`, message: `Removed the ${fieldLabels[field] ?? field}` })
  }

  if (action.type === 'remove_list_item') {
    const parts = action.path.split('.')
    const position = Number(parts.at(-1))
    const inEntry = parts.length === 4
    const entry = inEntry ? next[parts[0]]?.[Number(parts[1])] : null
    const owner = inEntry ? (entry ? (entry[parts[2]] ??= []) : null) : next[parts[0]]
    if (!Array.isArray(owner) || !Number.isInteger(position) || position < 0) return null
    if (position < owner.length) owner.splice(position, 1)
    // A line still being added (a placeholder, nothing typed yet) only has to leave the page.
    else if (!inEntry || position !== owner.length) return null
    // The last certification or achievement takes its section with it.
    if (parts.length === 2 && LIST_SECTIONS.includes(parts[0]) && !owner.length) settings = withHidden(settings, parts[0], true)
    const what = parts[0] === 'links' || parts[2] === 'links' ? 'link' : parts[2] === 'details' ? 'detail' : parts.length === 2 ? singular[parts[0]] ?? 'item' : 'bullet'
    const stay = inEntry ? { select: `${parts[0]}.${parts[1]}.${titleField[parts[0]]}` } : {}
    return done({ cleared: [action.path], message: `Removed the ${what}`, ...stay })
  }

  if (action.type === 'remove_entry') {
    const items = next[action.section]
    if (!ENTRY_SECTIONS.includes(action.section) || !Array.isArray(items) || !items[action.index]) return null
    const title = entryTitle(action.section, items[action.index])
    items.splice(action.index, 1)
    // Removing the only entry removes the section, so no "Add your experience here" placeholder takes its place.
    if (!items.length) settings = withHidden(settings, action.section, true)
    return done({ message: `Removed ${title ? `“${title}”` : `the ${singular[action.section]}`}` })
  }

  if (action.type === 'remove_section') {
    if (!CONFIGURABLE_SECTIONS.includes(action.section)) return null
    emptySection(next, action.section)
    settings = withHidden(settings, action.section, true)
    return done({ message: `Removed the ${sectionName(settings, action.section)} section` })
  }

  if (action.type === 'add_entry') {
    const id = action.section
    settings = withHidden(settings, id, false)
    if (LIST_SECTIONS.includes(id)) {
      next[id] = [...list(next[id]), '']
      const path = `${id}.${next[id].length - 1}`
      return done({ pending: [path], select: path })
    }
    if (!ENTRY_SECTIONS.includes(id)) return null
    next[id] = [...list(next[id]), newEntry[id]()]
    const index = next[id].length - 1
    return done({ pending: newEntryParts[id].map(part => `${id}.${index}.${part}`), select: `${id}.${index}.${titleField[id]}` })
  }

  if (action.type === 'add_part') {
    const parts = action.path.split('.')
    if (parts[0] === 'skills') {
      if (!SKILL_CATEGORIES.includes(parts[1])) return null
      next.skills = { ...(next.skills ?? {}), [parts[1]]: list(next.skills?.[parts[1]]) }
      settings = withHidden(settings, 'skills', false)
      return done({ pending: [action.path], select: action.path })
    }
    if (['summary', 'languages'].includes(action.path)) {
      settings = withHidden(settings, action.path, false)
      return done({ pending: [action.path], select: action.path })
    }
    const [section, indexText, field] = parts
    const item = next[section]?.[Number(indexText)]
    if (!ENTRY_SECTIONS.includes(section) || !item || !field) return null
    if (field === 'dates') {
      const paths = DATE_FIELDS.map(key => `${section}.${indexText}.${key}`)
      return done({ pending: paths, select: paths[0] })
    }
    // A new bullet or detail goes after the ones already there.
    const path = ['bullets', 'details'].includes(field) ? `${section}.${indexText}.${field}.${list(item[field]).length}` : action.path
    return done({ pending: [path], select: path })
  }

  if (action.type === 'add_link') {
    const url = String(action.url ?? '').trim()
    const item = next[action.section]?.[action.index]
    if (!url || !item || action.section !== 'projects') return null
    item.links = [...list(item.links), url]
    return done({ message: 'Added the link' })
  }

  if (action.type === 'add_section') {
    const id = action.section
    if (!CONFIGURABLE_SECTIONS.includes(id)) return null
    const wasHidden = isSectionHidden(settings, id)
    settings = withHidden(settings, id, false)
    // A section that still has content just comes back; an empty one gets somewhere to type.
    if (wasHidden && sectionHasContent(next, id)) return done({ message: `${sectionName(settings, id)} is back on your resume` })
    if (ENTRY_SECTIONS.includes(id) || LIST_SECTIONS.includes(id)) return { ...applyStructureAction(next, settings, { type: 'add_entry', section: id }), message: '' }
    if (id === 'skills') return { ...applyStructureAction(next, settings, { type: 'add_part', path: 'skills.other' }), message: '' }
    return done({ pending: [id], select: id })
  }
  return null
}
