// Emails from the HR portal to a shortlisted candidate: what each email is for, the details HR sets, the checks on
// them, the drafted text and the calendar file. One definition for the email dialog (src/hr/InviteDialog.jsx) and the
// server (server/routes/hr.routes.js), which checks the same details again before it records the email.
// Every list and default here must suit any career (nurses, teachers, drivers, chefs), not only office or tech jobs.
import { linkHost, safeLinkUrl } from './hrContacts.js'

export const PURPOSES = Object.freeze(['interview', 'shortlisted', 'documents', 'reschedule'])
export const PURPOSE_INFO = Object.freeze({
  interview: { label: 'Interview invitation', blurb: 'Invite them to an interview or a practical test, with the date, time and place.', send: 'Send invite', sent: 'Invite sent' },
  shortlisted: { label: 'Shortlist confirmation', blurb: 'Tell them they made the shortlist and what happens next.', send: 'Send email', sent: 'Told shortlisted' },
  documents: { label: 'Request documents', blurb: 'Ask for certificates, ID, references or work samples before the next step.', send: 'Send request', sent: 'Documents requested' },
  reschedule: { label: 'Reschedule interview', blurb: 'Move the interview you already sent to a new date or time.', send: 'Send new time', sent: 'Interview moved' }
})
const SCHEDULED = new Set(['interview', 'reschedule'])
export const isScheduled = purpose => SCHEDULED.has(purpose)

export const INTERVIEW_MODES = Object.freeze({ in_person: 'In person', video: 'Video call', phone: 'Phone call', practical: 'Practical test or demo' })
const MODE_PHRASE = { in_person: 'an in-person interview', video: 'a video interview', phone: 'a phone interview', practical: 'a practical test' }
const MODE_NOUN = { in_person: 'interview', video: 'video interview', phone: 'phone interview', practical: 'practical test' }
export const DURATIONS = Object.freeze([15, 20, 30, 45, 60, 90, 120, 180])
// [IANA zone, fixed short name or null (named by the date, e.g. GMT/BST), label]
export const TIME_ZONES = Object.freeze([
  ['Asia/Kolkata', 'IST', 'India (IST)'], ['Asia/Dubai', 'GST', 'Gulf (GST)'], ['Asia/Singapore', 'SGT', 'Singapore (SGT)'],
  ['Europe/London', null, 'UK (London)'], ['America/New_York', null, 'US Eastern'], ['UTC', 'UTC', 'UTC']
])
export const BRING_ITEMS = Object.freeze(['A government photo ID', 'Two printed copies of your resume', 'Original certificates, with a copy of each', 'Your portfolio or work samples', 'Names and phone numbers of two references'])
export const DOCUMENT_ITEMS = Object.freeze(['Educational certificates and mark sheets', 'Experience or relieving letters from past employers', 'A government photo ID', 'Your last three salary slips', 'Professional licence or registration', 'Portfolio or work samples', 'Names and contact details of two references'])

export const LIMITS = Object.freeze({ subject: 200, body: 5000, note: 600, address: 300, text: 120 })
const DATE = /^\d{4}-\d{2}-\d{2}$/
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const text = (value, max = LIMITS.text) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : ''
const list = (value, max = 12) => Array.isArray(value) ? [...new Set(value.map(item => text(item, 160)).filter(Boolean))].slice(0, max) : []

// ---------- dates and times ----------

const partsOf = date => DATE.test(date ?? '') ? date.split('-').map(Number) : null
const validDate = date => {
  const parts = partsOf(date)
  if (!parts) return false
  const check = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]))
  return check.getUTCFullYear() === parts[0] && check.getUTCMonth() === parts[1] - 1 && check.getUTCDate() === parts[2]
}

/** How far the zone is ahead of UTC at that instant, in ms. */
function offsetAt(ms, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(ms))
  const get = type => Number(parts.find(part => part.type === type).value)
  return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second')) - Math.floor(ms / 1000) * 1000
}

/** The instant (ms) of a wall-clock date and time in a zone: ('2026-12-08', '11:00', 'Asia/Kolkata'). */
export function zonedToUtc(date, time, timeZone) {
  const [year, month, day] = partsOf(date)
  const [hour, minute] = time.split(':').map(Number)
  const guess = Date.UTC(year, month - 1, day, hour, minute)
  const first = guess - offsetAt(guess, timeZone)
  return guess - offsetAt(first, timeZone)
}

/** Today's date ('YYYY-MM-DD') in a zone. */
export function todayIn(timeZone, now = Date.now()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now))
}

/** A date moved by whole days: addDays('2026-12-08', -2) = '2026-12-06'. */
export function addDays(date, days) {
  const [year, month, day] = partsOf(date)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

const weekday = date => { const [y, m, d] = partsOf(date); return new Date(Date.UTC(y, m - 1, d)).getUTCDay() }
/** The next working day (Monday to Friday) at least `days` after `date`. */
export function workingDayAfter(date, days) {
  let next = addDays(date, days)
  while ([0, 6].includes(weekday(next))) next = addDays(next, 1)
  return next
}

/** 'Tuesday, 8 December 2026' */
export function longDate(date) {
  const [year, month, day] = partsOf(date)
  return `${WEEKDAYS[weekday(date)]}, ${day} ${MONTHS[month - 1]} ${year}`
}
/** 'Tue 8 Dec' */
export const shortDate = date => { const [, month, day] = partsOf(date); return `${WEEKDAYS[weekday(date)].slice(0, 3)} ${day} ${MONTHS[month - 1].slice(0, 3)}` }
/** '11:00' → '11:00 AM' */
export function clockTime(time) {
  const [hour, minute] = time.split(':').map(Number)
  return `${((hour + 11) % 12) + 1}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`
}
const addMinutes = (time, minutes) => {
  const [hour, minute] = time.split(':').map(Number)
  const total = (hour * 60 + minute + minutes) % (24 * 60)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}
/** 'IST', or the name the zone uses on that date ('GMT' or 'BST', 'EST' or 'EDT'). */
export function zoneName(timeZone, at = Date.now()) {
  const fixed = TIME_ZONES.find(([zone]) => zone === timeZone)?.[1]
  if (fixed) return fixed
  const locale = timeZone.startsWith('Europe/') ? 'en-GB' : 'en-US'
  return new Intl.DateTimeFormat(locale, { timeZone, timeZoneName: 'short' }).formatToParts(new Date(at)).find(part => part.type === 'timeZoneName')?.value ?? timeZone
}
const durationText = minutes => minutes < 60 ? `${minutes} minutes` : minutes % 60 ? `${Math.floor(minutes / 60)} hour${minutes >= 120 ? 's' : ''} ${minutes % 60} minutes` : `${minutes / 60} hour${minutes === 60 ? '' : 's'}`

/** 'Google Meet' for a meet.google.com link, and so on; otherwise the site. */
export function meetingPlatform(url) {
  const host = linkHost(url)
  if (!host) return ''
  if (host === 'meet.google.com') return 'Google Meet'
  if (host === 'zoom.us' || host.endsWith('.zoom.us')) return 'Zoom'
  if (host.startsWith('teams.') && /microsoft|live/.test(host)) return 'Microsoft Teams'
  if (host.endsWith('webex.com')) return 'Webex'
  if (host === 'whereby.com') return 'Whereby'
  if (host === 'meet.jit.si') return 'Jitsi Meet'
  return host
}

// ---------- defaults ----------

/**
 * Details to start the form with. context: { roleTitle, company, sender: { fullName, jobTitle, email, phone },
 * candidatePhone, timeZone, now, previous } where previous is the last interview's details (for a reschedule).
 */
export function defaultDetails(purpose, context = {}) {
  const timeZone = context.previous?.timeZone || context.timeZone || 'Asia/Kolkata'
  const today = todayIn(timeZone, context.now)
  const sender = context.sender ?? {}
  const base = {
    role: text(context.roleTitle), company: text(context.company), senderName: text(sender.fullName), senderTitle: text(sender.jobTitle),
    contactEmail: text(sender.email, 254), contactPhone: text(sender.phone, 40), note: ''
  }
  if (purpose === 'shortlisted') return { ...base, nextSteps: 'Our team will contact you to arrange an interview.', expectBy: workingDayAfter(today, 5) }
  if (purpose === 'documents') return { ...base, items: [], itemsOther: '', dueBy: workingDayAfter(today, 3), sendHow: 'reply', uploadLink: '' }
  const previous = purpose === 'reschedule' ? context.previous ?? {} : {}
  const date = workingDayAfter(today, 3)
  return {
    ...base,
    mode: previous.mode || 'in_person', date, time: '11:00', duration: previous.duration || 45, timeZone,
    address: previous.address || '', directions: previous.directions || '', link: previous.link || '', callNumber: previous.callNumber || text(context.candidatePhone, 40),
    interviewer: previous.interviewer ?? base.senderName, interviewerTitle: previous.interviewerTitle ?? base.senderTitle,
    bring: previous.bring ?? (previous.mode ? [] : [BRING_ITEMS[0], BRING_ITEMS[1]]), bringOther: previous.bringOther || '',
    replyBy: replyByFor(date, today), reason: '',
    previousLabel: purpose === 'reschedule' && context.previous?.date ? whenLabel(context.previous) : ''
  }
}

/** Two working days before the interview, but never before today. */
export function replyByFor(date, today) {
  let reply = addDays(date, -2)
  while ([0, 6].includes(weekday(reply))) reply = addDays(reply, -1)
  return reply < today ? today : reply
}

// ---------- checks ----------

/**
 * Cleans and checks the details for one purpose. Returns { value, errors } with errors keyed by field name, so the
 * dialog can show each one beside its field. `now` (ms) decides what "in the past" means.
 */
export function validateDetails(purpose, input = {}, { now = Date.now() } = {}) {
  const errors = {}
  if (!PURPOSES.includes(purpose)) return { value: null, errors: { purpose: 'Choose what this email is for.' } }
  const value = {
    role: text(input.role), company: text(input.company), senderName: text(input.senderName, 80), senderTitle: text(input.senderTitle, 80),
    contactEmail: text(input.contactEmail, 254), contactPhone: text(input.contactPhone, 40), note: text(input.note, LIMITS.note)
  }
  if (!value.role) errors.role = 'Enter the job title.'
  if (!value.company) errors.company = 'Enter the company name.'
  if (!value.senderName) errors.senderName = 'Enter who the email is from.'
  if (value.contactEmail && !EMAIL.test(value.contactEmail)) errors.contactEmail = 'Enter a valid email address, or leave it empty.'
  if (value.contactPhone && !/^\+?[0-9][0-9 ()-]{6,}$/.test(value.contactPhone)) errors.contactPhone = 'Enter a phone number, or leave it empty.'

  if (purpose === 'shortlisted') {
    value.nextSteps = text(input.nextSteps, 500)
    value.expectBy = validDate(input.expectBy) ? input.expectBy : ''
    if (!value.nextSteps) errors.nextSteps = 'Say what happens next.'
    if (input.expectBy && !value.expectBy) errors.expectBy = 'Choose a date, or leave it empty.'
    else if (value.expectBy && value.expectBy < todayIn('Asia/Kolkata', now) && value.expectBy < todayIn('UTC', now)) errors.expectBy = 'This date has passed.'
    return { value, errors }
  }

  if (purpose === 'documents') {
    value.items = list(input.items)
    value.itemsOther = text(input.itemsOther, 300)
    value.dueBy = validDate(input.dueBy) ? input.dueBy : ''
    value.sendHow = input.sendHow === 'link' ? 'link' : 'reply'
    value.uploadLink = value.sendHow === 'link' ? safeLinkUrl(input.uploadLink) : ''
    if (!value.items.length && !value.itemsOther) errors.items = 'Choose at least one document, or describe what you need.'
    if (!value.dueBy) errors.dueBy = 'Choose the date to send them by.'
    else if (value.dueBy < todayIn('Asia/Kolkata', now) && value.dueBy < todayIn('UTC', now)) errors.dueBy = 'This date has passed.'
    if (value.sendHow === 'link' && !value.uploadLink) errors.uploadLink = 'Paste an upload link that starts with https://.'
    return { value, errors }
  }

  // interview or reschedule
  value.mode = Object.hasOwn(INTERVIEW_MODES, input.mode) ? input.mode : ''
  value.timeZone = TIME_ZONES.some(([zone]) => zone === input.timeZone) ? input.timeZone : 'Asia/Kolkata'
  value.date = validDate(input.date) ? input.date : ''
  value.time = TIME.test(input.time ?? '') ? input.time : ''
  value.duration = DURATIONS.includes(Number(input.duration)) ? Number(input.duration) : 0
  value.address = ['in_person', 'practical'].includes(value.mode) ? text(input.address, LIMITS.address) : ''
  value.directions = ['in_person', 'practical'].includes(value.mode) ? text(input.directions, 200) : ''
  value.link = value.mode === 'video' ? safeLinkUrl(input.link) : ''
  value.callNumber = value.mode === 'phone' ? text(input.callNumber, 40) : ''
  value.interviewer = text(input.interviewer, 80)
  value.interviewerTitle = text(input.interviewerTitle, 80)
  value.bring = value.mode === 'phone' || value.mode === 'video' ? [] : list(input.bring, 8)
  value.bringOther = value.mode === 'phone' || value.mode === 'video' ? '' : text(input.bringOther, 200)
  value.replyBy = validDate(input.replyBy) ? input.replyBy : ''
  value.reason = purpose === 'reschedule' ? text(input.reason, 200) : ''
  value.previousLabel = purpose === 'reschedule' ? text(input.previousLabel, 80) : ''

  if (!value.mode) errors.mode = 'Choose how the interview happens.'
  if (!value.date) errors.date = 'Choose the date.'
  if (!value.time) errors.time = 'Choose the start time.'
  if (!value.duration) errors.duration = 'Choose how long it lasts.'
  if (value.date && value.time && zonedToUtc(value.date, value.time, value.timeZone) <= now) errors.date = 'This time has already passed. Choose a later date or time.'
  if (['in_person', 'practical'].includes(value.mode) && !value.address) errors.address = 'Enter the address where they should come.'
  if (value.mode === 'video' && !value.link) errors.link = 'Paste the meeting link, starting with https://.'
  if (value.mode === 'phone' && (value.callNumber.replace(/\D/g, '').length < 7)) errors.callNumber = 'Enter the number you will call.'
  if (input.replyBy && !value.replyBy) errors.replyBy = 'Choose a date, or leave it empty.'
  else if (value.replyBy && value.date && value.replyBy > value.date) errors.replyBy = 'Ask for a reply on or before the interview date.'
  else if (value.replyBy && value.replyBy < todayIn(value.timeZone, now)) errors.replyBy = 'This date has passed.'
  return { value, errors }
}

// ---------- the draft ----------

const firstName = name => {
  const first = String(name ?? '').trim().split(/\s+/)[0]?.replace(/[^\p{L}'’-]/gu, '')
  return first && !/^(unnamed|candidate)$/i.test(first) ? first : ''
}
const bullets = items => items.map(item => `• ${item}`).join('\n')
const join = blocks => blocks.filter(block => block && block.trim()).join('\n\n')

function contactLine(details) {
  const ways = [details.contactEmail, details.contactPhone].filter(Boolean)
  if (!ways.length) return 'If you have any questions, simply reply to this email.'
  return `If you have any questions, contact ${details.senderName || 'us'} at ${ways.join(' or ')}.`
}
function signature(details) {
  return ['Kind regards,', details.senderName, [details.senderTitle, details.company].filter(Boolean).join(', ')].filter(Boolean).join('\n')
}

/** 'Tue 8 Dec, 11:00 AM IST' for an interview's details. */
export function whenLabel(details) {
  if (!details?.date || !details?.time) return ''
  const zone = details.timeZone || 'Asia/Kolkata'
  return `${shortDate(details.date)}, ${clockTime(details.time)} ${zoneName(zone, zonedToUtc(details.date, details.time, zone))}`
}

function scheduleBlock(details) {
  const zone = zoneName(details.timeZone, zonedToUtc(details.date, details.time, details.timeZone))
  const lines = [
    `Date: ${longDate(details.date)}`,
    `Time: ${clockTime(details.time)} – ${clockTime(addMinutes(details.time, details.duration))} ${zone} (${durationText(details.duration)})`,
    `Format: ${INTERVIEW_MODES[details.mode]}`
  ]
  if (details.address) lines.push(`${details.mode === 'practical' ? 'Place' : 'Venue'}: ${details.address}`)
  if (details.directions) lines.push(`Directions: ${details.directions}`)
  if (details.link) lines.push(`Join online${meetingPlatform(details.link) ? ` (${meetingPlatform(details.link)})` : ''}: ${details.link}`)
  if (details.callNumber) lines.push(`We will call you on: ${details.callNumber}`)
  if (details.interviewer) lines.push(`${details.mode === 'practical' ? 'With' : 'Interviewer'}: ${[details.interviewer, details.interviewerTitle].filter(Boolean).join(', ')}`)
  return lines.join('\n')
}

function preparation(details) {
  const bring = [...details.bring, ...(details.bringOther ? [details.bringOther] : [])]
  const what = bring.length ? `Please bring:\n${bullets(bring)}` : ''
  const how = {
    in_person: `Please arrive about 10 minutes early and ask for ${details.interviewer || details.senderName || 'us'} at reception.`,
    practical: `Please arrive about 10 minutes early and ask for ${details.interviewer || details.senderName || 'us'}. Wear clothes suitable for the task.`,
    video: 'Please join from a quiet place with a steady internet connection, and test your camera and microphone beforehand.',
    phone: 'Please keep your phone with you and be somewhere quiet at that time.'
  }[details.mode]
  return join([what, how])
}

/**
 * { subject, body } for an email. candidate: { name }. details: as validateDetails returns them. The text is plain,
 * reads like a person wrote it, and leaves out any line whose detail is empty.
 */
export function buildDraft(purpose, details, candidate = {}) {
  const hello = firstName(candidate.name) ? `Dear ${firstName(candidate.name)},` : 'Hello,'
  const at = `the ${details.role} role at ${details.company}`
  const note = details.note || ''

  if (purpose === 'shortlisted') {
    return {
      subject: `Your application for ${details.role} at ${details.company}: shortlisted`,
      body: join([
        hello,
        `Thank you for applying for ${at}. We are pleased to let you know that you have been shortlisted for the next stage of our selection process.`,
        `What happens next: ${details.nextSteps}${details.expectBy ? ` You can expect to hear from us by ${longDate(details.expectBy)}.` : ''}`,
        'There is nothing you need to do right now. If your contact details or availability change, please reply to this email to let us know.',
        note, contactLine(details), signature(details)
      ])
    }
  }

  if (purpose === 'documents') {
    const items = [...details.items, ...(details.itemsOther ? [details.itemsOther] : [])]
    const how = details.sendHow === 'link' ? `upload them here: ${details.uploadLink}` : 'reply to this email with them attached'
    return {
      subject: `Documents needed for your application: ${details.role} at ${details.company}`,
      body: join([
        hello,
        `Thank you for your interest in ${at}. To move your application to the next stage, we need the following from you:`,
        bullets(items),
        `Please ${how} by ${longDate(details.dueBy)}. Clear scans or photos are fine (PDF or JPG).`,
        note, contactLine(details), signature(details)
      ])
    }
  }

  const reschedule = purpose === 'reschedule'
  const noun = MODE_NOUN[details.mode]
  const subject = reschedule
    ? `New time for your ${noun}: ${details.role} at ${details.company}`
    : details.mode === 'practical' ? `Invitation to a practical test: ${details.role} at ${details.company}` : `Interview invitation: ${details.role} at ${details.company}`
  const opening = reschedule
    ? [`We need to change the time of your ${noun} for ${at}.`, details.reason, details.previousLabel ? `The new time below replaces ${details.previousLabel}.` : '', 'We are sorry for any inconvenience.'].filter(Boolean).join(' ')
    : `Thank you for applying for ${at}. We enjoyed reading your application and would like to invite you to ${MODE_PHRASE[details.mode]}.`
  const confirm = `Please ${reschedule ? 'confirm the new time' : 'confirm that you can attend'} by replying to this email${details.replyBy ? ` by ${longDate(details.replyBy)}` : ''}. If this time does not suit you, reply with two or three times that do and we will do our best to find another slot.`
  const close = details.mode === 'in_person' || details.mode === 'practical' ? 'We look forward to meeting you.' : 'We look forward to speaking with you.'
  return { subject, body: join([hello, opening, scheduleBlock(details), preparation(details), confirm, note, contactLine(details), close, signature(details)]) }
}

/** What the Shortlisted page shows about the last email: { purpose, label, when, interviewAt, whenLabel }. */
export function messageSummary(purpose, details, sentAt) {
  const scheduled = isScheduled(purpose) && details.date && details.time
  return {
    purpose,
    label: PURPOSE_INFO[purpose].sent,
    sentAt,
    interviewAt: scheduled ? new Date(zonedToUtc(details.date, details.time, details.timeZone)).toISOString() : null,
    whenLabel: scheduled ? whenLabel(details) : ''
  }
}

// ---------- calendar file ----------

const icsText = value => String(value ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
const icsTime = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
/** Lines longer than 75 bytes are folded, as the calendar format requires. */
const fold = line => {
  const out = []
  let rest = line
  while (rest.length > 74) { out.push(rest.slice(0, 74)); rest = ` ${rest.slice(74)}` }
  out.push(rest)
  return out.join('\r\n')
}

/** An .ics file for an interview, so the candidate (and HR) can add it to a calendar. */
export function buildCalendarFile(details, { uid, candidateName = '', candidateEmail = '', now = Date.now() } = {}) {
  const start = zonedToUtc(details.date, details.time, details.timeZone)
  const end = start + details.duration * 60_000
  const summary = `${details.mode === 'practical' ? 'Practical test' : 'Interview'}: ${details.role} at ${details.company}`
  const where = details.address || details.link || (details.callNumber ? `Phone call to ${details.callNumber}` : '')
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Refile Hiring//Interview//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid || `${start}-${Math.random().toString(36).slice(2)}`}@refile.hiring`,
    `DTSTAMP:${icsTime(now)}`, `DTSTART:${icsTime(start)}`, `DTEND:${icsTime(end)}`,
    `SUMMARY:${icsText(summary)}`,
    where ? `LOCATION:${icsText(where)}` : '',
    `DESCRIPTION:${icsText([candidateName ? `With ${candidateName}` : '', details.interviewer ? `Interviewer: ${details.interviewer}` : '', details.link ? `Join: ${details.link}` : ''].filter(Boolean).join('\n'))}`,
    details.link ? `URL:${details.link}` : '',
    details.contactEmail ? `ORGANIZER;CN=${icsText(details.senderName)}:mailto:${details.contactEmail}` : '',
    candidateEmail ? `ATTENDEE;CN=${icsText(candidateName)};ROLE=REQ-PARTICIPANT:mailto:${candidateEmail}` : '',
    'END:VEVENT', 'END:VCALENDAR'
  ].filter(Boolean)
  return `${lines.map(fold).join('\r\n')}\r\n`
}
