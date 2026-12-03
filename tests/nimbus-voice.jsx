// Preview of Nimbus's interview faces and the clicks it makes while a question appears (npm run dev, then
// /tests/nimbus-voice.html). Not part of the app.
import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import BloubAIIcon, { NIMBUS_EXPRESSIONS } from '../src/components/BloubAIIcon.jsx'
import { useSpokenText } from '../src/interview/useSpokenText.js'
import { isMuted, setMuted, unlockSound } from '../src/interview/typingSound.js'

const QUESTIONS = [
  'Have you ever cared for a patient on mechanical ventilation, and if so, what was the hardest part?',
  'Your bedside checklist reduced missed handover items. By how much, and how did you check that?'
]

function Preview() {
  const [face, setFace] = useState(null)
  const [round, setRound] = useState(0)
  const [muted, setMute] = useState(isMuted)
  const line = round ? QUESTIONS[(round - 1) % QUESTIONS.length] : ''
  const spoken = useSpokenText(line)
  const button = { padding: '8px 14px', borderRadius: 8, border: '1px solid #ccc', background: '#fff', cursor: 'pointer', font: 'inherit' }
  return <main style={{ maxWidth: 560, margin: '40px auto', padding: '0 16px', font: '16px/1.5 system-ui, sans-serif', textAlign: 'center' }}>
    <div style={{ width: 220, height: 220, margin: '0 auto' }}><BloubAIIcon state="idle" expression={spoken.speaking ? 'asking' : face} /></div>
    <p style={{ minHeight: 72 }} aria-live="polite">{spoken.text}</p>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
      <button style={{ ...button, background: '#4b38d0', color: '#fff' }} onClick={() => { unlockSound(); setRound(value => value + 1) }}>Ask a question</button>
      <button style={button} onClick={() => { setMuted(!muted); setMute(!muted) }}>{muted ? 'Sound off' : 'Sound on'}</button>
    </div>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 16 }}>
      {[null, ...Object.keys(NIMBUS_EXPRESSIONS)].map(name => <button key={name ?? 'rest'} style={{ ...button, fontWeight: face === name ? 700 : 400 }} onClick={() => setFace(name)}>{name ?? 'at rest'}</button>)}
    </div>
  </main>
}

createRoot(document.getElementById('root')).render(<Preview />)
