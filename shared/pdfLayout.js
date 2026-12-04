// Reading order from where text sits on a PDF page, not from the order the file stores it in. A resume with two
// columns is read one column at a time; text stored bottom-first is read top-first; spaced-out headings are rejoined.
// Pure, so the same code runs in the browser and in the tests.

// "E X P E R I E N C E" is one word drawn with space between its letters.
const SPACED_OUT = /^(?:\p{L} ){2,}\p{L}$/u
const joinSpacedLetters = text => (SPACED_OUT.test(text) ? text.replace(/ /g, '') : text)
const DATE_LIKE = /^[(\s]*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*)?(?:\d{1,2}[/.-])?(?:19|20)\d{2}\b/i

/**
 * pdf.js text items as pieces on the page: { text, x, y, width, height }, x from the left and y from the top.
 * viewportTransform is page.getViewport({ scale: 1 }).transform, which also turns rotated pages upright.
 */
export function piecesFromItems(items, viewportTransform) {
  const [a, b, c, d, e, f] = viewportTransform
  return items.flatMap(item => {
    if (typeof item.str !== 'string') return []
    const text = joinSpacedLetters(item.str.replace(/\u0000/g, '').trim())
    if (!text) return []
    const [, , m2, m3, m4, m5] = item.transform
    const height = Math.hypot(b * m2 + d * m3, a * m2 + c * m3) || item.height || 10
    return [{ text, x: a * m4 + c * m5 + e, y: b * m4 + d * m5 + f, width: item.width || 0, height }]
  })
}

// Pieces on one baseline, left to right.
function rowsOf(pieces) {
  const rows = []
  for (const piece of [...pieces].sort((one, two) => one.y - two.y || one.x - two.x)) {
    const row = rows.at(-1)
    if (row && Math.abs(piece.y - row.y) <= .45 * Math.min(piece.height, row.height)) row.pieces.push(piece)
    else rows.push({ y: piece.y, height: piece.height, pieces: [piece] })
  }
  return rows.map(row => ({ ...row, segments: segmentsOf(row.pieces.sort((one, two) => one.x - two.x)) }))
}

// Runs of touching text. A gap wider than a word space starts a new run: that is what a column gutter looks like.
function segmentsOf(pieces) {
  const segments = []
  for (const piece of pieces) {
    const last = segments.at(-1)
    const gap = last ? piece.x - (last.x + last.width) : 0
    if (!last || gap > Math.max(7, .9 * piece.height)) {
      segments.push({ text: piece.text, x: piece.x, width: piece.width })
      continue
    }
    const space = gap > .12 * piece.height && !/^[,.;:!?%)\]}]/.test(piece.text) ? ' ' : ''
    last.text += `${space}${piece.text}`
    last.width = piece.x + piece.width - last.x
  }
  return segments
}

const crosses = (row, at) => row.segments.some(segment => segment.x < at - 1 && segment.x + segment.width > at + 1)
const textOf = segments => segments.map(segment => segment.text).join(' ')

/**
 * Where a second column starts, or null for a one-column page. A column is a left edge that many lines share, that
 * hardly any line runs across, with text on both sides. Right-aligned dates share an edge too, so a side that is
 * mostly dates is not a column.
 */
export function columnStart(rows, width) {
  const starts = rows.flatMap(row => row.segments.map(segment => segment.x)).filter(x => x > width * .2 && x < width * .8)
  const edges = [...new Set(starts.map(x => Math.round(x / 3) * 3))]
  let best = null
  for (const edge of edges) {
    const at = edge - 3
    const aligned = starts.filter(x => Math.abs(x - edge) <= 3).length
    if (aligned < 4) continue
    const right = rows.map(row => row.segments.filter(segment => segment.x >= at)).filter(part => part.length)
    const left = rows.filter(row => row.segments.some(segment => segment.x + segment.width <= at))
    const across = rows.filter(row => crosses(row, at)).length
    if (left.length < 4 || right.length < 4 || across > rows.length * .25 || aligned < right.length * .5) continue
    if (right.filter(part => DATE_LIKE.test(textOf(part))).length >= right.length * .7) continue
    const balance = Math.min(left.length, right.length)
    if (!best || balance > best.balance || (balance === best.balance && across < best.across)) best = { at, balance, across }
  }
  return best?.at ?? null
}

export const hasColumns = (pieces, width) => columnStart(rowsOf(pieces), width) !== null

/** One page's text in reading order. */
export function pageText(pieces, width) {
  const rows = rowsOf(pieces)
  const at = columnStart(rows, width)
  if (at === null) return rows.map(row => textOf(row.segments)).join('\n')
  const lines = []
  let left = []
  let right = []
  // A line running right across the page (a name, a full-width heading) ends the two columns above it.
  const flush = () => { lines.push(...left, ...right); left = []; right = [] }
  for (const row of rows) {
    if (crosses(row, at)) { flush(); lines.push(textOf(row.segments)); continue }
    const first = row.segments.filter(segment => segment.x < at)
    const second = row.segments.filter(segment => segment.x >= at)
    if (first.length) left.push(textOf(first))
    if (second.length) right.push(textOf(second))
  }
  flush()
  return lines.join('\n')
}
