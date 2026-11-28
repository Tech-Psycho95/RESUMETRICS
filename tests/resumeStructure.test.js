import assert from 'node:assert/strict'
import { addableSections, applyStructureAction, isBlankEntry, structureFor } from '../src/editor/resumeStructure.js'

const resume = () => ({
  fullName: 'Asha Rao', email: 'asha@example.com', phone: '', location: 'Pune', headline: 'Student',
  summary: 'Builds things.',
  links: [{ label: 'GitHub', url: 'https://github.com/asha' }],
  experience: [],
  projects: [
    { name: 'WEST', description: '', techStack: [], bullets: [], links: [] },
    { name: 'Fun Detector', description: 'Finds phones.', techStack: ['Python', 'OpenCV'], bullets: ['Trained a model.', 'Shipped it.'], links: ['github.com/asha/fun'] }
  ],
  education: [{ degree: 'B.Tech', institution: 'Polaris', location: '', startDate: '2025', endDate: '2029', details: ['SGPA 7.4'] }],
  skills: { languages: ['Python'], frameworks: [], tools: [], databases: [], softSkills: [], other: [] },
  certifications: ['AWS Cloud Practitioner'], achievements: [], languages: [], customSections: []
})
const select = (path, id = path) => ({ id, path })
const labels = items => items.map(item => item.label)

// A project with only a name can be given the parts it is missing.
const west = structureFor(select('projects.0.name', 'projects.0.name'), resume())
assert.equal(west.crumb, 'Projects › WEST')
assert.deepEqual(labels(west.additions), ['Tech stack', 'Description', 'Bullet'])
assert.deepEqual(labels(west.removals), ['Remove whole project'], 'a title has no remove of its own')
assert.deepEqual(west.linkTarget, { section: 'projects', index: 0 })

// A filled part can go on its own, or with the whole entry.
const tech = structureFor(select('projects.1.techStack'), resume())
assert.deepEqual(labels(tech.removals), ['Remove tech stack', 'Remove whole project'])
assert.deepEqual(labels(tech.additions), ['Bullet'])
assert.deepEqual(labels(structureFor(select('projects.1.bullets.1'), resume()).removals), ['Remove this bullet', 'Remove whole project'])
assert.deepEqual(labels(structureFor(select('projects.1.links.0'), resume()).removals), ['Remove this link', 'Remove whole project'])

// Section headings offer adding an entry and removing the section.
const heading = structureFor({ id: 'section.projects.heading' }, resume(), { titles: { projects: 'Things I built' } })
assert.equal(heading.crumb, 'Things I built')
assert.deepEqual(labels(heading.additions), ['Add project'])
assert.equal(heading.removals[0].label, 'Remove Things I built section')
assert.match(heading.removals[0].confirm, /its 2 projects/)
assert.deepEqual(labels(structureFor({ id: 'section.skills.heading' }, resume()).additions), ['Frameworks', 'Tools', 'Databases', 'Soft skills', 'Other skills'])
assert.equal(structureFor({ id: 'section.custom-0.heading' }, resume()), null, 'custom sections stay in the form')

// Name and email are never offered for removal.
assert.equal(structureFor(select('fullName', 'resume.header.name'), resume()), null)
assert.equal(structureFor(select('email', 'resume.header.email'), resume()), null)
assert.deepEqual(labels(structureFor(select('links.0.label', 'resume.header.link.0'), resume()).removals), ['Remove this link'])

// Removing a field, a bullet, a link.
let result = applyStructureAction(resume(), {}, { type: 'clear_field', path: 'projects.1.techStack' })
assert.deepEqual(result.resumeData.projects[1].techStack, [])
assert.equal(result.message, 'Removed the tech stack')
result = applyStructureAction(resume(), {}, { type: 'remove_list_item', path: 'projects.1.bullets.0' })
assert.deepEqual(result.resumeData.projects[1].bullets, ['Shipped it.'])
result = applyStructureAction(resume(), {}, { type: 'remove_list_item', path: 'links.0' })
assert.deepEqual(result.resumeData.links, [])
assert.equal(applyStructureAction(resume(), {}, { type: 'clear_field', path: 'projects.0.name' }), null, 'a title is removed with its entry')
assert.equal(applyStructureAction(resume(), {}, { type: 'clear_field', path: 'email' }), null)
assert.equal(applyStructureAction(resume(), {}, { type: 'remove_list_item', path: 'projects.1.bullets.9' }), null, 'stale index')

// Removing an entry; the last one takes its section with it.
result = applyStructureAction(resume(), {}, { type: 'remove_entry', section: 'projects', index: 0 })
assert.deepEqual(result.resumeData.projects.map(item => item.name), ['Fun Detector'])
assert.equal(result.message, 'Removed “WEST”')
assert.equal(result.sectionSettings.hidden, undefined)
result = applyStructureAction(resume(), {}, { type: 'remove_entry', section: 'education', index: 0 })
assert.deepEqual(result.resumeData.education, [])
assert.equal(result.sectionSettings.hidden.education, true)
result = applyStructureAction(resume(), {}, { type: 'remove_list_item', path: 'certifications.0' })
assert.equal(result.sectionSettings.hidden.certifications, true)

// Removing a whole section empties it and hides its heading.
result = applyStructureAction(resume(), { titles: { skills: 'Toolbox' } }, { type: 'remove_section', section: 'skills' })
assert.deepEqual(Object.values(result.resumeData.skills).flat(), [])
assert.deepEqual(result.sectionSettings, { hidden: { skills: true }, titles: { skills: 'Toolbox' } })
assert.equal(result.message, 'Removed the Toolbox section')

// Adding an entry selects its title and shows its parts as placeholders.
result = applyStructureAction(resume(), { hidden: { projects: true } }, { type: 'add_entry', section: 'projects' })
assert.equal(result.resumeData.projects.length, 3)
assert.equal(result.select, 'projects.2.name')
assert.deepEqual(result.pending, ['projects.2.techStack', 'projects.2.description'])
assert.deepEqual(result.sectionSettings, {}, 'adding unhides the section')
assert.equal(isBlankEntry(result.resumeData.projects[2]), true)
assert.equal(isBlankEntry(result.resumeData.projects[0]), false)
result = applyStructureAction(resume(), {}, { type: 'add_entry', section: 'experience' })
assert.deepEqual(result.pending, ['experience.0.bullets.0'])
result = applyStructureAction(resume(), {}, { type: 'add_entry', section: 'certifications' })
assert.deepEqual(result.resumeData.certifications, ['AWS Cloud Practitioner', ''])
assert.equal(result.select, 'certifications.1')

// Adding a part to an entry.
result = applyStructureAction(resume(), {}, { type: 'add_part', path: 'projects.0.techStack' })
assert.deepEqual(result.pending, ['projects.0.techStack'])
result = applyStructureAction(resume(), {}, { type: 'add_part', path: 'projects.1.bullets' })
assert.equal(result.select, 'projects.1.bullets.2', 'a new bullet goes last')
result = applyStructureAction(resume(), {}, { type: 'add_link', section: 'projects', index: 0, url: ' github.com/asha/west ' })
assert.deepEqual(result.resumeData.projects[0].links, ['github.com/asha/west'])
assert.equal(applyStructureAction(resume(), {}, { type: 'add_link', section: 'projects', index: 0, url: '  ' }), null)

// The whole-resume panel offers sections that are hidden or empty.
assert.deepEqual(labels(addableSections(resume(), { hidden: { summary: true } })), ['Summary', 'Experience', 'Achievements', 'Languages'])
result = applyStructureAction(resume(), { hidden: { summary: true } }, { type: 'add_section', section: 'summary' })
assert.deepEqual(result.sectionSettings, {})
assert.equal(result.message, 'Summary is back on your resume')
result = applyStructureAction(resume(), {}, { type: 'add_section', section: 'experience' })
assert.equal(result.select, 'experience.0.role')
result = applyStructureAction(resume(), {}, { type: 'add_section', section: 'languages' })
assert.deepEqual(result.pending, ['languages'])
result = applyStructureAction(resume(), { hidden: { skills: true } }, { type: 'add_section', section: 'skills' })
assert.deepEqual(result.sectionSettings, {}, 'skills with content just comes back')

console.log('resumeStructure tests passed')
