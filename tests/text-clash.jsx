// Browser check (open /tests/text-clash.html on the dev server): every template, filled with long text, must keep
// each piece of text inside its own box. Text may never run into a rule, icon, column or another piece of text,
// and never off the page. The result is printed in #results ("PASS" or one line per problem).
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '../src/styles.css'
import '../src/layout-overrides.css'
import '../src/resume-flow.css'
import { resumeTemplates, resolveResumePresentation, createResumePresentation } from '../src/config/resumeTemplates.js'
import { applyMove, moveBoxOf, prepareMoveCheck } from '../src/editor/elementMove.js'

const longResume = {
  fullName: 'Vanshdeep Example Malhotra', headline: 'Computer Science Student and Aspiring Machine Learning Engineer',
  email: 'someone.with.a.long.address@example.com', phone: '+91 98765 43210', location: 'Bangalore, Karnataka',
  links: [{ label: 'GitHub', url: 'https://github.com/example' }, { label: 'LinkedIn', url: 'https://linkedin.com/in/example-person' }],
  summary: 'Curious Computer Science student who likes building applications that solve real problems, with interests in AI, system design, research and startups.',
  experience: [{ role: 'Machine Learning and Data Engineering Intern', company: 'Polaris Advanced Research Laboratory Private Limited', location: 'Bengaluru, Karnataka, India', startDate: 'September 2025', endDate: 'Present', bullets: ['Built a crawler on a six-hour cron that writes open hackathons to a shared database.', 'Cut model inference time by 40% by batching requests.'] }],
  projects: [
    { name: 'WEST (Web Event Scraping Tool) — Hackathon Discovery Platform', description: 'Hackathon finder that collects open events from Unstop, Reskilll and AngelHack and drops ones past their deadline.', techStack: ['React', 'TypeScript', 'TanStack Start', 'Tailwind CSS', 'Cloudflare Workers', 'D1', 'Supabase'], bullets: ['Built the web app for browsing, filtering and saving events.', 'Added Supabase sign-in so saved events sync across devices.'], links: ['github.com/example/west-web-event-scraping-tool'] },
    { name: 'Fun Detector App — Distraction Detection System', description: 'Detects real-time phone usage on screen to catch distractions.', techStack: ['Python', 'YOLO', 'OpenCV'], bullets: [], links: ['github.com/example/fun'] }
  ],
  education: [
    { degree: 'Bachelor of Technology — Computer Science and Engineering (AI & ML)', institution: 'Polaris School of Technology and Advanced Studies', location: 'Bangalore', startDate: 'August 2025', endDate: 'May 2029', details: ['SGPA (Sem 1): 7.4'] },
    { degree: 'Intermediate — Class XII (Science with Computer Science)', institution: 'Kothari International School', location: 'Noida, UP', startDate: '2023', endDate: '2024', details: ['73%'] }
  ],
  skills: { languages: ['Python', 'JavaScript', 'TypeScript', 'C++'], frameworks: ['React', 'TanStack Start', 'Tailwind CSS'], tools: ['Git', 'Docker', 'Cloudflare Workers'], databases: ['SQLite', 'PostgreSQL'], softSkills: [], other: [] },
  certifications: ['AWS Certified Cloud Practitioner (Foundational)'], achievements: ['Finalist, Smart India Hackathon 2025 (Software Edition)'], languages: ['English', 'Hindi', 'Punjabi'],
  customSections: [{ title: 'Extra-Curricular Activities', content: 'Participated in the Art and Design Club; organised the college coding marathon for 300 students.' }]
}
const sections = { titles: { projects: 'Personal and Academic Projects', certifications: 'Licences and Certifications' } }
// A project link the person named (presentation.linkNames), so a long custom name is checked too.
const linkNames = { 'github.com/example/fun': 'Fun Detector source code' }

const lineRects = element => {
  const range = document.createRange()
  range.selectNodeContents(element)
  return [...range.getClientRects()].filter(rect => rect.width > .5 && rect.height > .5)
}
const label = element => `${element.dataset.resumeElementId || element.tagName.toLowerCase()} "${element.textContent.trim().slice(0, 36)}"`
// Glyph boxes of neighbouring lines touch when line height is tight; text over text covers far more than that.
const hit = (a, b) => {
  const wide = Math.min(a.right, b.right) - Math.max(a.left, b.left)
  const tall = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
  return wide > 2 && tall > .35 * Math.min(a.height, b.height)
}
// Headings kept for screen readers only (1px, clipped) are not on the page.
const isShown = element => { const rect = element.getBoundingClientRect(); return rect.width > 2 && rect.height > 2 }
const visible = element => isShown(element) && (!element.closest('h2') || isShown(element.closest('h2')))

/** Problems on one rendered resume: text outside its box, text over text, text off the page. */
export function findTextClashes(root) {
  const issues = new Set()
  root.querySelectorAll('.resume-section h2, .generated-resume-header h1').forEach(heading => {
    if (!visible(heading)) return
    const box = heading.getBoundingClientRect()
    if (lineRects(heading).some(rect => rect.right > box.right + 1 || rect.left < box.left - 1)) issues.add(`heading runs out of its box: "${heading.textContent.trim()}"`)
  })
  const leaves = [...root.querySelectorAll('[data-resume-element-id]')].filter(element => !element.querySelector('[data-resume-element-id]') && element.getClientRects().length && visible(element))
  const placed = leaves.map(element => ({ element, rects: lineRects(element) })).filter(item => item.rects.length)
  placed.forEach(({ element, rects }) => {
    const box = element.parentElement.closest('p, li, h1, h2, h3, address, .resume-entry-period, .resume-entry-title, .resume-entry-org, .resume-entry-role, .resume-entry-location')
    if (box) {
      const outer = box.getBoundingClientRect()
      if (rects.some(rect => rect.right > outer.right + 1.5 || rect.left < outer.left - 1.5)) issues.add(`runs out of .${[...box.classList].join('.') || box.tagName.toLowerCase()}: ${label(element)}`)
    }
    const page = element.closest('.resume-a4-page')?.getBoundingClientRect()
    if (page && rects.some(rect => rect.right > page.right + 1 || rect.left < page.left - 1)) issues.add(`off the page: ${label(element)}`)
  })
  for (let i = 0; i < placed.length; i += 1) {
    for (let j = i + 1; j < placed.length; j += 1) {
      if (placed[i].rects.some(a => placed[j].rects.some(b => hit(a, b)))) issues.add(`overlaps: ${label(placed[i].element)} × ${label(placed[j].element)}`)
    }
  }
  return [...issues]
}

/**
 * Moved elements (src/editor/elementMove.js): the guard that stops a drag must see every element as clear where it
 * sits, and must flag it when it is moved onto its section's heading line or off the page.
 */
export function findMoveGuardGaps(root) {
  const issues = []
  const page = root.querySelector('.resume-a4-page')
  if (!page) return issues
  const elements = [...page.querySelectorAll('[data-resume-element-id]')].filter(element => !element.querySelector('[data-resume-element-id]') && !element.closest('h2') && element.getClientRects().length)
  elements.forEach(element => {
    const box = moveBoxOf(element)
    const clashes = prepareMoveCheck(box)
    const at = (x, y) => { applyMove(box, { x, y }, 'check'); return clashes() }
    // moveStyle scales by --page-scale; this page prints at full size.
    if (at(0, 0)) issues.push(`moved: ${label(element)} counts as clashing where it already sits`)
    if (!at(-2000, 0)) issues.push(`moved: ${label(element)} off the page is not caught`)
    const heading = element.closest('.resume-section')?.querySelector('h2')
    // Onto the middle of its section heading (above it, or beside it in templates with a heading column).
    if (heading && heading.getBoundingClientRect().height > 2) {
      const target = heading.getBoundingClientRect()
      const from = box.getBoundingClientRect()
      if (!at(target.left + Math.min(target.width / 2, 20) - from.left, target.top + target.height / 2 - from.top - 4)) issues.push(`moved: ${label(element)} onto its heading is not caught`)
    }
    applyMove(box, { x: 0, y: 0 }, 'check')
  })
  return issues
}

function TextClashCheck() {
  const [results, setResults] = useState('Checking…')
  const run = () => {
    const lines = resumeTemplates.flatMap(template => [...findTextClashes(document.getElementById(template.id)), ...findMoveGuardGaps(document.getElementById(template.id))].map(issue => `${template.id}: ${issue}`))
    setResults(lines.length ? lines.join('\n') : `PASS: ${resumeTemplates.length} templates, no text out of place`)
  }
  useEffect(() => {
    // Fonts load, then names shrink to fit and pages paginate, before anything is measured.
    let timer = 0
    document.fonts.ready.then(() => { timer = window.setTimeout(run, 4000) })
    return () => window.clearTimeout(timer)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return <main style={{ padding: 24 }}>
    <h1>Resume text clash check</h1>
    <button type="button" onClick={run}>Check again</button>
    <pre id="results" role="status" style={{ whiteSpace: 'pre-wrap' }}>{results}</pre>
    {resumeTemplates.map(template => {
      const Template = template.component
      const presentation = { ...resolveResumePresentation(template, createResumePresentation(template.id)), sections, linkNames }
      return <section id={template.id} key={template.id} style={{ width: 826, margin: '24px 0' }}>
        <h2>{template.name}</h2>
        <Template resumeData={longResume} presentation={presentation} editorStyle={{ fontFamily: template.defaultTheme.fontFamily }} pageWidthOverride={794} readOnly />
      </section>
    })}
  </main>
}

createRoot(document.getElementById('root')).render(<TextClashCheck />)
