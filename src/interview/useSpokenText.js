import { useEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from '../nimbus/useTypewriter.js'
import { speechSteps } from './speech.js'
import { playClick } from './typingSound.js'

/**
 * Text appearing as Nimbus says it, one word and one click at a time. With reduced motion it appears at once and
 * silently. Returns { text, speaking, skip }.
 */
export function useSpokenText(value, { onDone } = {}) {
  const full = String(value ?? '')
  const [shown, setShown] = useState(0)
  const timer = useRef(0)
  const done = useRef(onDone)
  done.current = onDone

  const finish = () => { window.clearTimeout(timer.current); setShown(full.length); done.current?.() }

  useEffect(() => {
    if (!full) { setShown(0); return undefined }
    if (prefersReducedMotion()) { finish(); return undefined }
    const steps = speechSteps(full)
    let index = 0
    const next = () => {
      const step = steps[index]
      setShown(step.end)
      playClick(step.weight)
      index += 1
      if (index < steps.length) timer.current = window.setTimeout(next, steps[index].wait)
      else done.current?.()
    }
    setShown(0)
    timer.current = window.setTimeout(next, 200)
    return () => window.clearTimeout(timer.current)
  }, [full]) // eslint-disable-line react-hooks/exhaustive-deps

  return { text: full.slice(0, shown), speaking: shown < full.length, skip: finish }
}
