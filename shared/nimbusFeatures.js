// NIMBUS features (docs/nimbus-features-plan.md): the menu NIMBUS works from instead of a free chat box.
// One catalogue for the browser (menu, questions, Instant features) and the server (answer checks, the request the
// model sees, the operations each feature may return, Free/Pro and the per-resume AI-edit allowance).
//
// engine: 'local' runs in the browser with no AI (Instant: free, unlimited, never counts as an AI edit);
//         'ai' is one model call on the server and counts as one AI edit when it comes back with a result.
// tier:   'free' or 'pro'. proIf(answers) makes one answer Pro (e.g. spelling for the whole resume).
// mode:   what an AI turn must be: 'edit' (applied with Undo), 'suggest' (items to approve), 'options' (cards).
// ops:    the only operations an AI feature may return; the server rejects the rest.
// prompt: the request the model sees, built from the checked answers (never typed freely by the person).
import { CONFIGURABLE_SECTIONS } from '../src/editor/sectionSettings.js'
import { itemLabel } from './nimbusResumeOps.js'

const list = value => Array.isArray(value) ? value : []
const strip = value => String(value ?? '').replace(/\[\/?[bius]\]/g, '').replace(/\s+/g, ' ').trim()
const short = (value, max = 56) => { const text = strip(value); return text.length > max ? `${text.slice(0, max - 1)}…` : text }
const filled = value => Array.isArray(value) ? value.some(item => strip(item)) : Boolean(strip(value))

export const SECTION_LABELS = Object.freeze({ summary: 'Summary', experience: 'Experience', projects: 'Projects', education: 'Education', skills: 'Skills', certifications: 'Certifications', achievements: 'Achievements', languages: 'Languages' })
export const TONE_CHOICES = Object.freeze(['Concise', 'Technical', 'Leadership', 'Academic', 'Startup'])
export const MAX_ANSWER = 600
export const MAX_LONG_ANSWER = 4000
// Follow-ups within one task (answering a question NIMBUS asked, or carrying out one of its suggestions).
export const MAX_FOLLOW_UPS = 8

// ---- Question builders ----
const options = values => values.map(value => typeof value === 'string' ? { value, label: value } : value)
const choice = (id, text, values, extra = {}) => ({ id, text, kind: 'choice', choices: options(values), ...extra })
const typed = (id, text, { max = MAX_ANSWER, optional = false, placeholder = '', ...extra } = {}) => ({ id, text, kind: 'text', max, optional, placeholder, ...extra })
const entry = (id, text, sections, extra = {}) => ({ id, text, kind: 'entry', sections, ...extra })
const sectionQuestion = (id, text, extra = {}) => ({ id, text, kind: 'section', ...extra })
const bullet = (id, text, extra = {}) => ({ id, text, kind: 'bullet', fromSelection: true, ...extra })
const paragraph = (id, text, extra = {}) => ({ id, text, kind: 'paragraph', fromSelection: true, ...extra })
// A role: chips from the headline and the roles on the resume, or typed.
const role = (id, text, extra = {}) => ({ id, text, kind: 'choice', suggest: 'roles', allowTyped: true, max: 80, choices: [], ...extra })

export const RESUME_CATEGORIES = Object.freeze([
  { id: 'summary', label: 'Summary & header' },
  { id: 'bullets', label: 'Bullets' },
  { id: 'entries', label: 'Entries' },
  { id: 'skills', label: 'Skills' },
  { id: 'sections', label: 'Sections' },
  { id: 'design', label: 'Design' },
  { id: 'polish', label: 'Polish' },
  { id: 'job', label: 'Job' }
])
export const LETTER_CATEGORIES = Object.freeze([
  { id: 'write', label: 'Write' },
  { id: 'improve', label: 'Improve' },
  { id: 'details', label: 'Details & layout' }
])

const ENTRY_SECTIONS = ['experience', 'projects', 'education']
const BULLET_SECTIONS = ['experience', 'projects']
const NO_FACTS = 'Use only facts already on the resume or given in this request; never invent numbers, names, tools or dates.'

// ---------------------------------------------------------------------------------------------------------------
// Resume features
// ---------------------------------------------------------------------------------------------------------------
export const RESUME_FEATURES = Object.freeze([
  // Summary & header
  { id: 'summary-write', category: 'summary', label: 'Write a summary', blurb: 'Two or three lines on who you are, from your resume.', engine: 'ai', tier: 'free', mode: 'edit', ops: ['set_field'],
    questions: [role('role', 'Which role should the summary aim at?'), choice('length', 'How long should it be?', ['2 lines', '3 lines'])],
    prompt: a => `Write my professional summary (set_field summary) for a ${a.role} role, about ${a.length} long. Replace the current summary if there is one. ${NO_FACTS}` },
  { id: 'summary-rewrite', category: 'summary', label: 'Rewrite my summary', blurb: 'A stronger summary that leads with what matters most.', engine: 'ai', tier: 'free', mode: 'edit', ops: ['set_field'], needs: ['summary'],
    questions: [choice('lead', 'What should it lead with?', ['My experience', 'My projects', 'My skills', 'My goals'])],
    prompt: a => `Rewrite my summary (set_field summary) so it leads with ${a.lead.toLowerCase()}. Keep its length and every fact it has. ${NO_FACTS}` },
  { id: 'summary-shorten', category: 'summary', label: 'Shorten my summary', blurb: 'Cut it down without losing the key facts.', engine: 'ai', tier: 'free', mode: 'edit', ops: ['set_field'], needs: ['summary'],
    questions: [choice('length', 'How short?', ['1 line', '2 lines'])],
    prompt: a => `Shorten my summary (set_field summary) to about ${a.length}. Keep the most important facts and numbers. ${NO_FACTS}` },
  { id: 'summary-role', category: 'summary', label: 'Aim my summary at a role', blurb: 'Point your summary at the job you want next.', engine: 'ai', tier: 'free', mode: 'edit', ops: ['set_field'],
    questions: [typed('role', 'Which role are you applying for?', { max: 80, placeholder: 'e.g. Frontend Developer' })],
    prompt: a => `Rewrite my summary (set_field summary) for a ${a.role} role: lead with the experience, projects and skills on my resume that matter most for it. ${NO_FACTS}` },
  { id: 'headline-write', category: 'summary', label: 'Write a headline', blurb: 'The line under your name.', engine: 'ai', tier: 'free', mode: 'edit', ops: ['set_field'],
    questions: [role('role', 'Which role should the headline name?'), choice('style', 'Which style?', ['Title only', 'Title and focus'])],
    prompt: a => `Write my headline (set_field headline) for a ${a.role} role. ${a.style === 'Title only' ? 'Just the title, at most 5 words.' : 'The title plus my main focus from the resume, at most 10 words, e.g. "Frontend Developer · React and accessibility".'} Keep valid symbols such as &, /, + and hyphens when they make the title clearer; do not claim the headline is too long or make a one-character punctuation edit. ${NO_FACTS}` },
  { id: 'links-tidy', category: 'summary', label: 'Tidy my contact links', blurb: 'Removes links that repeat each other or your phone number.', engine: 'local', tier: 'free', needs: ['links'], questions: [] },
  { id: 'link-add', category: 'summary', label: 'Add a link', blurb: 'GitHub, LinkedIn, portfolio or any other link.', engine: 'local', tier: 'free',
    questions: [typed('url', 'What is the address?', { max: 300, placeholder: 'github.com/you' }), choice('label', 'What is it?', ['GitHub', 'LinkedIn', 'Portfolio', 'Website'])] },
  { id: 'personal-details', category: 'summary', label: 'Remove personal details', blurb: 'Finds details recruiters don’t need, like date of birth.', engine: 'ai', tier: 'free', mode: 'suggest', ops: ['clear_field', 'remove_link', 'remove_list_entry', 'remove_skill', 'set_field'],
    questions: [],
    prompt: () => 'Find personal details a recruiter does not need (date of birth, age, marital status, religion, gender, father’s name, full home address, photo notes, nationality unless needed) and list one remove or trim item for each. Touch nothing else. If there are none, reply in conversation mode and say so.' },

  // Bullets
  { id: 'bullet-rewrite', category: 'bullets', label: 'Rewrite a bullet', blurb: 'A stronger version of one bullet.', engine: 'ai', tier: 'free', mode: 'edit', ops: ['set_bullet'], needs: ['bullets'], selection: 'bullet',
    questions: [bullet('bullet', 'Which bullet?'), choice('how', 'How should it change?', ['Stronger verb', 'Shorter', 'Show the result'])],
    prompt: (a, labels) => `Rewrite one bullet (set_bullet ${a.bullet}, currently “${labels.bullet}”): ${a.how === 'Shorter' ? 'make it shorter, keeping the action, the result and every number' : a.how === 'Stronger verb' ? 'open it with a stronger action verb and keep everything else' : 'make the outcome or result clear, using only what the bullet and the resume say'}. Change no other bullet. ${NO_FACTS}` },
  { id: 'bullets-entry', category: 'bullets', label: 'Strengthen one entry’s bullets', blurb: 'Stronger verbs and clearer results for one role or project.', engine: 'ai', tier: 'free', mode: 'edit', ops: ['set_bullet'], needs: ['bullets'],
    questions: [entry('entry', 'Which role or project?', BULLET_SECTIONS, { withBullets: true })],
    prompt: (a, labels) => `Strengthen the bullets of ${labels.entry} (${a.entry}) with set_bullet: strong action verbs, outcomes where the resume supports them, under 25 words each. Keep every number and technology. Change no other entry. ${NO_FACTS}` },
  { id: 'bullets-all', category: 'bullets', label: 'Strengthen all bullets', blurb: 'Goes through every bullet and suggests stronger versions.', engine: 'ai', tier: 'pro', mode: 'suggest', ops: ['set_bullet'], needs: ['bullets'],
    questions: [],
    prompt: () => `Go through every experience and project bullet. Reply mode suggest with one ready item per entry whose bullets can be clearly stronger (set_bullet operations: strong verbs, outcomes, under 25 words). Skip bullets that are already strong. ${NO_FACTS}` },
  { id: 'quantify', category: 'bullets', label: 'Add numbers to my bullets', blurb: 'NIMBUS asks you for the number each bullet needs.', engine: 'ai', tier: 'pro', mode: 'suggest', ops: ['set_bullet'], needs: ['bullets'], legacy: 'quantify',
    questions: [],
    prompt: () => 'Find bullets without numbers and ask me for each one.' },
  { id: 'bullet-number', category: 'bullets', label: 'Add a number to a bullet', blurb: 'Put a real number into one bullet.', engine: 'ai', tier: 'free', mode: 'edit', ops: ['set_bullet'], needs: ['bullets'], selection: 'bullet',
    questions: [bullet('bullet', 'Which bullet?'), typed('number', 'What is the number, and what does it measure?', { max: 160, placeholder: 'e.g. load time down 40%' })],
    prompt: (a, labels) => `Rewrite one bullet (set_bullet ${a.bullet}, currently “${labels.bullet}”) to include this result I gave: ${a.number}. Keep the rest of its facts. Change no other bullet.` },
  { id: 'bullets-shorten', category: 'bullets', label: 'Shorten long bullets', blurb: 'Every bullet over 30 words, cut down.', engine: 'ai', tier: 'pro', mode: 'suggest', ops: ['set_bullet'], needs: ['bullets'],
    questions: [],
    prompt: () => `Shorten every experience and project bullet longer than 30 words to under 25 words with set_bullet, keeping the action, the result and every number. Reply mode suggest, one ready item per entry. If none are long, say so in conversation mode. ${NO_FACTS}` },
  { id: 'weak-openers', category: 'bullets', label: 'Fix weak openers', blurb: '“Responsible for…”, “Worked on…” rewritten around what you did.', engine: 'ai', tier: 'pro', mode: 'suggest', ops: ['set_bullet'], needs: ['bullets'],
    questions: [],
    prompt: () => `Rewrite every bullet that opens with a duty phrase (Responsible for, Worked on, Helped, Assisted, Involved in, Tasked with, Participated in) so it opens with a strong action verb, with set_bullet. Reply mode suggest, one ready item per entry. ${NO_FACTS}` },
  { id: 'bullets-write', category: 'bullets', label: 'Write bullets for an entry', blurb: 'Tell NIMBUS what you did; it writes the bullets.', engine: 'ai', tier: 'free', mode: 'edit', ops: ['append_bullets'], needs: ['bulletEntries'],
    questions: [entry('entry', 'Which role or project?', BULLET_SECTIONS), typed('notes', 'What did you do there? Plain notes are fine.', { max: MAX_LONG_ANSWER, placeholder: 'Built the admin dashboard in React, cut support tickets…' })],
    prompt: (a, labels) => `Write 2–4 bullets for ${labels.entry} (${a.entry}) from my notes, with append_bullets: each starts with a strong verb, under 25 words, about a different thing I did. My notes: ${a.notes}` },
  { id: 'bullet-add', category: 'bullets', label: 'Add a bullet from my notes', blurb: 'One new bullet, written from what you tell NIMBUS.', engine: 'ai', tier: 'free', mode: 'edit', ops: ['append_bullets'], needs: ['bulletEntries'],
    questions: [entry('entry', 'Which role or project?', BULLET_SECTIONS), typed('notes', 'What should the bullet say?', { max: 1000, placeholder: 'Mentored 2 new interns' })],
    prompt: (a, labels) => `Add ONE bullet to ${labels.entry} (${a.entry}) with append_bullets, written from what I said: ${a.notes}. Strong verb first, under 25 words.` },
  { id: 'bullets-order', category: 'bullets', label: 'Put the strongest bullets first', blurb: 'Reorders one entry’s bullets, words unchanged.', engine: 'ai', tier: 'free', mode: 'edit', ops: ['replace_bullets'], needs: ['bullets'], check: 'reorder-only',
    questions: [entry('entry', 'Which role or project?', BULLET_SECTIONS, { withBullets: 2 })],
    prompt: (a, labels) => `Reorder the bullets of ${labels.entry} (${a.entry}) so the most impressive come first, with replace_bullets. Use exactly the same bullets, word for word; only the order changes.` },
  { id: 'bullets-dedupe', category: 'bullets', label: 'Remove repeated bullets', blurb: 'Finds bullets that say the same thing twice.', engine: 'ai', tier: 'pro', mode: 'suggest', ops: ['remove_bullet'], needs: ['bullets'],
    questions: [],
    prompt: () => 'Find bullets that repeat another bullet on the resume (same work, same result). Reply mode suggest with one remove_bullet item per repeat, keeping the stronger one. If there are none, say so in conversation mode.' },
  { id: 'tense', category: 'bullets', label: 'Fix tense', blurb: 'Past tense for roles you’ve finished.', engine: 'local', tier: 'free', needs: ['experience'], questions: [] },

  // Entries
  { id: 'project-add', category: 'entries', label: 'Add a project', blurb: 'Paste what it is; NIMBUS writes the entry.', engine: 'ai', tier: 'free', mode: 'edit', ops: ['add_item', 'set_item_field', 'set_item_list', 'replace_bullets', 'append_skills'],
    questions: [typed('details', 'Paste or describe the project: what it is and what you built.', { max: MAX_LONG_ANSWER, placeholder: 'Name, what it does, what you built, the tech…' }), typed('links', 'Any links? (optional)', { max: 300, optional: true, placeholder: 'github.com/you/project' })],
    // A project already on the resume is rewritten in place: adding it twice is refused, so asking would dead-end.
    prompt: a => `Put this project on my resume. If Projects already has a project with the same name, rewrite that entry in place (set_item_field description, set_item_list techStack and links, replace_bullets) and do not ask whether to replace it or add another. Otherwise add it as a new project with add_item (section projects). Then add its main technologies that Skills lacks with append_skills. Project: ${a.details}${a.links ? `\nLinks: ${a.links}` : ''}` },
  { id: 'experience-add', category: 'entries', label: 'Add an experience', blurb: 'A new job or internship, written up for you.', engine: 'ai', tier: 'free', mode: 'edit', ops: ['add_item', 'set_item_field', 'replace_bullets'],
    questions: [typed('role', 'What was your role?', { max: 120, placeholder: 'Software Intern' }), typed('company', 'Where?', { max: 120, placeholder: 'Company name' }), typed('dates', 'When? (optional)', { max: 60, optional: true, placeholder: 'May 2025 – Jul 2025' }), typed('notes', 'What did you do there?', { max: MAX_LONG_ANSWER, placeholder: 'Plain notes are fine' })],
    prompt: a => `Put this experience on my resume: role "${a.role}", company "${a.company}"${a.dates ? `, dates "${a.dates}" (split into startDate and endDate)` : ', no dates'}, and 2–4 bullets written from my notes. If Experience already has this role at this company, rewrite that entry in place (set_item_field for changed fields, replace_bullets) and do not ask whether to replace it or add another. Otherwise add it as a new entry with add_item (section experience). Notes: ${a.notes}` },
  { id: 'education-add', category: 'entries', label: 'Add education', blurb: 'A degree, diploma or school.', engine: 'local', tier: 'free',
    questions: [typed('degree', 'Degree or course?', { max: 160, placeholder: 'B.Tech Computer Science' }), typed('institution', 'Institution?', { max: 160 }), typed('years', 'Years? (optional)', { max: 40, optional: true, placeholder: '2024 – 2028' }), typed('detail', 'Grade or coursework? (optional)', { max: 200, optional: true })] },
  { id: 'project-description', category: 'entries', label: 'Write a project description', blurb: 'One clear sentence on what the project is.', engine: 'ai', tier: 'free', mode: 'edit', ops: ['set_item_field'], needs: ['projects'],
    questions: [entry('entry', 'Which project?', ['projects'])],
    prompt: (a, labels) => `Write the description of ${labels.entry} (${a.entry}) with set_item_field field description: ONE sentence of at most 30 words on what it does, from its name, bullets and tech. Do not invent a user, audience, purpose or outcome that the resume does not state. ${NO_FACTS}` },
  { id: 'project-tech', category: 'entries', label: 'Fill a project’s tech stack', blurb: 'Lists the main technologies its bullets mention.', engine: 'ai', tier: 'free', mode: 'edit', ops: ['set_item_list'], needs: ['projects'],
    questions: [entry('entry', 'Which project?', ['projects'])],
    prompt: (a, labels) => `Set the techStack of ${labels.entry} (${a.entry}) with set_item_list: the 4–7 main technologies its description and bullets already name. Add none that it doesn’t mention.` },
  { id: 'entries-newest', category: 'entries', label: 'Order entries newest first', blurb: 'Sorts a section by its dates.', engine: 'local', tier: 'free', needs: ['entries'],
    questions: [sectionQuestion('section', 'Which section?', { sections: ENTRY_SECTIONS, withEntries: 2 })] },
  { id: 'entries-relevance', category: 'entries', label: 'Order entries by relevance', blurb: 'Most relevant to your target role first.', engine: 'ai', tier: 'pro', mode: 'edit', ops: ['move_item'], needs: ['entries'],
    questions: [sectionQuestion('section', 'Which section?', { sections: ENTRY_SECTIONS, withEntries: 2 }), role('role', 'For which role?')],
    prompt: a => `Reorder the ${a.section} entries with move_item so the ones most relevant to a ${a.role} role come first. Change nothing else.` },
  { id: 'entry-remove', category: 'entries', label: 'Remove an entry', blurb: 'Takes one role, project or education entry off.', engine: 'local', tier: 'free', needs: ['entries'],
    questions: [entry('entry', 'Which entry?', ENTRY_SECTIONS)] },

  // Skills
  { id: 'skills-group', category: 'skills', label: 'Sort my skills into groups', blurb: 'Languages, frameworks, tools… each in its place.', engine: 'ai', tier: 'free', mode: 'edit', ops: ['replace_skills'], needs: ['skills'], check: 'same-skills',
    questions: [],
    prompt: () => 'Sort my existing skills into the right groups (languages, frameworks, tools, databases, softSkills, other) with replace_skills for each group that changes. Use exactly the skills already listed: add none, drop none, keep their spelling.' },
  { id: 'skills-dedupe', category: 'skills', label: 'Remove duplicate skills', blurb: 'Keeps one of each skill.', engine: 'local', tier: 'free', needs: ['skills'], questions: [] },
  { id: 'skills-shown', category: 'skills', label: 'Add skills I already show', blurb: 'Tools named in your bullets but missing from Skills.', engine: 'ai', tier: 'pro', mode: 'edit', ops: ['append_skills'], needs: ['bullets'],
    questions: [],
    prompt: () => 'Add to Skills (append_skills, right group) only technologies and tools whose exact names already appear in my experience, project or education text but are missing from Skills. Never guess a tool from a description ("caching" is not Redis). Leave out linters, formatters, test runners and minor libraries. If every named tool is already listed, reply in conversation mode and say so.' },
  { id: 'skills-add', category: 'skills', label: 'Add skills', blurb: 'Type them; NIMBUS files each in the right group.', engine: 'ai', tier: 'free', mode: 'edit', ops: ['append_skills'],
    questions: [typed('skills', 'Which skills? Separate them with commas.', { max: 600, placeholder: 'Python, SQL, Figma' })],
    prompt: a => `Add these skills I have to my Skills, each in the right group, with append_skills: ${a.skills}. Skip any that are already listed.` },
  { id: 'skills-filler', category: 'skills', label: 'Drop filler skills', blurb: '“Hard-working”, “team player” with nothing behind them.', engine: 'ai', tier: 'pro', mode: 'suggest', ops: ['remove_skill'], needs: ['skills'],
    questions: [],
    prompt: () => 'Find vague filler skills (hard-working, team player, quick learner, MS Office when the resume is technical, and the like) that nothing on the resume backs up. Reply mode suggest with one remove_skill item each. Never remove a real tool, technology or language. If there are none, say so in conversation mode.' },
  { id: 'skills-job', category: 'skills', label: 'Match skills to my job', blurb: 'Adds the job’s skills that your resume already shows.', engine: 'ai', tier: 'pro', mode: 'edit', ops: ['append_skills'], needs: ['job'],
    questions: [],
    prompt: () => 'Using JOB, add to Skills (append_skills) only the job’s skills and tools that my experience or projects already show I have used. Add nothing the resume does not support.' },

  // Sections
  { id: 'sections-level', category: 'sections', label: 'Reorder sections for my level', blurb: 'The order recruiters expect at your stage.', engine: 'local', tier: 'free',
    questions: [choice('level', 'Where are you in your career?', ['Student', 'Fresher', 'Experienced'])] },
  { id: 'section-rename', category: 'sections', label: 'Rename a section', blurb: 'e.g. Experience → Work history.', engine: 'local', tier: 'free',
    questions: [sectionQuestion('section', 'Which section?'), typed('title', 'What should it be called?', { max: 40, suggestFrom: 'sectionNames' })] },
  { id: 'section-toggle', category: 'sections', label: 'Hide or show a section', blurb: 'Hidden sections keep their content.', engine: 'local', tier: 'free',
    questions: [sectionQuestion('section', 'Which section?', { showState: true })] },
  { id: 'certifications-add', category: 'sections', label: 'Add certifications', blurb: 'One per line.', engine: 'local', tier: 'free',
    questions: [typed('items', 'Which certifications? One per line, or separated by commas.', { max: 1000, placeholder: 'AWS Cloud Practitioner (2025)' })] },
  { id: 'achievements-add', category: 'sections', label: 'Add achievements', blurb: 'Describe them; NIMBUS writes one line each.', engine: 'ai', tier: 'free', mode: 'edit', ops: ['append_list'],
    questions: [typed('items', 'What did you achieve?', { max: 1500, placeholder: 'Won the state hackathon in 2024…' })],
    prompt: a => `Add these achievements to my achievements list with append_list (target achievements), one short line each, from what I said: ${a.items}` },
  { id: 'trim', category: 'sections', label: 'Find unnecessary information', blurb: 'What can honestly go to make room.', engine: 'ai', tier: 'pro', mode: 'suggest', ops: ['remove_bullet', 'remove_item', 'remove_list_entry', 'remove_skill', 'remove_link', 'set_bullet', 'clear_field', 'set_field'],
    questions: [],
    prompt: () => 'Find only clearly redundant or unsupported content: duplicate bullets, duplicate links, generic filler skills, personal details recruiters do not need, or a bullet that says nothing specific. Return fewer items rather than weak guesses. Never call valid education, projects, achievements, experience, tools or technologies unnecessary.' },

  // Design
  { id: 'spacing', category: 'design', label: 'Fix spacing', blurb: 'More room, less room, or evened out.', engine: 'local', tier: 'free',
    questions: [choice('feel', 'How does the page feel?', [{ value: 'crowded', label: 'Crowded' }, { value: 'sparse', label: 'Too sparse' }, { value: 'uneven', label: 'Uneven' }])] },
  { id: 'fit-page', category: 'design', label: 'Fit on one page', blurb: 'Tightens spacing and size, never below 9pt.', engine: 'local', tier: 'free', questions: [] },
  { id: 'one-page-cut', category: 'design', label: 'Cut to one page', blurb: 'When spacing isn’t enough: what to trim.', engine: 'ai', tier: 'pro', mode: 'suggest', ops: ['remove_bullet', 'remove_item', 'remove_list_entry', 'remove_skill', 'set_bullet', 'set_field', 'set_layout'], legacy: 'one-page', design: true,
    questions: [],
    prompt: () => 'Suggest the smallest safe set of cuts needed for one page. Prefer duplicate or weak bullets, a redundant summary, generic filler skills and duplicate links; shorten long bullets before removing content. Never remove a degree, current education, a real technology, or the newest experience without explicitly asking first. If one page would require an important loss, say so instead of forcing it.' },
  { id: 'text-size', category: 'design', label: 'Change text size', blurb: 'The whole resume, never below 9pt.', engine: 'local', tier: 'free',
    questions: [choice('size', 'Which way?', [{ value: 'smaller', label: 'Smaller' }, { value: 'bit', label: 'A bit bigger' }, { value: 'bigger', label: 'Bigger' }])] },
  { id: 'font', category: 'design', label: 'Change the font', blurb: 'NIMBUS picks fonts to suit your resume.', engine: 'ai', tier: 'free', mode: 'options', ops: [], design: true,
    questions: [choice('feel', 'What feel?', ['Modern', 'Classic', 'Technical', 'Friendly'])],
    prompt: a => `Suggest fonts for the whole resume with a ${a.feel.toLowerCase()} feel: mode options, kind font, target resume, 3–5 choices.` },
  { id: 'colours', category: 'design', label: 'Change colours', blurb: 'An accent colour or a full palette.', engine: 'ai', tier: 'free', mode: 'options', ops: [], design: true,
    questions: [choice('what', 'What should change?', [{ value: 'accent', label: 'Accent colour' }, { value: 'palette', label: 'Full palette' }]), choice('mood', 'What mood?', ['Calm', 'Bold', 'Formal'])],
    prompt: a => a.what === 'accent'
      ? `Suggest accent colours with a ${a.mood.toLowerCase()} mood: mode options, kind colour, target accent, 4–6 choices readable on white.`
      : `Suggest colour palettes with a ${a.mood.toLowerCase()} mood: mode options, kind palette, 3–5 choices readable on white.` },
  { id: 'templates', category: 'design', label: 'Suggest templates', blurb: 'Templates that suit your field and level.', engine: 'ai', tier: 'pro', mode: 'options', ops: [], legacy: 'template', design: true,
    questions: [],
    prompt: () => 'Which templates would suit my resume?' },
  { id: 'bold-results', category: 'design', label: 'Bold key results', blurb: 'Numbers and outcomes in bold so they catch the eye.', engine: 'ai', tier: 'pro', mode: 'edit', ops: ['apply_marks'], needs: ['bullets'], design: true,
    questions: [],
    prompt: () => 'Bold the key results in my experience and project bullets with apply_marks (mark b): numbers with what they measure, and named outcomes. At most one phrase per bullet and only in bullets that have a result. Change no words.' },
  { id: 'headings', category: 'design', label: 'Make headings stand out', blurb: 'Bolder, bigger or in your accent colour.', engine: 'local', tier: 'free',
    questions: [choice('how', 'How?', [{ value: 'bolder', label: 'Bolder' }, { value: 'bigger', label: 'Bigger' }, { value: 'coloured', label: 'In my accent colour' }])] },
  { id: 'reset-format', category: 'design', label: 'Reset formatting', blurb: 'Back to the template’s own look.', engine: 'local', tier: 'free',
    questions: [choice('scope', 'Reset what?', [{ value: 'all', label: 'Everything' }, { value: 'selected', label: 'The selected element', needsSelection: true }])] },

  // Polish
  { id: 'spelling', category: 'polish', label: 'Fix spelling & grammar', blurb: 'Typos and grammar only; your wording stays.', engine: 'ai', tier: 'free', mode: 'edit', ops: ['set_field', 'set_bullet', 'set_item_field', 'replace_details', 'replace_list'],
    proIf: a => a.scope === 'whole',
    questions: [
      choice('scope', 'Where should I check?', [{ value: 'selected', label: 'The selected element', needsSelection: true }, { value: 'section', label: 'One section' }, { value: 'whole', label: 'The whole resume', pro: true }]),
      sectionQuestion('section', 'Which section?', { when: { scope: 'section' }, sections: ['summary', 'experience', 'projects', 'education', 'certifications', 'achievements'] })
    ],
    prompt: (a, labels) => `Fix only spelling mistakes, typos and grammar in ${a.scope === 'whole' ? 'the whole resume' : a.scope === 'section' ? `the ${SECTION_LABELS[a.section]} section` : `this element only: ${labels.selection}`}. Do not reword, shorten or restyle anything else; keep names, companies, tools and technologies exactly as written, and keep [b] marks. If there is nothing to fix, reply in conversation mode and say so.` },
  { id: 'dates', category: 'polish', label: 'Make dates consistent', blurb: 'Every date written the same way.', engine: 'local', tier: 'free', needs: ['dates'],
    questions: [choice('style', 'Which format?', [{ value: 'Mon YYYY', label: 'Jan 2025' }, { value: 'Month YYYY', label: 'January 2025' }, { value: 'MM/YYYY', label: '01/2025' }, { value: 'YYYY', label: '2025' }])] },
  { id: 'present', category: 'polish', label: 'Write “Present” one way', blurb: 'For roles you’re still in.', engine: 'local', tier: 'free', needs: ['current'],
    questions: [choice('word', 'Which word?', ['Present', 'Current', 'Now'])] },
  { id: 'punctuation', category: 'polish', label: 'Fix bullet punctuation', blurb: 'Full stops on every bullet, or on none.', engine: 'local', tier: 'free', needs: ['bullets'],
    questions: [choice('stops', 'Which style?', [{ value: 'stops', label: 'Full stops' }, { value: 'none', label: 'No full stops' }])] },
  // Job
  { id: 'tailor', category: 'job', label: 'Tailor to my job', blurb: 'Closes the gaps with the job you analysed.', engine: 'ai', tier: 'pro', mode: 'suggest', ops: null, needs: ['job'], legacy: 'tailor',
    questions: [],
    prompt: (a, labels) => `Tailor my resume to the ${labels.jobTitle || 'job'} I analysed.` },
  { id: 'letter', category: 'job', label: 'Write a cover letter from this', blurb: 'Opens the cover letter studio.', engine: 'local', tier: 'free', questions: [] }
])

// ---------------------------------------------------------------------------------------------------------------
// Cover letter features
// ---------------------------------------------------------------------------------------------------------------
const LETTER_NO_FACTS = 'Use only facts from RESUME, JOB, LETTER or this request; never invent company facts, numbers or names.'
export const LETTER_FEATURES = Object.freeze([
  { id: 'letter-write', category: 'write', label: 'Write my letter', blurb: 'All four parts, from your resume and the job post.', engine: 'ai', tier: 'pro', mode: 'edit', ops: ['replace_paragraphs', 'set_letter_field'],
    questions: [
      typed('job', 'Which role and company? (leave empty to use the job post)', { max: 160, optional: true, placeholder: 'Frontend Developer at Northwind' }),
      typed('why', 'What drew you to this company? (optional)', { max: 600, optional: true, placeholder: 'Their accessibility work…' }),
      choice('lead', 'What should the letter lead with?', ['My experience', 'A project', 'My skills']),
      choice('tone', 'Which tone?', ['Formal', 'Warm', 'Confident'])
    ],
    prompt: a => `Write my cover letter with replace_paragraphs (Opening, Proof, Fit, Closing)${a.job ? ` for ${a.job}` : ''}. Lead with ${a.lead.toLowerCase()}. Tone: ${a.tone.toLowerCase()}.${a.why ? ` Why this company, in my words: ${a.why}` : ' I gave no reason for this company, so keep the fit paragraph to facts in JOB.'} ${LETTER_NO_FACTS}` },
  { id: 'letter-opening', category: 'write', label: 'Write the opening', blurb: 'Names the role and your strongest point.', engine: 'ai', tier: 'free', mode: 'edit', ops: ['set_paragraph', 'insert_paragraph'],
    questions: [typed('source', 'Where did you find the role? (optional)', { max: 200, optional: true, placeholder: 'LinkedIn, a referral from…' })],
    prompt: a => `Write only the opening paragraph (set_paragraph index 0, or insert_paragraph at 0 kind opening if the letter is empty): the exact role, one key qualification and real interest.${a.source ? ` I found the role through: ${a.source}.` : ''} Change no other paragraph. ${LETTER_NO_FACTS}` },
  { id: 'letter-why', category: 'write', label: 'Write “why this company”', blurb: 'The fit paragraph, in your words.', engine: 'ai', tier: 'free', mode: 'edit', ops: ['set_paragraph', 'insert_paragraph'],
    questions: [typed('why', 'What drew you to them?', { max: 600, placeholder: 'A product, a value, something they published…' })],
    prompt: a => `Write only the fit paragraph (why this company): replace the existing fit paragraph with set_paragraph, or add one with insert_paragraph kind fit before the closing. My reason: ${a.why}. Change no other paragraph. ${LETTER_NO_FACTS}` },
  { id: 'letter-closing', category: 'write', label: 'Write the closing', blurb: 'Thanks, interest and a clear call to action.', engine: 'ai', tier: 'free', mode: 'edit', ops: ['set_paragraph', 'insert_paragraph'],
    questions: [],
    prompt: () => `Write only the closing paragraph (set_paragraph on the last paragraph if it is a closing, otherwise insert_paragraph kind closing at the end): thank the reader, restate interest briefly and ask for a conversation. Change no other paragraph. ${LETTER_NO_FACTS}` },
  { id: 'letter-paragraph', category: 'write', label: 'Add a paragraph about…', blurb: 'A new paragraph on something you choose.', engine: 'ai', tier: 'free', mode: 'edit', ops: ['insert_paragraph'],
    questions: [typed('about', 'What should it be about?', { max: 800, placeholder: 'My open-source work on…' }), paragraph('after', 'After which paragraph? (optional)', { optional: true, fromSelection: false })],
    prompt: (a, labels) => `Add ONE paragraph with insert_paragraph${a.after !== undefined && a.after !== '' ? ` at index ${Number(a.after) + 1} (after “${labels.after}”)` : ' before the closing'} about: ${a.about}. Change no other paragraph. ${LETTER_NO_FACTS}` },
  { id: 'letter-rewrite', category: 'improve', label: 'Rewrite a paragraph', blurb: 'Clearer, shorter, more specific or more confident.', engine: 'ai', tier: 'free', mode: 'edit', ops: ['set_paragraph'], needs: ['paragraphs'], selection: 'paragraph',
    questions: [paragraph('paragraph', 'Which paragraph?'), choice('how', 'How should it change?', ['Clearer', 'Shorter', 'More specific', 'More confident'])],
    prompt: (a, labels) => `Rewrite only paragraph ${a.paragraph} (“${labels.paragraph}”) with set_paragraph to be ${a.how.toLowerCase()}. Keep its facts. Change no other paragraph. ${LETTER_NO_FACTS}` },
  { id: 'letter-spelling', category: 'improve', label: 'Fix spelling & grammar', blurb: 'Typos and grammar only; your wording stays.', engine: 'ai', tier: 'free', mode: 'edit', ops: ['set_paragraph'], needs: ['paragraphs'],
    proIf: a => a.scope === 'whole',
    questions: [
      choice('scope', 'Where should I check?', [{ value: 'paragraph', label: 'One paragraph' }, { value: 'whole', label: 'The whole letter', pro: true }]),
      paragraph('paragraph', 'Which paragraph?', { when: { scope: 'paragraph' } })
    ],
    prompt: (a, labels) => `Fix only spelling mistakes, typos and grammar in ${a.scope === 'whole' ? 'every paragraph' : `paragraph ${a.paragraph} (“${labels.paragraph}”)`} with set_paragraph. Do not reword anything else; keep names, companies, tools and technologies exactly as written. If there is nothing to fix, reply in conversation mode and say so.` },
  { id: 'letter-shorten', category: 'improve', label: 'Shorten my letter', blurb: 'Down to the length recruiters read.', engine: 'ai', tier: 'pro', mode: 'edit', ops: ['set_paragraph', 'remove_paragraph'], needs: ['paragraphs'],
    questions: [choice('words', 'How short?', ['Under 300 words', 'Under 250 words'])],
    prompt: a => `Shorten the letter to ${a.words.toLowerCase()} with set_paragraph (remove_paragraph only for a paragraph that adds nothing). Keep the opening, the strongest proof, the fit and the call to action. ${LETTER_NO_FACTS}` },
  { id: 'letter-tone', category: 'improve', label: 'Change tone', blurb: 'Same facts, a different voice.', engine: 'ai', tier: 'pro', mode: 'edit', ops: ['set_paragraph'], needs: ['paragraphs'],
    questions: [choice('tone', 'Which tone?', ['Formal', 'Warm', 'Confident', 'Enthusiastic'])],
    prompt: a => `Rewrite every paragraph in a ${a.tone.toLowerCase()} tone with set_paragraph. Keep every fact. ${LETTER_NO_FACTS}` },
  { id: 'letter-job', category: 'improve', label: 'Match it to the job', blurb: 'Uses the job post’s words, facts from your resume.', engine: 'ai', tier: 'pro', mode: 'edit', ops: ['set_paragraph'], needs: ['paragraphs', 'job'],
    questions: [],
    prompt: () => `Rework the paragraphs with set_paragraph so they answer what JOB asks for, in its terms, using only facts from RESUME. ${LETTER_NO_FACTS}` },
  { id: 'letter-repeats', category: 'improve', label: 'Cut repeated resume lines', blurb: 'Paragraphs that only restate your bullets, rewritten.', engine: 'ai', tier: 'pro', mode: 'edit', ops: ['set_paragraph'], needs: ['paragraphs'],
    questions: [],
    prompt: () => `Find sentences that only restate resume bullets and rewrite those paragraphs with set_paragraph so they explain what the result meant for the reader instead. If none repeat the resume, reply in conversation mode and say so. ${LETTER_NO_FACTS}` },
  { id: 'letter-address', category: 'details', label: 'Address the letter', blurb: 'Recipient, greeting and sign-off together.', engine: 'local', tier: 'free',
    questions: [typed('name', 'Who is it to? (optional)', { max: 80, optional: true, placeholder: 'Priya Shah' }), typed('title', 'Their title? (optional)', { max: 80, optional: true, placeholder: 'Engineering Manager' }), typed('company', 'Which company?', { max: 80, optional: true, suggestFrom: 'company' })] },
  { id: 'letter-subject', category: 'details', label: 'Add a subject line', blurb: '“Application for …” under the date.', engine: 'local', tier: 'free',
    questions: [typed('subject', 'What should the subject say?', { max: 140, suggestFrom: 'subject' })] },
  { id: 'letter-spacing', category: 'details', label: 'Fix spacing', blurb: 'More room between paragraphs, or less.', engine: 'local', tier: 'free',
    questions: [choice('feel', 'How does the letter feel?', [{ value: 'crowded', label: 'Crowded' }, { value: 'sparse', label: 'Too sparse' }, { value: 'uneven', label: 'Uneven' }])] },
  { id: 'letter-fit', category: 'details', label: 'Fit on one page', blurb: 'Tightens spacing and size, never below 9pt.', engine: 'local', tier: 'free', questions: [] }
])

const CATALOGUES = { resume: RESUME_FEATURES, letter: LETTER_FEATURES }
export const featuresFor = document => CATALOGUES[document === 'letter' ? 'letter' : 'resume']
export const findFeature = (document, id) => featuresFor(document).find(feature => feature.id === id) ?? null
export const isProRun = (feature, answers = {}) => feature.tier === 'pro' || Boolean(feature.proIf?.(answers))
/** A Free account can open the feature (some of its answers may still be Pro, like spelling for everything). */
export const openOnFree = feature => feature.tier === 'free'

// ---- Preconditions ----
const entries = (resume, sections = ENTRY_SECTIONS) => sections.flatMap(section => list(resume?.[section]).map((item, index) => ({ section, index, item })))
const bulletsOf = resume => BULLET_SECTIONS.flatMap(section => list(resume?.[section]).flatMap((item, itemIndex) => list(item?.bullets).map((text, bulletIndex) => ({ section, itemIndex, bulletIndex, text })))).filter(entry => strip(entry.text))
const NEEDS = {
  summary: [ctx => filled(ctx.resumeData?.summary), 'Write a summary first.'],
  experience: [ctx => list(ctx.resumeData?.experience).length > 0, 'Add an experience entry first.'],
  bullets: [ctx => bulletsOf(ctx.resumeData).length > 0, 'Add a bullet to a role or project first.'],
  bulletEntries: [ctx => entries(ctx.resumeData, BULLET_SECTIONS).length > 0, 'Add a role or project first.'],
  projects: [ctx => list(ctx.resumeData?.projects).length > 0, 'Add a project first.'],
  entries: [ctx => entries(ctx.resumeData).length > 0, 'Add an entry first.'],
  skills: [ctx => Object.values(ctx.resumeData?.skills ?? {}).some(filled), 'Add some skills first.'],
  links: [ctx => list(ctx.resumeData?.links).length > 0, 'Your resume has no links yet.'],
  dates: [ctx => entries(ctx.resumeData, ['experience', 'education']).some(({ item }) => filled(item.startDate) || filled(item.endDate)), 'Add dates to an entry first.'],
  current: [ctx => entries(ctx.resumeData, ['experience', 'education']).some(({ item }) => /^(present|current|now|till date|to date|ongoing)$/i.test(strip(item.endDate))), 'No role is marked as current.'],
  job: [ctx => Boolean(ctx.job), 'Analyse a job (or paste the job post) first.'],
  paragraphs: [ctx => list(ctx.letter?.paragraphs).some(item => strip(item.text)), 'Write some of the letter first.']
}
/** { ok, reason } for opening a feature with the document as it is now. */
export function featureAvailability(feature, ctx = {}) {
  for (const need of feature.needs ?? []) {
    const [test, reason] = NEEDS[need] ?? []
    if (test && !test(ctx)) return { ok: false, reason }
  }
  return { ok: true, reason: '' }
}

// ---- Choices for a question (the menu's chips, and what the server accepts) ----
const entryLabel = (section, item, index) => short(itemLabel(section, item)) || `${SECTION_LABELS[section]} entry ${index + 1}`
const selectionBullet = selection => /^(experience|projects|education)\.\d+\.(bullets|details)\.\d+$/.test(String(selection?.path ?? '')) ? selection.path : null
export const paragraphIndexOfPath = (letter, path) => {
  const id = String(path ?? '').match(/^letter\.paragraph\.(.+)$/)?.[1]
  const index = id ? list(letter?.paragraphs).findIndex(item => item.id === id) : -1
  return index >= 0 ? index : null
}
const readPath = (source, path) => String(path).split('.').reduce((current, key) => current?.[/^\d+$/.test(key) ? Number(key) : key], source)

/** The chips a question offers: [{ value, label, disabled?, note? }]. Empty for typed questions. */
export function choicesFor(question, ctx = {}) {
  const resume = ctx.resumeData ?? {}
  if (question.kind === 'entry') {
    return entries(resume, question.sections)
      .filter(({ item }) => !question.withBullets || list(item.bullets).filter(strip).length >= (question.withBullets === true ? 1 : question.withBullets))
      .map(({ section, index, item }) => ({ value: `${section}.${index}`, label: entryLabel(section, item, index) }))
  }
  if (question.kind === 'section') {
    const hidden = ctx.sections?.hidden ?? {}
    return (question.sections ?? CONFIGURABLE_SECTIONS)
      .filter(section => !question.withEntries || list(resume[section]).length >= question.withEntries)
      .map(section => ({ value: section, label: ctx.sections?.titles?.[section] || SECTION_LABELS[section], ...(question.showState && hidden[section] ? { note: 'hidden' } : {}) }))
  }
  if (question.kind === 'bullet') {
    return ['experience', 'projects', 'education'].flatMap(section => list(resume[section]).flatMap((item, itemIndex) => {
      const key = section === 'education' ? 'details' : 'bullets'
      return list(item?.[key]).map((text, bulletIndex) => ({ value: `${section}.${itemIndex}.${key}.${bulletIndex}`, label: short(text, 70) })).filter(option => option.label)
    }))
  }
  if (question.kind === 'paragraph') {
    return list(ctx.letter?.paragraphs).map((item, index) => ({ value: String(index), label: `${index + 1}. ${short(item.text, 60) || '(empty)'}` })).filter((option, index) => strip(ctx.letter.paragraphs[index].text))
  }
  if (question.suggest === 'roles') {
    const roles = [strip(resume.headline).split(/[|·,–-]/)[0], ...list(resume.experience).map(item => strip(item.role))].map(value => strip(value)).filter(value => value && value.length <= 60)
    return [...new Set(roles)].slice(0, 4).map(value => ({ value, label: value }))
  }
  return (question.choices ?? []).map(option => ({ ...option, ...(option.needsSelection && !ctx.selection ? { disabled: true, note: 'Select something first' } : {}) }))
}

/** Questions still to ask, in order, given the answers so far (conditional ones only when their condition holds). */
export const questionsToAsk = (feature, answers = {}) => (feature.questions ?? []).filter(question => !question.when || Object.entries(question.when).every(([key, value]) => answers[key] === value))

/** An answer the selection on the page already gives (a selected bullet, a selected paragraph), or undefined. */
export function answerFromSelection(question, ctx = {}) {
  if (!question.fromSelection) return undefined
  if (question.kind === 'bullet') return selectionBullet(ctx.selection) ?? undefined
  if (question.kind === 'paragraph') { const index = paragraphIndexOfPath(ctx.letter, ctx.selection?.path); return index === null ? undefined : String(index) }
  return undefined
}

export class FeatureAnswerError extends Error {
  constructor(message) { super(message); this.name = 'FeatureAnswerError' }
}

/**
 * Checks every answer against what the question offered (the server never trusts the browser's chips).
 * Returns { answers, labels }: labels carry the human text for entries, bullets and paragraphs the prompt quotes.
 */
export function checkAnswers(feature, raw = {}, ctx = {}) {
  const input = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const answers = {}
  const labels = {}
  for (const question of questionsToAsk(feature, input)) {
    const value = input[question.id]
    const empty = value === undefined || value === null || (typeof value === 'string' && !value.trim())
    if (empty) {
      if (question.optional) continue
      throw new FeatureAnswerError(`Answer “${question.text}” first.`)
    }
    if (typeof value !== 'string') throw new FeatureAnswerError(`The answer to “${question.text}” must be text.`)
    const text = value.trim()
    if (question.kind === 'text') {
      if (text.length > (question.max ?? MAX_ANSWER)) throw new FeatureAnswerError(`The answer to “${question.text}” is too long.`)
      answers[question.id] = text
      continue
    }
    const offered = choicesFor(question, ctx)
    const match = offered.find(option => option.value === text && !option.disabled)
    if (match) { answers[question.id] = text; labels[question.id] = match.label; continue }
    if (question.allowTyped && text.length <= (question.max ?? MAX_ANSWER)) { answers[question.id] = text; labels[question.id] = text; continue }
    throw new FeatureAnswerError(`“${text.slice(0, 40)}” isn’t one of the choices for “${question.text}”.`)
  }
  // Spelling for "the selected element": the selection is the target, and it must be a real part of the resume.
  if (answers.scope === 'selected') {
    const path = String(ctx.selection?.path ?? '')
    const value = path ? readPath(ctx.resumeData ?? {}, path) : undefined
    if (!path || (typeof value !== 'string' && !Array.isArray(value))) throw new FeatureAnswerError('Select a piece of text on the resume first.')
    labels.selection = `${path} (“${short(Array.isArray(value) ? value.join(', ') : value, 80)}”)`
  }
  if (labels.bullet) labels.bullet = strip(readPath(ctx.resumeData ?? {}, answers.bullet))
  if (labels.paragraph) labels.paragraph = short(ctx.letter?.paragraphs?.[Number(answers.paragraph)]?.text, 80)
  if (labels.after) labels.after = short(ctx.letter?.paragraphs?.[Number(answers.after)]?.text, 60)
  labels.jobTitle = ctx.job?.title ?? ''
  return { answers, labels }
}

/**
 * The person's own words in a run's answers: what they typed. The prompt built around them is ours and is never
 * treated as a source of facts (it names tools and verbs as examples).
 */
export const personWords = (feature, answers = {}) => (feature.questions ?? [])
  .filter(question => question.kind === 'text' || question.allowTyped)
  .map(question => answers[question.id]).filter(Boolean)

/** The request the model sees for one feature run. */
export const featureInstruction = (feature, answers, labels) => feature.prompt?.(answers, labels) ?? feature.label

/** Readable "question → answer" lines for the Executed list. */
export function answerLog(feature, answers = {}, ctx = {}) {
  return questionsToAsk(feature, answers).filter(question => answers[question.id] !== undefined && answers[question.id] !== '').map(question => {
    const value = answers[question.id]
    const option = question.kind === 'text' ? null : choicesFor(question, ctx).find(item => item.value === value)
    return { question: question.text, answer: option?.label ?? String(value) }
  })
}

// Local checks (shared/resumeLint.js, shared/letterLint.js) that a feature in the menu takes care of.
export const FINDING_FEATURES = Object.freeze({
  'weak-openers': 'weak-openers', 'long-bullets': 'bullets-shorten', quantify: 'quantify', summary: 'summary-write',
  'duplicate-skills': 'skills-dedupe', 'dates-format': 'dates', 'dates-present': 'present', punctuation: 'punctuation', 'one-page': 'fit-page'
})
/** Feature id for one local finding (ids like "tense-0" and "empty-2" carry an index). */
export const featureForFinding = id => FINDING_FEATURES[id] ?? (/^tense-/.test(id) ? 'tense' : /^empty-/.test(id) ? 'bullets-write' : null)
