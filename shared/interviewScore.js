// How a mock-interview answer is scored (docs/interview-and-features-plan.md): five criteria of 0 to 2, added up by
// code into a score out of 10. Four are judged by the model, which must quote the words it judged; delivery is
// measured here. Accent and second-language grammar are never part of it. Pure.

export const CRITERIA = Object.freeze([
  { id: 'relevance', label: 'Answers the question', judged: 'model', practise: 'Answer the question asked in your first sentence, then add detail.' },
  { id: 'example', label: 'Real example', judged: 'model', practise: 'Pick one real occasion: what happened, when, and what you did.' },
  { id: 'structure', label: 'Structure', judged: 'model', practise: 'Say the situation, then what you did, then how it turned out.' },
  { id: 'fit', label: 'Fits this job', judged: 'model', practise: 'End by saying why it matters for this role.' },
  { id: 'delivery', label: 'Delivery', judged: 'code', practise: 'Aim for one to two minutes: enough detail, no filler.' }
])

const FILLERS = /\b(?:um+|uh+|erm+|basically|you know|i mean|sort of|kind of|and all|and stuff|etcetera)\b/gi

/** Delivery of a typed or spoken answer: { score 0–2, note, words, fillers }. */
export function deliveryOf(answer) {
  const text = String(answer ?? '').trim()
  const words = text ? text.split(/\s+/).length : 0
  const fillers = text.match(FILLERS)?.length ?? 0
  let score = words < 25 ? 0 : words < 50 ? 1 : words <= 260 ? 2 : 1
  let note = words < 25 ? `Only ${words} words: too short to show anything.` : words < 50 ? `${words} words: a little thin.` : words <= 260 ? `${words} words: a good length.` : `${words} words: long enough to lose a listener.`
  if (words && fillers / words > 0.06) {
    score = Math.max(0, score - 1)
    note += ` ${fillers} filler words.`
  }
  return { score, note, words, fillers }
}

const squash = value => String(value ?? '').toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\p{L}\p{N}%' ]+/gu, ' ').replace(/\s+/g, ' ').trim()
/** True when the quoted words really are in the answer; "…" may join two stretches of it. */
export const quoted = (answer, quote) => {
  const parts = String(quote ?? '').split(/\.{3}|…/).map(squash).filter(Boolean)
  return parts.length > 0 && parts.every(part => part.length > 3 && squash(answer).includes(part))
}

const round1 = value => Math.round(value * 10) / 10

/** The session's report, worked out from the scored answers. turns: [{ question, kind, result }]. */
export function reportFor(turns = []) {
  const scored = turns.filter(turn => turn.result?.scored)
  if (!scored.length) return { answered: turns.length, scored: 0, average: null, criteria: [], best: null, weakest: null, practise: [] }
  const average = round1(scored.reduce((sum, turn) => sum + turn.result.total, 0) / scored.length)
  const criteria = CRITERIA.map(criterion => ({ id: criterion.id, label: criterion.label, average: round1(scored.reduce((sum, turn) => sum + (turn.result.scores[criterion.id]?.score ?? 0), 0) / scored.length), practise: criterion.practise }))
  const byScore = [...scored].sort((a, b) => b.result.total - a.result.total)
  const pick = turn => ({ question: turn.question, total: turn.result.total, improve: turn.result.improve })
  return {
    answered: turns.length, scored: scored.length, average, criteria,
    best: pick(byScore[0]),
    weakest: scored.length > 1 ? pick(byScore.at(-1)) : null,
    practise: [...criteria].sort((a, b) => a.average - b.average).filter(item => item.average < 1.8).slice(0, 3).map(item => ({ label: item.label, advice: item.practise }))
  }
}
