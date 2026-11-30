// Moving one resume element (hold and drag, or Alt+arrows). A move is stored with the element's formatting
// (presentation.elementOverrides[id]) as offsetX/offsetY in A4 px, like font sizes, plus the template it was made in:
// a spot that is clear in one template can sit on text in another, so a move only shows in its own template.
// The element shifts on the page without pushing anything else, so page breaks and the text order ATS reads stay
// the same. A move may never put text over other text, a line, or off the page (see findMoveClash).

export const MAX_OFFSET = 400
export const HOLD_MS = 280
/** Width of an A4 page in px at 96 dpi; offsets are stored at this size (MAX_A4_WIDTH in ResumeTemplateLayout). */
export const MAX_A4_PX = 794

const round = value => Math.round(value * 2) / 2

/** The move stored for this element in this template, or { x: 0, y: 0 }. */
export function offsetOf(override, templateId) {
  if (!override || override.offsetTemplate !== templateId) return { x: 0, y: 0 }
  return { x: Number(override.offsetX) || 0, y: Number(override.offsetY) || 0 }
}

/** Inline style that shifts an element by a move (A4 px, scaled with the on-screen page). */
export function moveStyle(override, templateId) {
  const { x, y } = offsetOf(override, templateId)
  if (!x && !y) return {}
  return { position: 'relative', left: `calc(${x}px * var(--page-scale, 1))`, top: `calc(${y}px * var(--page-scale, 1))` }
}

/** The set_style changes that store a move; a move back to the start removes it. */
export function moveChanges({ x, y }, templateId) {
  const clamp = value => round(Math.max(-MAX_OFFSET, Math.min(MAX_OFFSET, value)))
  const next = { x: clamp(x), y: clamp(y) }
  return next.x || next.y ? { offsetX: next.x, offsetY: next.y, offsetTemplate: templateId } : { offsetX: null, offsetY: null, offsetTemplate: null }
}

/** Puts a move on the element straight away (while dragging), the same way moveStyle does after the save. */
export function applyMove(box, offset, templateId) {
  const style = moveStyle({ offsetX: offset.x, offsetY: offset.y, offsetTemplate: templateId }, templateId)
  box.style.position = style.position ?? ''
  box.style.left = style.left ?? ''
  box.style.top = style.top ?? ''
}

/** The box that moves: a link chip moves whole (border and arrow), anything else moves itself. */
export const moveBoxOf = element => element.closest('a.resume-link') ?? element

const lineRects = element => {
  if (element.tagName === 'IMG' || element.matches('a.resume-link')) return [element.getBoundingClientRect()]
  const range = document.createRange()
  range.selectNodeContents(element)
  return [...range.getClientRects()].filter(rect => rect.width > .5 && rect.height > .5)
}
// Glyph boxes of neighbouring lines touch when line height is tight; text over text covers far more than that.
// (Same rule as tests/text-clash.jsx.)
const hit = (a, b) => {
  const wide = Math.min(a.right, b.right) - Math.max(a.left, b.left)
  const tall = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
  return wide > 1 && tall > .35 * Math.min(a.height, b.height)
}
const shown = element => { const rect = element.getBoundingClientRect(); return rect.width > 2 && rect.height > 2 }
// Headings kept for screen readers only (1px, clipped) are not on the page, though their text reports a full box.
const onPage = element => shown(element) && (!element.closest('h2') || shown(element.closest('h2')))
const visibleBorder = (style, side) => parseFloat(style[`border${side}Width`]) >= .5 && style[`border${side}Style`] !== 'none' && style[`border${side}Color`] !== 'rgba(0, 0, 0, 0)' && style[`border${side}Color`] !== 'transparent'
const borderRects = element => {
  const style = getComputedStyle(element)
  const box = element.getBoundingClientRect()
  const rects = []
  const width = side => parseFloat(style[`border${side}Width`])
  if (visibleBorder(style, 'Top')) rects.push(new DOMRect(box.left, box.top, box.width, width('Top')))
  if (visibleBorder(style, 'Bottom')) rects.push(new DOMRect(box.left, box.bottom - width('Bottom'), box.width, width('Bottom')))
  if (visibleBorder(style, 'Left')) rects.push(new DOMRect(box.left, box.top, width('Left'), box.height))
  if (visibleBorder(style, 'Right')) rects.push(new DOMRect(box.right - width('Right'), box.top, width('Right'), box.height))
  return rects
}

// ---- Alignment guides ----
// While dragging, the element lines up with the row of elements directly above it and the row directly below it
// (in its own section): when its left edge, centre or right edge comes within SNAP_PX of the same edge of one of
// them, it snaps there and a red guide line joins the two.

export const SNAP_PX = 5
const EDGES = ['left', 'center', 'right']
const edgeX = (rect, edge) => edge === 'left' ? rect.left : edge === 'right' ? rect.right : (rect.left + rect.right) / 2

/**
 * The closest same-kind edge within `threshold`: box { left, right }, targets [{ edge, x, top, bottom }] in the same
 * coordinates. Returns { dx, target } (dx moves the box onto the target) or null.
 */
export function findSnap(box, targets, threshold = SNAP_PX) {
  let best = null
  for (const target of targets) {
    const dx = target.x - edgeX(box, target.edge)
    if (Math.abs(dx) <= threshold && (!best || Math.abs(dx) < Math.abs(best.dx))) best = { dx, target }
  }
  return best
}

/** Edges to line up with: one target per edge of each element in the nearest row above and the nearest row below. */
export function neighbourTargets(box, others) {
  const above = others.filter(rect => rect.bottom <= box.top + 1)
  const below = others.filter(rect => rect.top >= box.bottom - 1)
  const nearestAbove = Math.max(...above.map(rect => rect.bottom))
  const nearestBelow = Math.min(...below.map(rect => rect.top))
  const rows = [...above.filter(rect => rect.bottom >= nearestAbove - 3), ...below.filter(rect => rect.top <= nearestBelow + 3)]
  return rows.flatMap(rect => EDGES.map(edge => ({ edge, x: edgeX(rect, edge), top: rect.top, bottom: rect.bottom })))
}

/**
 * Prepares alignment for one moving box. The neighbours are measured once, where the box starts; snap() measures
 * the box where it is now and returns { dx, line } (screen px; line { x, top, bottom } in client coordinates) or null.
 */
export function prepareGuides(box) {
  const page = box.closest('.resume-a4-page, .generated-resume')
  if (!page) return () => null
  const area = box.closest('.resume-section, .generated-resume-header') ?? page
  const related = node => node === box || box.contains(node) || node.contains(box)
  const start = page.getBoundingClientRect()
  const relative = (rect, at) => new DOMRect(rect.left - at.left, rect.top - at.top, rect.width, rect.height)
  const seen = new Set()
  const others = []
  area.querySelectorAll('[data-resume-element-id]').forEach(node => {
    if (node.querySelector('[data-resume-element-id]')) return
    const target = moveBoxOf(node)
    if (seen.has(target) || related(target) || !onPage(target)) return
    seen.add(target)
    others.push(relative(target.getBoundingClientRect(), start))
  })
  const targets = neighbourTargets(relative(box.getBoundingClientRect(), start), others)
  return () => {
    const at = page.getBoundingClientRect()
    const now = relative(box.getBoundingClientRect(), at)
    const snap = findSnap(now, targets)
    if (!snap) return null
    const top = Math.min(snap.target.top, now.top)
    const bottom = Math.max(snap.target.bottom, now.bottom)
    return { dx: snap.dx, line: { x: at.left + snap.target.x, top: at.top + top, bottom: at.top + bottom } }
  }
}

/**
 * Prepares the clash check for one moving box. What it may not touch is measured once (it does not move); the
 * returned function measures the moving box again and is true when it is on other text, on a line (a border, or a
 * section heading with its rule) or off its page. Rects are kept relative to the page, so scrolling mid-drag is fine.
 */
export function prepareMoveCheck(box) {
  const page = box.closest('.resume-a4-page, .generated-resume')
  if (!page) return () => false
  const related = node => node === box || box.contains(node) || node.contains(box)
  const origin = () => page.getBoundingClientRect()
  const relative = (rect, at) => new DOMRect(rect.left - at.left, rect.top - at.top, rect.width, rect.height)
  const start = origin()
  const obstacles = []
  page.querySelectorAll('[data-resume-element-id], a.resume-link').forEach(node => {
    if (related(node) || !onPage(node)) return
    // Only the innermost text counts (a section's own box holds every line in it).
    if (!node.matches('a.resume-link, img') && node.querySelector('[data-resume-element-id]')) return
    lineRects(node).forEach(rect => obstacles.push(relative(rect, start)))
  })
  page.querySelectorAll('h2').forEach(heading => { if (!related(heading) && shown(heading)) obstacles.push(relative(heading.getBoundingClientRect(), start)) })
  page.querySelectorAll('*').forEach(node => {
    if (related(node) || node === page) return
    borderRects(node).forEach(rect => obstacles.push(relative(rect, start)))
  })
  return () => {
    const at = origin()
    const inset = 2
    const rects = lineRects(box).map(rect => relative(rect, at))
    if (rects.some(rect => rect.left < inset || rect.top < inset || rect.right > at.width - inset || rect.bottom > at.height - inset)) return true
    return rects.some(rect => obstacles.some(other => hit(rect, other)))
  }
}
