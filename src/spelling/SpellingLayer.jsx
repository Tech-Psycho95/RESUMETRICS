// Underlines spelling and grammar mistakes on the editable resume or letter page and offers the fix on click.
// Underlines use the CSS Custom Highlight API, so the page's own markup is never touched and nothing prints or exports.
import { useEffect, useRef, useState } from 'react'
import { readMarkedText, replacePlainRange } from '../editor/inlineMarks.js'
import { isCheckedPath, knownWords } from './spellingCore.js'
import { checkTexts } from './checker.js'
import './spelling.css'

const HIGHLIGHT = 'refile-spelling'
const IGNORED_KEY = 'refile.spelling.ignored'
const supported = () => typeof CSS !== 'undefined' && Boolean(CSS.highlights) && typeof Highlight !== 'undefined'

const readIgnored = () => { try { return new Set(JSON.parse(localStorage.getItem(IGNORED_KEY) || '[]')) } catch { return new Set() } }
const saveIgnored = words => { try { localStorage.setItem(IGNORED_KEY, JSON.stringify([...words].slice(-500))) } catch { /* storage is full or blocked */ } }

/** A DOM Range for text offsets inside an element. */
function rangeFor(element, start, end) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  let offset = 0
  let started = false
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const next = offset + node.nodeValue.length
    if (!started && start < next) { range.setStart(node, start - offset); started = true }
    if (started && end <= next) { range.setEnd(node, end - offset); return range }
    offset = next
  }
  return null
}

/**
 * root: CSS selector of the editable page. resumeData: for the person's own words.
 * onFix({ path, value }): the same handler as typing on the page. onCount(n): how many mistakes are showing.
 */
export default function SpellingLayer({ root, resumeData, onFix, onCount }) {
  const found = useRef([])
  const [popup, setPopup] = useState(null)
  const [ignored, setIgnored] = useState(readIgnored)
  const [pass, setPass] = useState(0)
  const resumeRef = useRef(resumeData)
  resumeRef.current = resumeData
  const countRef = useRef(onCount)
  countRef.current = onCount

  useEffect(() => {
    if (!supported()) return undefined
    const page = document.querySelector(root)
    if (!page) { const retry = window.setTimeout(() => setPass(value => value + 1), 500); return () => window.clearTimeout(retry) }
    let timer = 0
    let run = 0
    const check = async () => {
      const current = ++run
      const elements = [...page.querySelectorAll('[data-resume-path]')]
        .filter(element => isCheckedPath(element.dataset.resumePath) && !element.closest('[aria-hidden="true"]'))
        .filter(element => element.textContent.trim() && element.textContent.trim() !== (element.dataset.placeholder ?? '').trim())
      try {
        const results = await checkTexts(elements.map(element => element.textContent), { words: knownWords(resumeRef.current), ignored })
        if (current !== run) return
        found.current = results.flatMap((findings, index) => findings.flatMap(finding => {
          const range = elements[index].isConnected ? rangeFor(elements[index], finding.start, finding.end) : null
          return range ? [{ ...finding, range, element: elements[index], word: range.toString() }] : []
        }))
        CSS.highlights.set(HIGHLIGHT, new Highlight(...found.current.map(item => item.range)))
        countRef.current?.(found.current.length)
      } catch (error) {
        // The page works without the checker (an old browser, or the download failed).
        console.warn('Spelling check is unavailable:', error?.message)
      }
    }
    const later = () => { window.clearTimeout(timer); timer = window.setTimeout(check, 600) }
    const observer = new MutationObserver(() => { setPopup(null); later() })
    observer.observe(page, { subtree: true, childList: true, characterData: true })
    later()
    const onClick = event => {
      const caret = document.caretPositionFromPoint?.(event.clientX, event.clientY)
      const point = caret ? { node: caret.offsetNode, offset: caret.offset } : (() => { const range = document.caretRangeFromPoint?.(event.clientX, event.clientY); return range ? { node: range.startContainer, offset: range.startOffset } : null })()
      const hit = point && found.current.find(item => item.element.contains(point.node) && item.range.isPointInRange(point.node, point.offset))
      if (!hit) { setPopup(null); return }
      const box = hit.range.getBoundingClientRect()
      setPopup({ item: hit, left: Math.max(8, Math.min(box.left, window.innerWidth - 268)), top: box.bottom + 6 })
    }
    const close = event => { if (event.type === 'scroll' || event.key === 'Escape') setPopup(null) }
    page.addEventListener('click', onClick)
    window.addEventListener('keydown', close)
    window.addEventListener('scroll', close, true)
    return () => {
      run += 1
      window.clearTimeout(timer)
      observer.disconnect()
      page.removeEventListener('click', onClick)
      window.removeEventListener('keydown', close)
      window.removeEventListener('scroll', close, true)
      CSS.highlights.delete(HIGHLIGHT)
      found.current = []
    }
  }, [root, ignored, pass])

  if (!popup) return null
  const { item } = popup
  const apply = replacement => {
    setPopup(null)
    // The text moved on since it was checked: leave it alone, the next check will catch it.
    if (!item.element.isConnected || item.element.textContent.slice(item.start, item.end) !== item.word) return
    onFix({ path: item.element.dataset.resumePath, value: replacePlainRange(readMarkedText(item.element), item.start, item.end, replacement) })
  }
  const ignore = () => {
    const next = new Set(ignored).add(item.word.toLowerCase())
    saveIgnored(next)
    setPopup(null)
    setIgnored(next)
  }
  return <div className="spelling-popup" role="dialog" aria-label="Spelling suggestion" style={{ left: popup.left, top: popup.top }} onMouseDown={event => event.preventDefault()}>
    <p>{item.message.replace(/`/g, '')}</p>
    <div>
      {item.suggestions.map(suggestion => <button key={suggestion} type="button" className="spelling-fix" onClick={() => apply(suggestion)}>{suggestion || 'Remove'}</button>)}
      <button type="button" className="spelling-ignore" onClick={ignore}>Ignore</button>
    </div>
  </div>
}
