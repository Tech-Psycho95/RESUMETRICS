// NIMBUS works from its feature menu (docs/nimbus-features-plan.md): the route refuses free instructions, checks
// answers, gates Pro features, counts AI edits per resume (giving failed runs back) and continues tasks it started.
process.env.RESUMETRICS_AI_PROVIDER = 'mock'
process.env.RESUMETRICS_AI_DEFAULT_MODEL = 'mock'
const assert = (await import('node:assert/strict')).default
const express = (await import('express')).default
const { createNimbusRouter } = await import('../server/routes/nimbus.routes.js')
const { createMemoryNimbusUsageStore } = await import('../server/db/nimbusUsageStore.js')
const { AI_EDITS_PER_RESUME } = await import('../shared/plans.js')

const plans = { pro: { tier: 'pro', status: 'active', term: 'lifetime' }, free: null, capped: null }
const RESUME = 'resume-0000000000000001'
const OTHER = 'resume-0000000000000002'
const usage = createMemoryNimbusUsageStore({ savedResumes: new Set([RESUME, OTHER]) })
const app = express()
app.set('env', 'test')
app.use(express.json())
app.use((request, _response, next) => { request.firebaseUser = { uid: request.get('x-user') }; next() })
app.use('/api/nimbus', createNimbusRouter({ users: { getPlan: async uid => plans[uid] ?? null }, usage, freePerDay: () => 50 }))
const server = await new Promise(resolve => { const listening = app.listen(0, '127.0.0.1', () => resolve(listening)) })
const base = `http://127.0.0.1:${server.address().port}/api/nimbus`
const resumeData = { fullName: 'Asha Rao', summary: 'Developer who builds dashboards for support teams.', experience: [{ role: 'Developer', company: 'Acme', bullets: ['Built the dashboard', 'Wrote tests', 'Fixed bugs'] }] }
const letter = { paragraphs: [{ kind: 'opening', text: 'I would love to join Northwind as a developer.' }], recipient: {} }
const call = async (user, body, { document = 'resume' } = {}) => {
  const context = { resumeData, ...(document === 'letter' ? { document, letter } : {}) }
  const response = await fetch(`${base}/turn`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-user': user }, body: JSON.stringify({ context, resumeId: RESUME, ...body }) })
  const text = await response.text()
  const events = response.headers.get('content-type')?.includes('json') && !text.includes('\n') ? [JSON.parse(text)] : text.trim().split('\n').map(line => JSON.parse(line))
  return { status: response.status, events, done: events.at(-1) }
}
const usedOn = async (user, resumeId = RESUME) => (await (await fetch(`${base}/usage?resumeId=${resumeId}`, { headers: { 'x-user': user } })).json()).used

try {
  // Free instructions are gone; unknown features and bad answers are refused before any AI call.
  assert.equal((await call('free', { instruction: 'make it better' })).events[0].code, 'menu_only')
  assert.equal((await call('free', { feature: 'hack' })).events[0].code, 'unknown_feature')
  assert.equal((await call('free', { feature: 'spacing', answers: { feel: 'crowded' } })).events[0].code, 'unknown_feature', 'Instant features never reach the server')
  assert.equal((await call('free', { feature: 'summary-shorten', answers: { length: '9 lines' } })).events[0].code, 'invalid_answer')
  assert.equal((await call('free', { feature: 'bullets-order', answers: { entry: 'experience.7' } })).events[0].code, 'invalid_answer')
  assert.equal((await call('free', { feature: 'bullets-write', answers: { entry: 'experience.0' } })).events[0].code, 'invalid_answer', 'a required question was skipped')
  assert.equal(await usedOn('free'), 0)

  // Pro features (and Pro answers, like spelling for the whole resume) need Pro.
  assert.equal((await call('free', { feature: 'review' })).status, 403)
  assert.equal((await call('free', { feature: 'spelling', answers: { scope: 'whole' } })).status, 403)

  // A result counts one AI edit and streams its task id first.
  const ordered = await call('free', { feature: 'bullets-order', answers: { entry: 'experience.0' } })
  assert.equal(ordered.status, 200)
  assert.equal(ordered.events[0].type, 'task')
  assert.ok(ordered.events.some(event => event.type === 'step' && event.operations[0].type === 'replace_bullets'))
  assert.deepEqual(ordered.done.usage, { used: 1, limit: AI_EDITS_PER_RESUME.free })
  assert.equal(ordered.done.counted, true)

  // An answer outside the feature's operations is rejected, repaired, then given back (nothing counted).
  const refused = await call('free', { feature: 'headline-write', answers: { role: 'Developer', style: 'Title only' } })
  assert.equal(refused.status, 200)
  assert.equal(refused.done.counted, false)
  assert.equal(refused.done.usage.used, 1)
  assert.equal(await usedOn('free'), 1)

  // A question doesn't count; answering it does, once, and only the stored question can be answered.
  const asked = await call('free', { feature: 'bullet-add', answers: { entry: 'experience.0', notes: 'Mentored interns mock:question' } })
  assert.ok(asked.events.some(event => event.type === 'question'))
  assert.equal(asked.done.counted, false)
  const taskId = asked.events[0].taskId
  assert.equal((await call('other', { taskId, followUp: { kind: 'answer', answer: 'Two interns' } })).status, 410, 'tasks belong to their owner')
  const answered = await call('free', { taskId, followUp: { kind: 'answer', answer: 'Two interns' } })
  assert.ok(answered.events.some(event => event.type === 'step' && event.operations[0].type === 'append_bullets'))
  assert.equal(answered.done.usage.used, 2)
  assert.equal((await call('free', { taskId, followUp: { kind: 'item', itemId: 'nope' } })).status, 400)

  // A Pro suggestion list counts once; carrying out one of its suggestions is part of the same task.
  const reviewed = await call('pro', { feature: 'review' })
  const items = reviewed.events.find(event => event.type === 'items').items
  assert.equal(reviewed.done.usage.used, 1)
  const deferred = items.find(item => item.instruction)
  const carried = await call('pro', { taskId: reviewed.events[0].taskId, followUp: { kind: 'item', itemId: deferred.id } })
  assert.equal(carried.status, 200)
  assert.equal(carried.done.usage, undefined, 'a follow-up of a counted task takes no edit')
  assert.equal(await usedOn('pro'), 1)

  // Letters use the same mechanics and share the resume's count.
  const written = await call('pro', { feature: 'letter-write', answers: { lead: 'My experience', tone: 'Warm' } }, { document: 'letter' })
  assert.equal(written.done.usage.used, 2)
  assert.equal((await call('free', { feature: 'letter-write', answers: { lead: 'My experience', tone: 'Warm' } }, { document: 'letter' })).status, 403)

  // An unsaved resume can't be counted, and the allowance runs out at the plan's limit.
  assert.equal((await call('capped', { feature: 'bullets-order', answers: { entry: 'experience.0' }, resumeId: 'resume-not-saved-00000' })).events[0].code, 'not_saved')
  for (let index = 0; index < AI_EDITS_PER_RESUME.free; index += 1) assert.equal((await call('capped', { feature: 'bullets-order', answers: { entry: 'experience.0' }, resumeId: OTHER })).status, 200)
  const out = await call('capped', { feature: 'bullets-order', answers: { entry: 'experience.0' }, resumeId: OTHER })
  assert.equal(out.status, 429)
  assert.equal(out.events[0].code, 'ai_edits_used')
  assert.equal(await usedOn('capped', OTHER), AI_EDITS_PER_RESUME.free)
  const list = await (await fetch(`${base}/usage`, { headers: { 'x-user': 'capped' } })).json()
  assert.deepEqual(list.resumes, [{ resumeId: OTHER, used: AI_EDITS_PER_RESUME.free }])
  assert.equal(list.limit, AI_EDITS_PER_RESUME.free)
  console.log('nimbusRoutes: all checks passed')
} finally {
  server.close()
}
