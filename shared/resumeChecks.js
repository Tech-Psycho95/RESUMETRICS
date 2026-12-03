// The editor's Checks list: everything that can be found and fixed without AI. Free, instant, updates as the person
// types. Each check is { id, title, detail, impact, operations?, tool?, show? }:
//   operations  pressing Fix applies them (the same operations NIMBUS uses, so Undo works);
//   tool        pressing Open starts that NIMBUS tool;
//   show        the resume path to scroll to when only the person can decide.
import { lintResume, parseResumeDate } from './resumeLint.js'
import { bareLink, fingerprint, itemLabel } from './nimbusResumeOps.js'
import { knownSkillsIn } from './roleAnalysis.js'
import { generalSkillsIn } from './generalSkills.js'
import { findAiWording } from './aiWording.js'
import { yearsOfExperience } from './jdScoring.js'
import { CONFIGURABLE_SECTIONS, normalizeSectionSettings } from '../src/editor/sectionSettings.js'

const list = value => (Array.isArray(value) ? value : [])
const strip = value => String(value ?? '').replace(/\[\/?[bius]\]/g, '').trim()
const digits = value => String(value ?? '').replace(/\D/g, '')
const quote = (value, max = 48) => { const text = strip(value); return text.length > max ? `${text.slice(0, max - 1)}…` : text }
const PRESENT = /^(present|current|now|till date|to date|ongoing)$/i
const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`

const FILLER_SKILLS = new Set(['hard working', 'hardworking', 'team player', 'quick learner', 'fast learner', 'self motivated', 'self starter', 'honest', 'honesty', 'punctual', 'punctuality', 'sincere', 'sincerity', 'dedicated', 'dedication', 'positive attitude', 'go getter', 'multitasking', 'detail oriented', 'passionate', 'motivated', 'flexible'])

// Skills left under "Other" that clearly belong to a group.
const GROUP_OF = {
  languages: ['JavaScript', 'TypeScript', 'Python', 'Java', 'C', 'C#', 'C++', 'Go', 'PHP', 'Ruby', 'SQL', 'R', 'HTML', 'CSS', 'Kotlin', 'Swift'],
  frameworks: ['React', 'Angular', 'Vue.js', 'Next.js', 'Node.js', 'Express.js', 'Django', 'Flask', 'Spring', 'Redux', 'Tailwind CSS', 'Bootstrap'],
  databases: ['PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'Firebase', 'Elasticsearch', 'SQLite', 'Oracle'],
  tools: ['Git', 'Docker', 'Kubernetes', 'Linux', 'Figma', 'Jira', 'Excel', 'PowerPoint', 'MS Word', 'MS Office', 'Tally', 'SAP', 'Power BI', 'Tableau', 'Postman', 'Canva', 'Photoshop', 'Illustrator'],
  softSkills: ['Communication', 'Leadership', 'Teamwork', 'Problem solving', 'Time management']
}
const groupOf = new Map(Object.entries(GROUP_OF).flatMap(([group, names]) => names.map(name => [name.toLowerCase(), group])))

// Details a recruiter does not need (and that can invite bias).
const PERSONAL = /\b(date of birth|d\.?o\.?b\.?|born on|marital status|married|unmarried|religion|caste|gender\s*:|sex\s*:|father['’]?s name|mother['’]?s name|nationality\s*:|age\s*:|passport (?:no|number))\b/i

const bulletRows = resume => ['experience', 'projects'].flatMap(section => list(resume?.[section]).flatMap((item, itemIndex) =>
  list(item?.bullets).map((raw, bulletIndex) => ({ section, itemIndex, bulletIndex, raw: String(raw ?? ''), text: strip(raw), path: `${section}.${itemIndex}.bullets.${bulletIndex}` })).filter(row => row.text)))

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

function orderChecks(resume, settings) {
  const checks = []
  for (const section of ['experience', 'education']) {
    const items = list(resume[section])
    if (items.length < 2 || items.some(item => sortValue(item.endDate || item.startDate) < 0)) continue
    const order = items.map((item, index) => ({ index, end: sortValue(item.endDate || item.startDate), start: sortValue(item.startDate) }))
      .sort((a, b) => b.end - a.end || b.start - a.start || a.index - b.index).map(entry => entry.index)
    const operations = movesFor(section, items, order)
    if (operations.length) checks.push({ id: `newest-${section}`, title: `${section === 'experience' ? 'Experience' : 'Education'} isn’t newest first`, detail: 'Recruiters read the latest first.', impact: 'medium', operations })
  }
  // With a few years of work, experience belongs above education.
  const current = normalizeSectionSettings(settings)
  const order = current.order?.length ? current.order : CONFIGURABLE_SECTIONS
  if (yearsOfExperience(resume) >= 3 && order.indexOf('education') >= 0 && order.indexOf('education') < order.indexOf('experience') && !current.hidden?.education) {
    const next = order.filter(id => id !== 'experience')
    next.splice(next.indexOf('education'), 0, 'experience')
    checks.push({ id: 'section-order', title: 'Education sits above your experience', detail: 'With a few years of work, lead with it.', impact: 'medium', operations: [{ type: 'reorder_sections', order: next }] })
  }
  return checks
}

function linkChecks(resume) {
  const links = list(resume.links)
  const phone = digits(resume.phone).slice(-10)
  const seen = new Set()
  const remove = []
  links.forEach((link, index) => {
    const url = bareLink(link?.url)
    const repeatsPhone = phone.length >= 8 && /wa\.me|whatsapp|^tel:/i.test(String(link?.url)) && digits(link?.url).endsWith(phone)
    if ((url && seen.has(url)) || repeatsPhone) remove.push(index)
    if (url) seen.add(url)
  })
  if (!remove.length) return []
  return [{ id: 'duplicate-links', title: `${plural(remove.length, 'link')} repeat${remove.length === 1 ? 's' : ''} another detail`, detail: remove.map(index => quote(links[index].url, 30)).join(', '), impact: 'low', operations: remove.reverse().map(linkIndex => ({ type: 'remove_link', linkIndex, expect: links[linkIndex].url || links[linkIndex].label })) }]
}

const wordSet = text => new Set(strip(text).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [])
function duplicateBulletChecks(rows) {
  const checks = []
  for (let i = 1; i < rows.length; i += 1) {
    const words = wordSet(rows[i].text)
    if (words.size < 4) continue
    const earlier = rows.slice(0, i).find(other => {
      const theirs = wordSet(other.text)
      const shared = [...words].filter(word => theirs.has(word)).length
      return shared / Math.max(words.size, theirs.size) >= 0.85
    })
    if (!earlier) continue
    const row = rows[i]
    checks.push({ id: `repeat-${row.path}`, title: 'A bullet says the same thing twice', detail: `“${quote(row.text)}”`, impact: 'medium', operations: [{ type: 'remove_bullet', section: row.section, itemIndex: row.itemIndex, bulletIndex: row.bulletIndex, expect: row.text }], show: row.path })
  }
  return checks.slice(0, 3)
}

function skillChecks(resume) {
  const checks = []
  const skills = resume.skills ?? {}
  const filler = Object.entries(skills).flatMap(([category, values]) => list(values).filter(value => FILLER_SKILLS.has(strip(value).toLowerCase().replace(/[-\s]+/g, ' '))).map(value => ({ category, value })))
  if (filler.length) checks.push({ id: 'filler-skills', title: `${plural(filler.length, 'filler skill')}`, detail: `${filler.map(item => item.value).join(', ')}. Your bullets should show these.`, impact: 'low', operations: filler.map(item => ({ type: 'remove_skill', category: item.category, value: item.value })) })

  const listed = new Set(Object.values(skills).flat().map(fingerprint))
  const written = [resume.summary, ...bulletRows(resume).map(row => row.text), ...list(resume.projects).flatMap(item => [item?.description, ...list(item?.techStack)])].filter(Boolean).join('\n')
  // Named tools only: soft skills and spoken languages in a sentence are not skills to list.
  const named = [...knownSkillsIn(written), ...generalSkillsIn(written).filter(skill => ['Tally', 'CRM', 'SAP', 'PowerPoint', 'MS Office', 'Google Workspace', 'SEO'].includes(skill))]
    .filter(skill => groupOf.has(skill.toLowerCase()) && groupOf.get(skill.toLowerCase()) !== 'softSkills' && !['go', 'r', 'c', 'excel'].includes(skill.toLowerCase()))
  const missing = [...new Set(named)].filter(skill => !listed.has(fingerprint(skill)) && ![...listed].some(value => value.includes(fingerprint(skill))))
  if (missing.length) {
    const byGroup = new Map()
    for (const skill of missing) byGroup.set(groupOf.get(skill.toLowerCase()), [...(byGroup.get(groupOf.get(skill.toLowerCase())) ?? []), skill])
    checks.push({ id: 'unlisted-skills', title: `${plural(missing.length, 'skill')} you use but don’t list`, detail: missing.join(', '), impact: 'medium', operations: [...byGroup].map(([category, values]) => ({ type: 'append_skills', category, values })) })
  }

  const other = list(skills.other)
  const movable = other.filter(value => groupOf.has(strip(value).toLowerCase()))
  if (movable.length >= 2) {
    const moved = new Map()
    for (const value of movable) { const group = groupOf.get(strip(value).toLowerCase()); moved.set(group, [...(moved.get(group) ?? []), value]) }
    checks.push({ id: 'group-skills', title: `${plural(movable.length, 'skill')} could be grouped`, detail: movable.join(', '), impact: 'low', operations: [
      ...[...moved].map(([category, values]) => ({ type: 'append_skills', category, values })),
      ...movable.map(value => ({ type: 'remove_skill', category: 'other', value }))
    ] })
  }
  return checks
}

function personalChecks(resume) {
  const checks = []
  for (const target of ['certifications', 'achievements']) {
    list(resume[target]).forEach(entry => {
      if (typeof entry === 'string' && PERSONAL.test(entry)) checks.push({ id: `personal-${target}-${fingerprint(entry).slice(0, 24)}`, title: 'A personal detail recruiters don’t need', detail: `“${quote(entry)}”`, impact: 'medium', operations: [{ type: 'remove_list_entry', target, expect: strip(entry) }] })
    })
  }
  const custom = list(resume.customSections).findIndex(section => PERSONAL.test(`${section?.title}: \n${section?.content}`))
  if (custom >= 0) checks.push({ id: 'personal-section', title: 'Personal details recruiters don’t need', detail: `In “${quote(resume.customSections[custom].title || 'your own section')}”: remove date of birth, marital status and the like.`, impact: 'medium', show: `customSections.${custom}.content` })
  if (PERSONAL.test(strip(resume.summary))) checks.push({ id: 'personal-summary', title: 'Your summary has personal details', detail: 'Remove date of birth, marital status and the like.', impact: 'medium', show: 'summary' })
  return checks
}

function wordingChecks(resume, rows) {
  const targets = [...(strip(resume.summary) ? [{ path: 'summary', raw: String(resume.summary), text: strip(resume.summary) }] : []), ...rows]
  return targets.flatMap(row => {
    const hit = findAiWording(row.raw)
    if (!hit) return []
    const operation = hit.fixed && row.raw === row.text
      ? row.path === 'summary' ? { type: 'set_field', target: 'summary', value: hit.fixed } : { type: 'set_bullet', section: row.section, itemIndex: row.itemIndex, bulletIndex: row.bulletIndex, expect: row.text, value: hit.fixed }
      : null
    return [{ id: `wording-${row.path}`, title: `“${hit.phrase}” reads as stock wording`, detail: `“${quote(row.text)}”`, impact: 'low', ...(operation ? { operations: [operation] } : {}), show: row.path }]
  }).slice(0, 4)
}

// Findings from resumeLint that a NIMBUS tool handles.
const TOOL_FOR = { 'weak-openers': 'improve-bullets', 'long-bullets': 'improve-bullets', quantify: 'find-results', summary: 'summary', 'one-page': 'one-page' }

/** All checks, most important first. context: { sections, pages }. */
export function resumeChecks(resume = {}, { sections = {}, pages = null } = {}) {
  const rows = bulletRows(resume)
  const lint = lintResume(resume, { pages }).map(finding => {
    const tool = TOOL_FOR[finding.id] ?? (/^empty-/.test(finding.id) ? 'add-notes' : null)
    return {
      id: finding.id,
      title: finding.title,
      detail: tool ? '' : finding.why.replace(/;? ?pressing this[^.]*\.?/i, '.').replace(/\s+\./g, '.'),
      impact: finding.impact,
      ...(tool ? { tool } : finding.operations?.length ? { operations: finding.operations } : { show: finding.target === 'contact' ? 'email' : finding.target })
    }
  })
  // Running onto a second page: tighten spacing and size (never below 9pt).
  const fit = pages > 1 && !lint.some(check => check.id === 'one-page') ? [{ id: 'one-page', title: `The resume runs to ${pages} pages`, detail: 'Tightens spacing and size, never below 9pt.', impact: 'low', operations: [{ type: 'fit_one_page' }] }] : []
  const all = [...lint, ...fit, ...orderChecks(resume, sections), ...linkChecks(resume), ...duplicateBulletChecks(rows), ...skillChecks(resume), ...personalChecks(resume), ...wordingChecks(resume, rows)]
  const rank = { high: 0, medium: 1, low: 2 }
  return all.sort((a, b) => rank[a.impact] - rank[b.impact])
}
