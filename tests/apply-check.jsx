// Browser check (open /tests/apply-check.html on the dev server): the "Did you apply?" card with sample postings.
// The answers here only change this page; the real ones go to the server (src/jobs/ApplyCheck.jsx).
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import '../src/styles.css'
import '../src/buttons.css'
import { ApplyCheckCard } from '../src/jobs/ApplyCheck.jsx'

const day = 86_400_000
const samples = [
  { key: 'a', openedAt: new Date().toISOString(), job: { title: 'SDE II - React.js - JavaScript', company: 'Wissda', platform: 'shine', url: 'https://www.shine.com/jobs/1' } },
  { key: 'b', openedAt: new Date(Date.now() - day).toISOString(), job: { title: 'SDE 2 - Frontend', company: 'HuntingCube', platform: 'linkedin', url: 'https://linkedin.com/jobs/2' } },
  { key: 'c', openedAt: new Date(Date.now() - 4 * day).toISOString(), job: { title: 'SDE-Backend', company: '', platform: 'naukri', url: 'https://naukri.com/3' } }
]

function Check() {
  const [checks, setChecks] = useState(samples)
  const [log, setLog] = useState([])
  const onAnswer = (check, answer) => {
    setLog(current => [...current, `${check.job.title}: ${answer}`])
    setChecks(current => answer === 'later' ? [...current.filter(item => item !== check)] : current.filter(item => item !== check))
  }
  return <main style={{ padding: 24 }}>
    <h1>Did you apply? card</h1>
    <ol id="answers">{log.map((line, index) => <li key={index}>{line}</li>)}</ol>
    <ApplyCheckCard checks={checks} onAnswer={onAnswer} />
  </main>
}

createRoot(document.getElementById('root')).render(<Check />)
