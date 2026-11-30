import { useEffect, useRef } from 'react'
import { HOLD_MS, MAX_A4_PX, applyMove, moveBoxOf, offsetOf, prepareGuides, prepareMoveCheck } from './elementMove.js'

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
const SETTLE_MS = 160

/**
 * Hold-and-drag (and Alt+arrow nudges) for every element on the editable resume. A quick click or click-and-drag
 * still places the caret and selects text; only holding still for HOLD_MS picks the element up. While it moves its
 * outline turns red over other text, a line or the page edge; let go there and it slides back to the last clear
 * spot. When one of its edges lines up with the element above or below it, it snaps there and a red guide line with
 * arrows shows the match (never saved or printed: it lives on <body> only while dragging).
 * onMove(elementId, { x, y }) saves the move (A4 px); src/editor/elementMove.js draws it.
 * root: the editable resume (.resume-page-document). overrides: presentation.elementOverrides.
 */
export default function useElementMove({ rootRef, enabled, templateId, overrides, selectedId, onMove }) {
  const latest = useRef({})
  latest.current = { templateId, overrides, selectedId, onMove }

  useEffect(() => {
    const root = rootRef.current
    if (!enabled || !root) return undefined
    let hold = null   // { timer, element }
    let holdStart = { x: 0, y: 0 }
    let drag = null   // { element, box, id, base, scale, check, current, lastClear, blocked, startX, startY }

    const elementAt = target => {
      const element = target?.closest?.('[data-resume-element-id]')
      return element && root.contains(element) ? element : null
    }
    const pageScale = box => (box.closest('.resume-a4-page')?.getBoundingClientRect().width || MAX_A4_PX) / MAX_A4_PX
    const baseOf = id => offsetOf(latest.current.overrides?.[id], latest.current.templateId)
    // A link chip holds its name and sometimes its address; it moves whole, under the id it names (data-move-id).
    const moveIdOf = (box, element) => box.dataset.moveId ?? element.dataset.resumeElementId
    const clearHold = () => { if (hold) clearTimeout(hold.timer); hold = null }

    const begin = () => {
      const { element } = hold
      hold = null
      const box = moveBoxOf(element)
      const id = moveIdOf(box, element)
      const base = baseOf(id)
      window.getSelection()?.removeAllRanges()
      const guide = document.createElement('div')
      guide.className = 'resume-align-guide'
      guide.setAttribute('aria-hidden', 'true')
      guide.hidden = true
      document.body.append(guide)
      drag = { element, box, id, base, scale: pageScale(box), check: prepareMoveCheck(box), snap: prepareGuides(box), guide, current: base, lastClear: base, blocked: false, startX: holdStart.x, startY: holdStart.y }
      box.classList.add('is-moving')
      root.classList.add('is-moving-element')
    }
    const showGuide = line => {
      const { guide } = drag
      guide.hidden = !line
      if (!line) return
      guide.style.left = `${line.x}px`
      guide.style.top = `${line.top}px`
      guide.style.height = `${Math.max(1, line.bottom - line.top)}px`
    }

    // Cheap (one element measured against boxes taken at the start), so it runs on every move.
    const check = () => {
      if (!drag) return
      drag.blocked = drag.check()
      drag.box.classList.toggle('is-blocked', drag.blocked)
      if (!drag.blocked) drag.lastClear = drag.current
    }

    const finish = (cancel = false) => {
      if (!drag) return
      const ended = drag
      drag = null
      ended.guide.remove()
      if (!cancel) ended.blocked = ended.check()
      const final = cancel ? ended.base : ended.blocked ? ended.lastClear : ended.current
      const settle = final.x !== ended.current.x || final.y !== ended.current.y
      if (settle) ended.box.classList.add('is-settling')
      applyMove(ended.box, final, latest.current.templateId)
      const done = () => {
        ended.box.classList.remove('is-moving', 'is-blocked', 'is-settling')
        root.classList.remove('is-moving-element')
        if (final.x !== ended.base.x || final.y !== ended.base.y) latest.current.onMove?.(ended.id, final)
      }
      if (settle) setTimeout(done, SETTLE_MS)
      else done()
    }

    const onPointerDown = event => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || drag) return
      const element = elementAt(event.target)
      if (!element) return
      clearHold()
      holdStart = { x: event.clientX, y: event.clientY }
      hold = { element, timer: setTimeout(begin, HOLD_MS) }
    }
    const onPointerMove = event => {
      if (hold && Math.hypot(event.clientX - holdStart.x, event.clientY - holdStart.y) > 5) clearHold()
      if (!drag) return
      event.preventDefault()
      window.getSelection()?.removeAllRanges()
      drag.current = { x: drag.base.x + (event.clientX - drag.startX) / drag.scale, y: drag.base.y + (event.clientY - drag.startY) / drag.scale }
      applyMove(drag.box, drag.current, latest.current.templateId)
      // Lined up (within a few px) with the element above or below: snap onto it and show the guide.
      const snap = drag.snap()
      if (snap) {
        drag.current = { x: drag.current.x + snap.dx / drag.scale, y: drag.current.y }
        applyMove(drag.box, drag.current, latest.current.templateId)
      }
      showGuide(snap?.line ?? null)
      check()
    }
    const onPointerUp = () => { clearHold(); finish() }
    const onKeyDown = event => {
      if (drag && event.key === 'Escape') { event.preventDefault(); finish(true); return }
      const step = ARROWS[event.key]
      if (!step || !event.altKey || event.ctrlKey || event.metaKey || drag) return
      const selectedId = latest.current.selectedId
      const element = selectedId && root.querySelector(`[data-resume-element-id="${CSS.escape(selectedId)}"]`)
      if (!element) return
      // Alt+arrow moves the selected element 1px (Shift: 5px) and never into a clash.
      event.preventDefault()
      const box = moveBoxOf(element)
      const id = moveIdOf(box, element)
      const base = baseOf(id)
      const size = event.shiftKey ? 5 : 1
      const next = { x: base.x + step[0] * size, y: base.y + step[1] * size }
      const clashes = prepareMoveCheck(box)
      applyMove(box, next, latest.current.templateId)
      if (clashes()) { applyMove(box, base, latest.current.templateId); return }
      latest.current.onMove?.(id, next)
    }
    // While an element is held or dragged the browser must not select text or start its own drag of it.
    const onSelectStart = event => { if (drag) event.preventDefault() }
    const onDragStart = event => event.preventDefault()

    root.addEventListener('pointerdown', onPointerDown)
    root.addEventListener('keydown', onKeyDown)
    root.addEventListener('dragstart', onDragStart)
    document.addEventListener('selectstart', onSelectStart)
    window.addEventListener('pointermove', onPointerMove, { passive: false })
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
    window.addEventListener('blur', onPointerUp)
    return () => {
      clearHold()
      finish(true)
      root.removeEventListener('pointerdown', onPointerDown)
      root.removeEventListener('keydown', onKeyDown)
      root.removeEventListener('dragstart', onDragStart)
      document.removeEventListener('selectstart', onSelectStart)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
      window.removeEventListener('blur', onPointerUp)
    }
  }, [enabled, rootRef])
}
