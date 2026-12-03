// Offline stand-in for the AI provider: RESUMETRICS_AI_PROVIDER=mock (CI, end-to-end tests, working without a key).
// It recognises each task by its system prompt and answers from the request alone, reordering or reusing facts that
// are already there, so the real validators (operation schemas, fact guard, letter checks) still judge every answer.
// Never use it in production: the answers are canned.
import { extractResumeDataFallback } from '../services/resumeFallback.js'
import { knownSkillsIn } from '../../shared/roleAnalysis.js'
import { BRAND } from '../../shared/brand.js'

const SKILL_CATEGORIES = ['languages', 'frameworks', 'tools', 'databases', 'softSkills', 'other']

// The prompt builders write each data block as `LABEL:` followed by one line of JSON.
function jsonAfter(prompt, label) {
  const match = String(prompt).match(new RegExp(`${label}:\\s*\\n?(\\{.*\\})[ \\t]*(?:\\n|$)`))
  try { return match ? JSON.parse(match[1]) : null } catch { return null }
}
const requestOf = prompt => String(prompt).match(/USER REQUEST:\s*\n([^\n]*)/)?.[1]?.trim() ?? ''

// Tests can force a NIMBUS mode by starting the request with "mock:question", "mock:conversation" or "mock:refuse".
function forcedMode(prompt) {
  const mode = requestOf(prompt).match(/^mock:(question|conversation|refuse)\b/i)?.[1]?.toLowerCase()
  if (mode === 'question') return { mode, message: 'Mock NIMBUS needs one detail.', question: { text: 'Which part should I work on first?', quickReplies: ['Experience', 'Summary'] } }
  return mode ? { mode, message: `Mock NIMBUS ${mode} reply.` } : null
}

// PLAN-034 forced turns: "mock:suggest", "mock:remove", "mock:layout" and "mock:multi" exercise lists, removals, spacing and steps.
function forcedResumeTurn(prompt, resume, itemIndex) {
  const kind = requestOf(prompt).match(/^mock:(suggest|remove|layout|multi)\b/i)?.[1]?.toLowerCase()
  if (!kind) return null
  if (kind === 'layout') return { mode: 'edit', message: 'Mock NIMBUS gave the page more room.', steps: [{ title: 'Give the page more room', operations: [{ type: 'set_layout', density: 'spacious' }] }] }
  if (itemIndex < 0) return null
  const bullets = resume.experience[itemIndex].bullets
  const reorder = { type: 'replace_bullets', section: 'experience', itemIndex, values: [bullets.at(-1), ...bullets.slice(0, -1)] }
  if (kind === 'remove') return {
    mode: 'suggest',
    message: 'Mock NIMBUS found two things you could drop.',
    items: [
      { title: 'Remove your last bullet', why: 'Mock: it repeats the others.', kind: 'remove', impact: 'medium', target: 'experience', operations: [{ type: 'remove_bullet', section: 'experience', itemIndex, bulletIndex: bullets.length - 1, expect: bullets.at(-1) }] },
      { title: 'Shorten your first bullet', why: 'Mock: keep the key part.', kind: 'trim', impact: 'low', target: 'experience', operations: [{ type: 'set_bullet', section: 'experience', itemIndex, bulletIndex: 0, expect: bullets[0], value: bullets[0].split(/\s+/).slice(0, 6).join(' ') }] }
    ]
  }
  if (kind === 'multi') return {
    mode: 'edit',
    message: 'Mock NIMBUS did all three.',
    steps: [
      { title: 'Reorder your bullets', operations: [reorder] },
      { title: 'Tighten the spacing', operations: [{ type: 'set_layout', density: 'compact' }] },
      { title: 'Rename Experience', operations: [{ type: 'rename_section', section: 'experience', title: 'Work history' }] }
    ]
  }
  return {
    mode: 'suggest',
    message: 'Mock NIMBUS has three changes for you.',
    items: [
      { title: 'Lead with your last bullet', why: 'Mock: it is the strongest.', kind: 'reorder', impact: 'high', target: 'experience', operations: [reorder] },
      { title: 'Deepen your summary', why: 'Mock: it is short.', kind: 'rewrite', impact: 'medium', target: 'summary', instruction: 'Deepen my summary using my experience.' },
      { title: 'Add a number to your first bullet', why: 'Mock: results need numbers.', kind: 'rewrite', impact: 'medium', target: 'experience', question: { text: 'How many people did your first bullet’s work reach?', quickReplies: ['Under 100', '100–1,000'] } }
    ]
  }
}

// Menu features (shared/nimbusFeatures.js): the system prompt names the feature. "mock:question" anywhere in the
// person's answers makes NIMBUS ask first; the answer to it ("My answer: …") then gets the feature's normal result.
function featureTurn(featureId, prompt, resume, itemIndex) {
  const request = String(prompt).match(/USER REQUEST:\s*\n([\s\S]*?)\nSELECTION:/)?.[1] ?? ''
  if (/mock:question/.test(request) && !/My answer:/.test(request)) return { mode: 'question', message: 'Mock NIMBUS needs one detail.', question: { text: 'What was the result?', quickReplies: ['Faster', 'Cheaper'] } }
  if (featureId === 'summary') {
    const first = resume?.experience?.[0] ?? {}
    return { mode: 'edit', message: 'Mock NIMBUS wrote your summary.', steps: [{ title: 'Write your summary', operations: [{ type: 'set_field', target: 'summary', value: [first.role && first.company ? `${first.role} at ${first.company}` : first.role, first.bullets?.[0]].filter(Boolean).join('. ') || 'Developer' }] }] }
  }
  // Improving the whole resume: asks something first, so a suggestion's question and its answer can be exercised.
  if (featureId === 'improve-bullets' && /Go through every/.test(request)) {
    const first = resume?.experience?.[0]?.bullets?.[0]
    const answer = request.match(/My answer: (.+?)\.? (?:Make that change|$)/m)?.[1]
    if (answer) return { mode: 'edit', message: 'Mock NIMBUS used your answer.', steps: [{ title: 'Rewrite a bullet', operations: [{ type: 'set_bullet', section: 'experience', itemIndex: 0, bulletIndex: 0, expect: first, value: answer }] }] }
    return { mode: 'suggest', message: 'Mock NIMBUS has a question.', items: [{ title: 'How many people?', why: 'Mock.', kind: 'info', impact: 'high', question: { text: 'How many people did this reach?', quickReplies: ['Under 100', 'I don’t know'] } }] }
  }
  if (featureId === 'fix-english' || featureId === 'results-first') {
    const bullet = resume?.experience?.[0]?.bullets?.[0]
    if (bullet) return { mode: 'suggest', message: 'Mock NIMBUS tidied one line.', items: [{ title: 'No full stop', why: 'Mock.', kind: 'rewrite', impact: 'low', operations: [{ type: 'set_bullet', section: 'experience', itemIndex: 0, bulletIndex: 0, expect: bullet, value: bullet.endsWith('.') ? bullet : bullet + '.' }] }] }
  }
  if (featureId === 'strongest-first') {
    const bullets = resume?.experience?.[0]?.bullets ?? []
    if (bullets.length > 1) return { mode: 'suggest', message: 'Mock NIMBUS has a better order.', items: [{ title: 'Lead with the last bullet', why: 'Mock.', kind: 'reorder', impact: 'medium', operations: [{ type: 'replace_bullets', section: 'experience', itemIndex: 0, values: [bullets.at(-1), ...bullets.slice(0, -1)] }] }] }
  }
  if (featureId === 'headline') return { mode: 'edit', message: 'Mock NIMBUS wrote a headline.', steps: [{ title: 'Write the headline', operations: [{ type: 'set_field', target: 'headline', value: resume?.experience?.[0]?.role || 'Professional' }] }] }
  if (featureId === 'add-notes') {
    const note = (request.match(/Notes: ([^\n]+)/)?.[1] ?? 'Shipped it').replace(/mock:question/g, '').trim()
    return { mode: 'edit', message: 'Mock NIMBUS added a bullet.', steps: [{ title: 'Add a bullet', operations: [{ type: 'append_bullets', section: 'experience', itemIndex: 0, values: [note] }] }] }
  }
  if (featureId === 'improve-bullets') {
    const bullet = resume?.experience?.[0]?.bullets?.[0]
    if (bullet) return { mode: 'suggest', message: 'Mock NIMBUS found one bullet to tidy.', items: [{ title: 'No full stop', why: 'Mock.', kind: 'rewrite', impact: 'low', operations: [{ type: 'set_bullet', section: 'experience', itemIndex: 0, bulletIndex: 0, expect: bullet, value: `${bullet.replace(/\.$/, '')}.` }] }] }
  }
  if (featureId === 'one-page-cut') return forcedResumeTurn('USER REQUEST:\nmock:remove', resume, itemIndex)
  return null
}

function nimbusTurn(prompt, system = '') {
  const forced = forcedMode(prompt)
  if (forced) return forced
  const resume = jsonAfter(prompt, 'RESUME')
  const itemIndex = (resume?.experience ?? []).findIndex(item => (item?.bullets ?? []).length >= 2)
  const featureId = String(system).match(/\nFEATURE: ([\w-]+)\./)?.[1]
  const planned = (featureId && featureTurn(featureId, prompt, resume, itemIndex)) || forcedResumeTurn(prompt, resume, itemIndex)
  if (planned) return planned
  if (itemIndex < 0) return { mode: 'question', message: 'Mock NIMBUS needs a little more to work with.', question: { text: 'Add a role with two bullets, then ask again.' } }
  const bullets = resume.experience[itemIndex].bullets
  return {
    mode: 'edit',
    message: 'Mock NIMBUS moved your last bullet to the top.',
    steps: [{ title: 'Reorder your bullets', operations: [{ type: 'replace_bullets', section: 'experience', itemIndex, values: [bullets.at(-1), ...bullets.slice(0, -1)] }] }]
  }
}

function letterTurn(prompt) {
  return forcedMode(prompt) ?? {
    mode: 'edit',
    message: 'Mock NIMBUS set a greeting and a sign-off.',
    steps: [{ title: 'Set greeting and sign-off', operations: [
      { type: 'set_letter_field', target: 'salutation', value: 'Dear Hiring Manager,' },
      { type: 'set_letter_field', target: 'signoff', value: 'Kind regards,' }
    ] }]
  }
}

function jobFixes(prompt) {
  const keywords = jsonAfter(prompt, 'KEYWORDS') ?? {}
  const skills = jsonAfter(prompt, 'RESUME')?.skills ?? {}
  const fixes = (keywords.missing ?? []).slice(0, 3).map(term => ({ title: `Add “${term}” if you have used it`, why: `The job asks for ${term}.`, kind: 'add' }))
  const category = SKILL_CATEGORIES.find(name => Array.isArray(skills[name]) && skills[name].length >= 2)
  if (category) fixes.unshift({ title: 'Lead with your most relevant skills', why: 'Puts a different skill first in an existing list.', kind: 'change', operations: [{ type: 'replace_skills', category, values: [...skills[category]].reverse() }] })
  for (const title of ['Add measurable results', 'Link to your portfolio']) if (fixes.length < 2) fixes.push({ title, why: 'Mock suggestion.', kind: 'add' })
  return { fixes }
}

function jobParse(prompt) {
  const text = String(prompt).replace(/^JOB DESCRIPTION:\s*/, '')
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  return {
    title: (lines[0] ?? 'Role').slice(0, 120), company: '', seniority: 'unknown',
    mustHave: knownSkillsIn(text).slice(0, 12), niceToHave: [], yearsExperience: null, education: null,
    keywords: [], responsibilities: lines.slice(1, 4).map(line => line.slice(0, 160)), softSkills: []
  }
}

function resumeExtraction(prompt) {
  const text = String(prompt).match(/\n---\n([\s\S]*)\n---\s*$/)?.[1] ?? String(prompt)
  return { ...extractResumeDataFallback(text), confidenceNotes: ['Read by the offline mock AI provider (RESUMETRICS_AI_PROVIDER=mock).'] }
}

const TASKS = [
  [new RegExp(`^You are NIMBUS, the (writing )?assistant inside the ${BRAND.name} resume editor`), nimbusTurn],
  [new RegExp(`^You are NIMBUS, the writing assistant inside the ${BRAND.name} cover letter editor`), letterTurn],
  [/^You tailor a resume to one job/, jobFixes],
  [/^You read job descriptions/, jobParse],
  [/^You are a precise resume parser/, resumeExtraction]
]

/** Same shape as the provider SDK's chat.completions.create result, including token usage. */
function complete(request) {
  const messages = Array.isArray(request?.messages) ? request.messages : []
  const system = String(messages.find(message => message.role === 'system')?.content ?? '')
  // The first user message is the task; later ones are repair notes added after a rejected answer.
  const prompt = String(messages.find(message => message.role === 'user')?.content ?? '')
  const handler = TASKS.find(([pattern]) => pattern.test(system))?.[1]
  const content = handler ? JSON.stringify(handler(prompt, system)) : 'OK'
  const promptTokens = Math.ceil(messages.reduce((sum, message) => sum + String(message?.content ?? '').length, 0) / 4)
  const completionTokens = Math.ceil(content.length / 4)
  return {
    id: `mock-${Date.now()}`,
    model: 'mock',
    choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content } }],
    usage: { prompt_tokens: promptTokens, completion_tokens: completionTokens, total_tokens: promptTokens + completionTokens }
  }
}

export function createMockClient() {
  return { chat: { completions: { create: async request => complete(request) } } }
}
