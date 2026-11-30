// NIMBUS adding whole entries (add_item) and setting a project's tech stack or links (set_item_list).
import assert from 'node:assert/strict'
import { validateNimbusTurn } from '../shared/nimbusPlan.js'
import { applyResumeOperations, tidyTechStack } from '../shared/nimbusResumeOps.js'
import { sourceTextOf } from '../shared/factGuard.js'
import { applyNimbusOperations } from '../src/nimbus/applyNimbusOperations.js'
import { findFeature, featureInstruction } from '../shared/nimbusFeatures.js'
import { checkFeatureTurn } from '../server/nimbus/nimbusEngine.js'

const featureById = id => findFeature('resume', id)

const resumeData = {
  fullName: 'Asha Rao', headline: '', email: 'a@b.co', phone: '', location: '', summary: 'Student who builds web apps.', links: [],
  skills: { languages: ['Python'], frameworks: [], tools: [], databases: [], softSkills: [], other: [] },
  experience: [],
  projects: [{ name: 'Fun Detector App', description: 'Detects phone use on screen.', techStack: ['Python', 'YOLO', 'OpenCV'], bullets: [], links: [] }],
  education: [], certifications: [], achievements: [], languages: [], customSections: []
}
const pasted = `add this under projects: WEST (Web Event Scraping Tool) helps people find hackathons. A crawler collects open hackathons
from public sources (currently Unstop, Reskilll and AngelHack) and drops any whose registration deadline has passed. The web app lets
you browse, filter and save events, export them to your calendar (.ics) and sign in so saved events sync across devices.
Frontend: React 19 on TanStack Start with TypeScript and Vite 8. UI: Tailwind CSS v4. Backend: Cloudflare Workers with a Cron Trigger
every six hours and a D1 (SQLite) database. Auth and sync: Supabase. Repo: github.com/asha/west`
const context = instruction => ({
  resumeData, sourceText: sourceTextOf(resumeData, instruction), elementIds: new Set(), fontIds: new Set(['inter']), bodyFontIds: new Set(['inter']), currentFontId: 'inter', sections: {}
})
const throwsMatching = (fn, pattern) => assert.throws(fn, error => pattern.test(error.message))
const edit = operations => ({ mode: 'edit', message: 'Added', steps: [{ title: 'Add WEST', operations }] })

const west = {
  name: 'WEST (Web Event Scraping Tool)',
  description: 'Hackathon finder that collects open events from Unstop, Reskilll and AngelHack and drops ones past their deadline.',
  techStack: ['React', 'TypeScript', 'TanStack Start', 'Tailwind CSS', 'Cloudflare Workers', 'D1', 'Supabase', 'React'],
  bullets: ['Built a Cloudflare Workers crawler on a six-hour cron that writes to a shared D1 database.', 'Added Supabase sign-in so saved events sync across devices.'],
  links: ['github.com/asha/west']
}

// A new project from pasted text: cleaned, duplicates dropped, added at the end.
const turn = validateNimbusTurn(edit([{ type: 'add_item', section: 'projects', value: west }]), context(pasted))
const added = turn.steps[0].operations[0]
assert.deepEqual(added.value.techStack, ['React', 'TypeScript', 'TanStack Start', 'Tailwind CSS', 'Cloudflare Workers', 'D1', 'Supabase'])
assert.equal(added.atIndex, 1)
const after = applyResumeOperations(resumeData, [added])
assert.deepEqual(after.projects.map(project => project.name), ['Fun Detector App', 'WEST (Web Event Scraping Tool)'])
assert.equal(after.projects[0].name, 'Fun Detector App', 'the existing project is untouched')
assert.equal(resumeData.projects.length, 1, 'applying is pure')
// The editor applies it the same way (src/nimbus/applyNimbusOperations.js).
const applied = applyNimbusOperations({ resumeData, presentation: {} }, [added])
assert.equal(applied.changed, true)
assert.deepEqual(applied.resumeData.projects.map(project => project.name), ['Fun Detector App', 'WEST (Web Event Scraping Tool)'])
// ...and brings back a Projects section the person had removed.
assert.deepEqual(applyNimbusOperations({ resumeData, presentation: { sections: { hidden: { projects: true, education: true } } } }, [added]).presentation.sections, { hidden: { education: true } })
// atIndex 0 puts it first.
assert.equal(applyResumeOperations(resumeData, [validateNimbusTurn(edit([{ type: 'add_item', section: 'projects', atIndex: 0, value: west }]), context(pasted)).steps[0].operations[0]]).projects[0].name, west.name)

// Facts and links must come from the resume or the request.
throwsMatching(() => validateNimbusTurn(edit([{ type: 'add_item', section: 'projects', value: { ...west, bullets: ['Served 10,000 users a month.'] } }]), context(pasted)), /10,000/)
throwsMatching(() => validateNimbusTurn(edit([{ type: 'add_item', section: 'projects', value: { ...west, techStack: ['React', 'Kubernetes'] } }]), context(pasted)), /Kubernetes/)
// A link the user never gave is dropped; the entry is still added.
assert.deepEqual(validateNimbusTurn(edit([{ type: 'add_item', section: 'projects', value: { ...west, links: ['https://github.com/asha/other', 'https://github.com/asha/west'] } }]), context(pasted)).steps[0].operations[0].value.links, ['https://github.com/asha/west'])
throwsMatching(() => validateNimbusTurn(edit([{ type: 'set_item_list', section: 'projects', itemIndex: 0, field: 'links', values: ['github.com/asha/made-up'], expect: 'Fun Detector App' }]), context('add a link')), /not in the resume/)

// A tech stack drops version numbers and minor tooling before it is counted.
assert.deepEqual(tidyTechStack(['React 19', 'Tailwind CSS v4', 'Vite 8', 'ESLint', 'Lucide', 'Motion', 'Radix UI', 'Zod', 'React Hook Form', 'Cloudflare Workers', 'D1', 'Supabase', 'Python 3.11']), ['React', 'Tailwind CSS', 'Cloudflare Workers', 'D1', 'Supabase', 'Python'])
throwsMatching(() => validateNimbusTurn(edit([{ type: 'add_item', section: 'projects', value: { ...west, links: ['not a link'] } }]), context(pasted)), /not a link/)

// Shape: a title is required, lists have limits, and an entry already on the resume is not added twice.
throwsMatching(() => validateNimbusTurn(edit([{ type: 'add_item', section: 'projects', value: { description: 'x' } }]), context(pasted)), /needs its name/)
throwsMatching(() => validateNimbusTurn(edit([{ type: 'add_item', section: 'projects', value: { ...west, techStack: Array.from({ length: 11 }, (_, i) => `React ${i}`) } }]), context(pasted)), /at most 8/)
throwsMatching(() => validateNimbusTurn(edit([{ type: 'add_item', section: 'projects', value: { name: 'fun detector app' } }]), context('add fun detector app')), /already projects\[0\]/)
throwsMatching(() => validateNimbusTurn(edit([{ type: 'add_item', section: 'skills', value: { name: 'x' } }]), context('')), /section must be/)

// A new experience entry keeps only what was given.
const job = validateNimbusTurn(edit([{ type: 'add_item', section: 'experience', value: { role: 'Intern', company: 'Polaris Labs', bullets: ['Built the crawler.'] } }]), context('add my internship: Intern at Polaris Labs, built the crawler')).steps[0].operations[0]
assert.deepEqual(job.value, { role: 'Intern', company: 'Polaris Labs', location: '', startDate: '', endDate: '', bullets: ['Built the crawler.'] })

// Setting an existing project's tech stack checks which project it is.
const tech = validateNimbusTurn(edit([{ type: 'set_item_list', section: 'projects', itemIndex: 0, field: 'techStack', values: ['Python', 'OpenCV'], expect: 'Fun Detector App' }]), context('keep only python and opencv')).steps[0].operations[0]
assert.deepEqual(applyResumeOperations(resumeData, [tech]).projects[0].techStack, ['Python', 'OpenCV'])
throwsMatching(() => validateNimbusTurn(edit([{ type: 'set_item_list', section: 'projects', itemIndex: 0, field: 'techStack', values: ['Python'], expect: 'WEST' }]), context('')), /expect does not match/)
throwsMatching(() => validateNimbusTurn(edit([{ type: 'set_item_list', section: 'projects', itemIndex: 0, field: 'name', values: ['x'], expect: 'Fun Detector App' }]), context('')), /field must be/)
throwsMatching(() => validateNimbusTurn(edit([{ type: 'set_item_list', section: 'projects', itemIndex: 0, field: 'techStack', values: [], expect: 'Fun Detector App' }]), context('')), /cannot be empty/)

// Skills added with a new project come only from its tech stack, once, and only ones Skills lacks.
const withSkills = validateNimbusTurn({ mode: 'edit', message: 'Added', steps: [
  { title: 'Add WEST', operations: [{ type: 'add_item', section: 'projects', value: west }] },
  { title: 'Add skills', operations: [
    { type: 'append_skills', category: 'frameworks', values: ['TanStack Start', 'Radix UI', 'Zod'] },
    { type: 'append_skills', category: 'tools', values: ['Cloudflare Workers', 'ESLint', 'Python', 'Supabase', 'supabase'] }
  ] },
  { title: 'Add tooling', operations: [{ type: 'append_skills', category: 'tools', values: ['Prettier', 'Vite'] }] }
] }, context(pasted))
assert.deepEqual(withSkills.steps.map(step => step.title), ['Add WEST', 'Add skills'])
assert.deepEqual(withSkills.steps[1].operations.map(op => op.values), [['TanStack Start'], ['Cloudflare Workers', 'Supabase']])
// Without a new project, an explicit request still adds what it names.
assert.deepEqual(validateNimbusTurn(edit([{ type: 'append_skills', category: 'tools', values: ['ESLint'] }]), context('add ESLint to my skills')).steps[0].operations[0].values, ['ESLint'])

// "Add a project" for a project already on the resume rewrites it in place instead of dead-ending (adding it twice is
// refused, so the task must allow the edits that change it).
const onResume = { ...resumeData, projects: [{ ...west, techStack: ['React'], bullets: ['Old bullet.'], links: [] }] }
const pastedAgain = `${pasted}\nLinks: github.com/asha/west`
const againContext = { ...context(pastedAgain), resumeData: onResume, sourceText: sourceTextOf(onResume, pastedAgain) }
throwsMatching(() => validateNimbusTurn(edit([{ type: 'add_item', section: 'projects', value: west }]), againContext), /already projects\[0\]/)
const projectAdd = featureById('project-add')
const rewrite = checkFeatureTurn(validateNimbusTurn({ mode: 'edit', message: 'Updated WEST', steps: [
  { title: 'Rewrite WEST', operations: [
    { type: 'set_item_field', section: 'projects', itemIndex: 0, field: 'description', value: west.description },
    { type: 'set_item_list', section: 'projects', itemIndex: 0, field: 'techStack', values: west.techStack, expect: west.name },
    { type: 'set_item_list', section: 'projects', itemIndex: 0, field: 'links', values: west.links, expect: west.name },
    { type: 'replace_bullets', section: 'projects', itemIndex: 0, values: west.bullets }
  ] },
  { title: 'Add skills', operations: [{ type: 'append_skills', category: 'tools', values: ['Supabase', 'Prettier'] }] }
] }, againContext), projectAdd, onResume)
// Skills still come only from the project's tech stack (Prettier is dropped).
assert.deepEqual(rewrite.steps[1].operations[0].values, ['Supabase'])
const rewritten = applyNimbusOperations({ resumeData: onResume, presentation: {} }, rewrite.steps.flatMap(step => step.operations)).resumeData.projects
assert.equal(rewritten.length, 1, 'still one WEST entry')
assert.deepEqual(rewritten[0].bullets, west.bullets)
assert.match(featureInstruction(projectAdd, { details: 'WEST', links: '' }, {}), /rewrite that entry in place/)
// The same role at another company is a new entry; at the same company it is the one already there.
const intern = { ...resumeData, experience: [{ role: 'Intern', company: 'Polaris Labs', location: '', startDate: '', endDate: '', bullets: [] }] }
const internContext = instruction => ({ ...context(instruction), resumeData: intern, sourceText: sourceTextOf(intern, instruction) })
assert.equal(validateNimbusTurn(edit([{ type: 'add_item', section: 'experience', value: { role: 'Intern', company: 'Campus Radio' } }]), internContext('Intern at Campus Radio')).steps[0].operations[0].atIndex, 1)
throwsMatching(() => validateNimbusTurn(edit([{ type: 'add_item', section: 'experience', value: { role: 'Intern', company: 'Polaris Labs' } }]), internContext('Intern at Polaris Labs')), /already experience\[0\]/)
assert.ok(featureById('experience-add').ops.includes('replace_bullets'))

console.log('nimbusAddEntry: all checks passed')
