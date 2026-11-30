// Moving resume elements: how a move is stored, drawn and limited (src/editor/elementMove.js). The drag itself and the
// clash guard run in the browser: /tests/editor-studio.html and /tests/text-clash.html.
import assert from 'node:assert/strict'
import { MAX_OFFSET, findSnap, moveChanges, moveStyle, neighbourTargets, offsetOf } from '../src/editor/elementMove.js'
import { applyResumeEditingOperations, ResumeEditingError } from '../src/editor/resumeEditingEngine.js'

const move = (presentation, target, offset, templateId = 'gengar') => applyResumeEditingOperations({ content: {}, presentation }, [{ type: 'set_style', target, changes: moveChanges(offset, templateId) }]).presentation

// A move is saved with the element's other formatting, rounded to half a pixel, and kept to its template.
let presentation = move({ elementOverrides: { summary: { fontWeight: 700 } } }, 'summary', { x: 12.26, y: -3.7 })
assert.deepEqual(presentation.elementOverrides.summary, { fontWeight: 700, offsetX: 12.5, offsetY: -3.5, offsetTemplate: 'gengar' })
assert.deepEqual(offsetOf(presentation.elementOverrides.summary, 'gengar'), { x: 12.5, y: -3.5 })
assert.deepEqual(offsetOf(presentation.elementOverrides.summary, 'bronzor'), { x: 0, y: 0 }, 'another template shows no move')

// Drawn as a shift that scales with the on-screen page; nothing at all without a move.
assert.deepEqual(moveStyle(presentation.elementOverrides.summary, 'gengar'), { position: 'relative', left: 'calc(12.5px * var(--page-scale, 1))', top: 'calc(-3.5px * var(--page-scale, 1))' })
assert.deepEqual(moveStyle(presentation.elementOverrides.summary, 'bronzor'), {})
assert.deepEqual(moveStyle({ fontWeight: 700 }, 'gengar'), {})

// Moving back to the start removes the move and keeps the rest of the formatting.
presentation = move(presentation, 'summary', { x: 0, y: 0.2 })
assert.deepEqual(presentation.elementOverrides.summary, { fontWeight: 700 })
// An element with only a move loses its entry when moved back.
assert.equal(move(move({}, 'resume.header.photo', { x: 5, y: 5 }), 'resume.header.photo', { x: 0, y: 0 }).elementOverrides['resume.header.photo'], undefined)

// Moves are capped, and the engine refuses one that is too far or has no template.
assert.equal(moveChanges({ x: 10_000, y: -10_000 }, 'gengar').offsetX, MAX_OFFSET)
assert.equal(moveChanges({ x: 10_000, y: -10_000 }, 'gengar').offsetY, -MAX_OFFSET)
assert.throws(() => applyResumeEditingOperations({ content: {}, presentation: {} }, [{ type: 'set_style', target: 'summary', changes: { offsetX: 900 } }]), ResumeEditingError)
assert.throws(() => applyResumeEditingOperations({ content: {}, presentation: {} }, [{ type: 'set_style', target: 'summary', changes: { offsetX: 4, offsetTemplate: '' } }]), ResumeEditingError)

// "Reset this element" clears a move with the rest of its formatting.
assert.equal(applyResumeEditingOperations({ content: {}, presentation: move({}, 'summary', { x: 4, y: 4 }) }, [{ type: 'clear_style', target: 'summary' }]).presentation.elementOverrides.summary, undefined)

// Alignment guides: edges line up with the row above and the row below, same kind of edge only.
const rect = (left, top, width, height) => ({ left, top, right: left + width, bottom: top + height })
const title = rect(100, 0, 200, 16)          // the line above
const date = rect(500, 0, 80, 16)            // same row, right side
const bullet = rect(114, 20, 300, 16)        // the one being dragged
const next = rect(114, 40, 280, 16)          // the line below
const far = rect(60, 200, 100, 16)           // further down: not a neighbour
const targets = neighbourTargets(bullet, [title, date, next, far])
assert.deepEqual([...new Set(targets.map(target => target.x))].sort((a, b) => a - b), [100, 114, 200, 254, 300, 394, 500, 540, 580])
assert.ok(!targets.some(target => target.x === 60), 'only the nearest rows count')
// 3px from the title's left edge: snaps onto it; 8px away: no snap.
assert.deepEqual(findSnap(rect(103, 20, 250, 16), targets), { dx: -3, target: targets.find(target => target.edge === 'left' && target.x === 100) })
assert.equal(findSnap(rect(111, 20, 250, 16), targets)?.target.x, 114, 'the nearest edge wins (the line below)')
assert.equal(findSnap(rect(108, 20, 300, 16), targets)?.target.edge, 'center', 'centres line up too')
assert.equal(findSnap(rect(130, 20, 300, 16), targets), null)
// A left edge never snaps to a right edge.
assert.equal(findSnap(rect(298, 20, 50, 16), [{ edge: 'right', x: 300, top: 0, bottom: 16 }]), null)
assert.equal(findSnap(rect(248, 20, 50, 16), [{ edge: 'right', x: 300, top: 0, bottom: 16 }]).dx, 2)

console.log('elementMove: all checks passed')
