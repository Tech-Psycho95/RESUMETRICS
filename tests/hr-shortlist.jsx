// Fixture for /hr/shortlisted without sign-in: the shortlist and email requests are answered here with made-up people
// from several careers. ?state=full (default) | empty | error. Check at desktop width and at phone width (≤ 700px),
// then open Email on a row and walk the three steps (Thomas Mathew already has an invite, so he can be rescheduled).
import React from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import '../src/styles.css'
import '../src/hr/hr.css'
import HrShortlist from '../src/hr/HrShortlist.jsx'
import { HrSessionContext } from '../src/hr/HrApp.jsx'
import { messageSummary } from '../shared/hrInvite.js'

const state = new URLSearchParams(window.location.search).get('state') || 'full'
const day = offset => new Date(Date.UTC(2026, 10, 30 - offset, 10)).toISOString()

const openings = [
  { id: 'opening-nurse-0001', title: 'Staff Nurse, ICU', location: 'Kochi', employmentType: 'Full-time', status: 'open' },
  { id: 'opening-teach-0002', title: 'Mathematics Teacher (Grades 8–10)', location: 'Pune', employmentType: 'Full-time', status: 'open' },
  { id: 'opening-front-0003', title: 'Frontend Developer (React)', location: 'Pune-hybrid', employmentType: 'Full-time', status: 'closed' },
  { id: 'opening-chef-00004', title: 'Sous Chef', location: 'Goa', employmentType: 'Full-time', status: 'open' }
]
const person = (openingId, name, extra) => ({ id: `${name.toLowerCase().replace(/\W+/g, '-')}-id`, openingId, name, headline: '', score: 70, rank: 1, rankOf: 12, decidedAt: day(1), fileName: `${name}.pdf`, email: '', phone: '', location: '', links: [], ...extra })
const candidates = [
  person('opening-nurse-0001', 'Priya Nair', { headline: 'Registered Nurse, critical care', score: 88, rank: 1, rankOf: 14, decidedAt: day(0), email: 'priya.nair@example.com', phone: '+91 98450 00001', location: 'Kochi, Kerala', links: [{ label: 'Nursing council record', url: 'https://registry.example.com/rn/48213' }] }),
  person('opening-nurse-0001', 'Thomas Mathew', { headline: 'ICU Nurse', score: 81, rank: 2, rankOf: 14, decidedAt: day(2), email: 'thomas.mathew@example.com', phone: '', location: 'Thrissur', messageCount: 1, lastMessage: { purpose: 'interview', label: 'Invite sent', sentAt: day(1), interviewAt: '2026-12-08T05:30:00.000Z', whenLabel: 'Tue 8 Dec, 11:00 AM IST' } }),
  person('opening-teach-0002', 'Sneha Joshi', { headline: 'Maths teacher, CBSE', score: 92, rank: 1, rankOf: 9, decidedAt: day(1), email: 'sneha.joshi@example.com', phone: '+91 90000 22202', location: 'Pune, Maharashtra', links: [{ label: 'Demo lessons', url: 'https://sneha-teaches.example.com/lessons' }, { label: 'Lesson plans', url: 'https://sneha-teaches.example.com/plans' }] }),
  person('opening-front-0003', 'Ananya Kulkarni', { headline: 'Frontend Engineer', score: 86, rank: 1, rankOf: 3, decidedAt: day(5), email: 'ananya.kulkarni@example.com', phone: '+91 90000 11101', location: 'Pune, India', links: [{ label: 'Portfolio', url: 'https://ananya-kulkarni.example.com/' }] }),
  person('opening-chef-00004', 'Farhan Shaikh-Venkataraman', { headline: 'Sous chef, coastal and continental kitchens', score: 74, rank: 3, rankOf: 21, decidedAt: day(3), email: 'farhan.shaikh.venkataraman.longaddress@example.com', phone: '+91 90000 33303', location: 'Panaji, Goa', links: [{ label: 'Menu portfolio', url: 'https://farhan-cooks.example.com/menus' }, { label: 'example.com', url: 'https://example.com/press/farhan' }] }),
  person('opening-chef-00004', 'Unnamed resume', { headline: '', score: 66, rank: 5, rankOf: 21, decidedAt: day(4), email: '', phone: '+91 90000 44404' })
]

const account = { email: 'meera@sunrise.example.com', plan: 'pro', details: { fullName: 'Meera Iyer', jobTitle: 'HR Manager', companyName: 'Sunrise Hospital', phone: '+91 98200 11111' } }
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const history = { 'thomas-mathew-id': [{ id: 'm1', purpose: 'interview', to: 'thomas.mathew@example.com', subject: 'Interview invitation: Staff Nurse, ICU at Sunrise Hospital', body: 'Dear Thomas, ...', calendar: true, delivery: { mode: 'demo', status: 'recorded' }, createdAt: day(1), details: { mode: 'in_person', date: '2026-12-08', time: '11:00', duration: 45, timeZone: 'Asia/Kolkata', address: 'Sunrise Hospital, 3rd floor, MG Road, Kochi', interviewer: 'Meera Iyer', interviewerTitle: 'HR Manager', bring: ['A government photo ID'] } }] }

const realFetch = window.fetch.bind(window)
window.fetch = async (input, init) => {
  const url = String(input)
  const messages = /\/candidates\/([^/]+)\/messages$/.exec(url)
  if (messages && init?.method === 'POST') {
    const email = JSON.parse(init.body)
    await new Promise(resolve => setTimeout(resolve, 400))
    const message = { id: `m${Date.now()}`, ...email, to: email.to || candidates.find(row => row.id === messages[1])?.email, delivery: { mode: 'demo', status: 'recorded' }, createdAt: new Date().toISOString() }
    ;(history[messages[1]] ??= []).unshift(message)
    return json({ ok: true, message, lastMessage: messageSummary(email.purpose, email.details, message.createdAt) }, 201)
  }
  if (messages) return json({ ok: true, messages: history[messages[1]] ?? [] })
  if (!url.includes('/api/hr/shortlist')) return realFetch(input, init)
  await new Promise(resolve => setTimeout(resolve, 250))
  if (state === 'error') return new Response(JSON.stringify({ ok: false, error: 'Could not load the shortlist. Please try again.' }), { status: 500, headers: { 'Content-Type': 'application/json' } })
  const body = state === 'empty' ? { ok: true, openings, candidates: [] } : { ok: true, openings, candidates }
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
}

createRoot(document.getElementById('root')).render(
  <HrSessionContext.Provider value={{ account }}><MemoryRouter initialEntries={['/hr/shortlisted']}>
    <div className="hr-app"><main className="hr-main">
      <Routes>
        <Route path="/hr/shortlisted" element={<HrShortlist />} />
        <Route path="*" element={<p style={{ padding: 40 }}>Left the shortlist (a link worked). <a href={window.location.href}>Back</a></p>} />
      </Routes>
    </main></div>
  </MemoryRouter></HrSessionContext.Provider>
)
