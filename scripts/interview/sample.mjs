// Writes real mock-interview question sets to read and judge (docs/interview-and-features-plan.md, phase B1).
//   node scripts/interview/sample.mjs                      five made-up careers → docs/interview-question-samples.md
//   node scripts/interview/sample.mjs --resume cv.txt --job post.txt [--title "…"] [--company "…"]
//        [--round hr|manager|role|mixed] [--length quick|full] [--toughness friendly|neutral|tough]
//        your own resume as plain text → interview-my-questions.md (not for committing)
// Uses the AI key in server/.env.local. The free tier allows only a few sets a day, so this waits on its limits.
import { readFileSync, writeFileSync } from 'node:fs'

// The larger model for questions. Gemini's free tier is switched off here: it may keep what it is sent.
process.env.RESUMETRICS_AI_MODEL_INTERVIEW ||= 'openai/gpt-oss-120b'
process.env.RESUMETRICS_AI_FALLBACK_MODELS ||= 'openai/gpt-oss-20b'
process.env.RESUMETRICS_GEMINI_API_KEY = ''

const { runStructuredTask } = await import('../../server/ai/runTask.js')
const { designInterview, followUpQuestion } = await import('../../server/interview/questionEngine.js')
const { CASES } = await import('./cases.js')

const args = process.argv.slice(2)
const option = name => { const index = args.indexOf(`--${name}`); return index >= 0 ? args[index + 1] : '' }
const models = new Set()
const sleep = seconds => new Promise(resolve => setTimeout(resolve, seconds * 1000))

// Wait out the per-minute limit rather than failing the set.
async function patiently(task) {
  for (let tries = 1; ; tries += 1) {
    try {
      const result = await runStructuredTask(task)
      models.add(result.model)
      return result
    } catch (error) {
      if (error?.name !== 'AIBusyError' || error.reason === 'daily' || tries >= 12) throw error
      const wait = Math.min(90, (error.retryAfterSeconds ?? 30) + 3)
      console.log(`    waiting ${wait}s for the AI limit`)
      await sleep(wait)
    }
  }
}

function setMarkdown(heading, set) {
  const rows = set.questions.map((item, index) => `**${index + 1}. ${item.question}**\n\n- Kind: ${item.kind} · difficulty ${item.difficulty} of 5\n- Built on: ${item.basedOn.map(line => `“${line}”`).join(', ')}\n- Testing: ${item.testing}\n- Why an interviewer asks it: ${item.whyAsk}\n- A strong answer: ${item.strongAnswer}\n`)
  const missing = Object.entries(set.missing).map(([kind, count]) => `${count} ${kind}`).join(', ')
  return `## ${heading}

${set.roundLabel} round, ${set.length}, ${set.toughness}. Interviewer: ${set.study.interviewer}. Industry: ${set.study.industry}.

What this employer worries about: ${set.study.concerns.join('; ')}.
${set.timeline.length ? `\nDate oddities found by code: ${set.timeline.join(' ')}\n` : ''}
${rows.join('\n')}
${missing ? `Not filled, because nothing good enough survived: ${missing}.\n` : ''}
<details><summary>${set.rejected.length} drafted questions were thrown out</summary>

${set.rejected.map(item => `- ${item.question} *(${item.by === 'rules' ? 'rule' : 'panel'}: ${item.reason})*`).join('\n')}

</details>
`
}

async function design(input) {
  return designInterview({ ...input, run: patiently, onStage: stage => console.log(`    ${stage}`) })
}

const own = option('resume')
if (own) {
  const jobText = readFileSync(option('job'), 'utf8')
  const set = await design({ resume: readFileSync(own, 'utf8'), jobText, jobTitle: option('title'), company: option('company'), round: option('round') || 'mixed', length: option('length') || 'quick', toughness: option('toughness') || 'neutral' })
  writeFileSync('interview-my-questions.md', `# Your mock interview questions\n\n${setMarkdown('This session', set)}`)
  console.log('Written to interview-my-questions.md')
} else {
  const only = option('only')
  const sections = []
  const header = () => `# Mock interview: sample question sets

Real output of the question engine on made-up candidates, ${new Date().toISOString().slice(0, 10)}. Models used: ${[...models].join(', ')}.
Read each set as if you were the candidate. Note any question a real interviewer in that field would not ask.
`
  const save = () => writeFileSync('docs/interview-question-samples.md', `${header()}\n${sections.join('\n')}`)
  let first = null
  for (const item of CASES.filter(entry => !only || entry.id === only)) {
    console.log(item.id)
    try {
      const input = { resume: item.resume, jobText: item.jobText, jobTitle: item.title, company: item.company, round: 'mixed', length: 'quick', toughness: 'neutral' }
      const set = await design({ ...input, seed: 11 })
      let follow = ''
      const probed = set.questions.find(question => ['claim', 'ownership', 'tradeoff', 'behaviour'].includes(question.kind))
      if (probed) {
        const next = await followUpQuestion({ question: probed.question, answer: item.vagueAnswer, resume: item.resume, jobText: item.jobText, run: patiently })
        follow = `**Follow-up test.** To “${probed.question}” the candidate answers: “${item.vagueAnswer}”\n\nThe interviewer then says: ${next ? `**${next}**` : '(no follow-up)'}\n`
      }
      sections.push(`${setMarkdown(item.who, set)}\n${follow}`)
      save()
      first ??= { item, input, set }
    } catch (error) {
      console.log(`    failed: ${error.message}`)
      sections.push(`## ${item.who}\n\nThis set could not be made: ${error.message}\n`)
      save()
    }
  }
  // The same person again: a second session must not repeat the first.
  if (first && !only) {
    console.log(`${first.item.id}, second session`)
    try {
      const again = await design({ ...first.input, toughness: 'tough', history: first.set.questions.map(question => question.question), seed: 29 })
      sections.push(setMarkdown(`${first.item.who}, a second session (tough), told not to repeat the first`, again))
    } catch (error) {
      sections.push(`## Second session\n\nThis set could not be made: ${error.message}\n`)
    }
    save()
  }
  console.log('Written to docs/interview-question-samples.md')
}
