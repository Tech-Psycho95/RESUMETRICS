// Wording that reads as written by a machine or lifted from a template. The word list follows
// mzupan/tech-resume (scripts/lint.py, MIT) and srbhr/Resume-Matcher (AI phrase list, Apache-2.0); see
// THIRD_PARTY_NOTICES.md. Words the person's field uses in a technical sense are left alone.

// [what to look for, plain replacement or null when only the person can say what they meant]
const PHRASES = [
  [/\bspearhead(ed|ing)\b/i, { ed: 'led', ing: 'leading' }],
  [/\bleverag(ed|ing)\b/i, { ed: 'used', ing: 'using' }],
  [/\butili[sz](ed|ing)\b/i, { ed: 'used', ing: 'using' }],
  [/\bin order to\b/i, 'to'],
  [/\bsynergi[sz]ed\b/i, 'combined'],
  [/\bI am (?:excited|thrilled|delighted) to\b/i, null],
  [/\b(?:results[- ]driven|result[- ]oriented|detail[- ]oriented|self[- ]starter|go[- ]getter|team player|proven track record|think outside the box|hit the ground running|highly motivated|passionate about|dynamic professional)\b/i, null],
  [/\b(?:delve[sd]?|tapestry|testament to|ever[- ]evolving|in today['’]s (?:fast[- ]paced )?world|cutting[- ]edge|game[- ]changer|seamless(?:ly)?|synergy|synergies)\b/i, null]
]

const matchCase = (from, to) => (/^\p{Lu}/u.test(from) ? to[0].toUpperCase() + to.slice(1) : to)

/** The first flagged phrase in a text: { phrase, fixed } (fixed is the whole text with a plain swap, or null). */
export function findAiWording(text) {
  const source = String(text ?? '')
  for (const [pattern, replacement] of PHRASES) {
    const match = source.match(pattern)
    if (!match) continue
    const swap = typeof replacement === 'string' ? replacement : replacement?.[match[1]?.toLowerCase()]
    const fixed = swap ? source.slice(0, match.index) + matchCase(match[0], swap) + source.slice(match.index + match[0].length) : null
    return { phrase: match[0], fixed }
  }
  return null
}
