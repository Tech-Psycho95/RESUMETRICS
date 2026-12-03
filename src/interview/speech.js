// How Nimbus "says" a line: word by word, with a longer breath after punctuation. Pure, so Node tests cover it.

const WORD_MS = 120

/** [{ end, wait, weight }]: show text up to `end`, after `wait` ms, with a click weighted by the word's length. */
export function speechSteps(text) {
  const steps = []
  let pause = 0
  for (const match of String(text ?? '').matchAll(/\S+\s*/g)) {
    const word = match[0].trim()
    steps.push({
      end: match.index + match[0].trimEnd().length,
      wait: WORD_MS + pause + Math.min(60, word.length * 5),
      weight: Math.min(1, word.length / 10)
    })
    pause = /[.?!]["'”’)]?$/.test(word) ? 320 : /[,:]$/.test(word) ? 160 : 0
  }
  return steps
}
