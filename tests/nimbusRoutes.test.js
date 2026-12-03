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
  assert.equal((await call('free', { feature: 'one-page' })).events[0].code, 'unknown_feature', 'tools without AI never reach the server')
  assert.equal((await call('free', { feature: 'summary', answers: { role: 'Developer', length: '9 lines' } })).events[0].code, 'invalid_answer')
  assert.equal((await call('free', { feature: 'improve-bullets', answers: { scope: 'entry', entry: 'experience.7' } })).events[0].code, 'invalid_answer')
  assert.equal((await call('free', { feature: 'add-notes' })).events[0].code, 'invalid_answer', 'a required question was skipped')
  assert.equal(await usedOn('free'), 0)

  // Pro tools (and Pro answers, like improving the whole resume) need Pro.
  assert.equal((await call('free', { feature: 'one-page-cut' })).status, 403)
  assert.equal((await call('free', { feature: 'improve-bullets', answers: { scope: 'whole' } })).status, 403)

  // A result counts one AI edit, streams its task id first, and arrives as suggestions: nothing is applied unseen.
  const improve = { feature: 'improve-bullets', answers: { scope: 'entry', entry: 'experience.0' } }
  const improved = await call('free', improve)
  assert.equal(improved.status, 200)
  assert.equal(improved.events[0].type, 'task')
  assert.ok(!improved.events.some(event => event.type === 'step'))
  const suggestion = improved.events.find(event => event.type === 'items').items[0]
  assert.equal(suggestion.operations[0].type, 'set_bullet')
  assert.equal(suggestion.changes[0].before, resumeData.experience[0].bullets[0])
  assert.deepEqual(improved.done.usage, { used: 1, limit: AI_EDITS_PER_RESUME.free })
  assert.equal(improved.done.counted, true)

  // A question doesn't count; answering it does, once, and only the stored question can be answered.
  const asked = await call('free', { feature: 'add-notes', answers: { notes: 'Mentored interns mock:question' } })
  assert.ok(asked.events.some(event => event.type === 'question'))
  assert.equal(asked.done.counted, false)
  const taskId = asked.events[0].taskId
  assert.equal((await call('other', { taskId, followUp: { kind: 'answer', answer: 'Two interns' } })).status, 410, 'tasks belong to their owner')
  const answered = await call('free', { taskId, followUp: { kind: 'answer', answer: 'Two interns' } })
  assert.equal(answered.events.find(event => event.type === 'items').items[0].operations[0].type, 'append_bullets')
  assert.equal(answered.done.usage.used, 2)
  assert.equal((await call('free', { taskId, followUp: { kind: 'item', itemId: 'nope' } })).status, 400)

  // Find my results: questions first, then each answer comes back as a change to accept.
  assert.equal((await call('free', { feature: 'find-results', answers: { entry: 'experience.0' } })).status, 403)

  // A Pro suggestion list counts once.
  const cut = await call('pro', { feature: 'one-page-cut' })
  assert.ok(cut.events.find(event => event.type === 'items').items.every(item => item.operations?.length), 'cuts must be ready to preview and apply')
  assert.equal(cut.done.usage.used, 1)
  assert.equal(await usedOn('pro'), 1)

  const interview = await call('pro', { feature: 'find-results', answers: { entry: 'experience.0' } })
  const question = interview.events.find(event => event.type === 'items')?.items[0]
  assert.ok(question, 'the interview asks something')
  {
    assert.ok(question.question.text)
    const reply = await call('pro', { taskId: interview.events[0].taskId, followUp: { kind: 'item', itemId: question.id, answer: 'About 40 people' } })
    const change = reply.events.find(event => event.type === 'items').items[0]
    assert.deepEqual(change.operations[0].values, ['About 40 people'])
    assert.equal(change.changes[0].after, 'About 40 people')
  }

  // Letters use the same mechanics and share the resume's count.
  const written = await call('pro', { feature: 'letter-write', answers: { tone: 'Warm' } }, { document: 'letter' })
  assert.equal(written.done.usage.used, 3, 'the interview counted once, its answer not again')
  assert.equal((await call('free', { feature: 'letter-write', answers: { tone: 'Warm' } }, { document: 'letter' })).status, 403)

  // An unsaved resume can't be counted, and the allowance runs out at the plan's limit.
  assert.equal((await call('capped', { feature: 'improve-bullets', answers: { scope: 'entry', entry: 'experience.0' }, resumeId: 'resume-not-saved-00000' })).events[0].code, 'not_saved')
  for (let index = 0; index < AI_EDITS_PER_RESUME.free; index += 1) assert.equal((await call('capped', { feature: 'improve-bullets', answers: { scope: 'entry', entry: 'experience.0' }, resumeId: OTHER })).status, 200)
  const out = await call('capped', { feature: 'improve-bullets', answers: { scope: 'entry', entry: 'experience.0' }, resumeId: OTHER })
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
