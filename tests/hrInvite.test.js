import assert from 'node:assert/strict'
import {
  addDays, buildCalendarFile, buildDraft, clockTime, defaultDetails, longDate, meetingPlatform, messageSummary, PURPOSES, replyByFor,
  todayIn, validateDetails, whenLabel, workingDayAfter, zonedToUtc, zoneName
} from '../shared/hrInvite.js'

// Monday 30 November 2026, 11:30 in India.
const now = Date.UTC(2026, 10, 30, 6, 0)
const sender = { fullName: 'Meera Iyer', jobTitle: 'HR Manager', email: 'meera@sunrise.example.com', phone: '+91 98200 11111' }
const context = { roleTitle: 'Staff Nurse, ICU', company: 'Sunrise Hospital', sender, candidatePhone: '+91 98450 00001', now }

// ---------- dates ----------
assert.equal(longDate('2026-12-08'), 'Tuesday, 8 December 2026')
assert.equal(clockTime('00:05'), '12:05 AM')
assert.equal(clockTime('12:00'), '12:00 PM')
assert.equal(clockTime('17:30'), '5:30 PM')
assert.equal(addDays('2026-12-31', 1), '2027-01-01')
assert.equal(workingDayAfter('2026-11-30', 3), '2026-12-03')         // Monday + 3 = Thursday
assert.equal(workingDayAfter('2026-12-02', 3), '2026-12-07')         // Wednesday + 3 = Saturday → Monday
assert.equal(replyByFor('2026-12-07', '2026-11-30'), '2026-12-04')   // two days before Monday is Saturday → Friday
assert.equal(replyByFor('2026-12-01', '2026-11-30'), '2026-11-30')   // never before today
assert.equal(new Date(zonedToUtc('2026-12-08', '11:00', 'Asia/Kolkata')).toISOString(), '2026-12-08T05:30:00.000Z')
assert.equal(new Date(zonedToUtc('2026-07-01', '09:00', 'Europe/London')).toISOString(), '2026-07-01T08:00:00.000Z')
assert.equal(new Date(zonedToUtc('2026-01-15', '09:00', 'America/New_York')).toISOString(), '2026-01-15T14:00:00.000Z')
assert.equal(todayIn('Asia/Kolkata', Date.UTC(2026, 10, 30, 20, 0)), '2026-12-01')   // already tomorrow in India
assert.equal(zoneName('Europe/London', Date.UTC(2026, 6, 1)), 'BST')
assert.equal(zoneName('Europe/London', Date.UTC(2026, 0, 1)), 'GMT')
assert.equal(zoneName('Asia/Kolkata'), 'IST')
assert.equal(meetingPlatform('https://meet.google.com/abc-defg-hij'), 'Google Meet')
assert.equal(meetingPlatform('https://us02web.zoom.us/j/123'), 'Zoom')
assert.equal(meetingPlatform('https://teams.microsoft.com/l/meetup-join/x'), 'Microsoft Teams')
assert.equal(meetingPlatform('https://video.example.org/room'), 'video.example.org')

// ---------- defaults ----------
const interview = defaultDetails('interview', context)
assert.equal(interview.date, '2026-12-03')
assert.equal(interview.time, '11:00')
assert.equal(interview.timeZone, 'Asia/Kolkata')
assert.equal(interview.replyBy, '2026-12-01')
assert.equal(interview.interviewer, 'Meera Iyer')
assert.equal(interview.callNumber, '+91 98450 00001')
assert.equal(interview.mode, 'in_person')
for (const purpose of PURPOSES) assert.equal(defaultDetails(purpose, context).role, 'Staff Nurse, ICU', purpose)

// ---------- checks ----------
const check = (purpose, details) => validateDetails(purpose, details, { now })
assert.deepEqual(Object.keys(check('interview', interview).errors), ['address'], 'in person needs an address')
const inPerson = { ...interview, address: 'Sunrise Hospital, 3rd floor, MG Road, Kochi 682016', directions: 'Use the staff entrance on Gate 2' }
assert.deepEqual(check('interview', inPerson).errors, {})
assert.match(check('interview', { ...inPerson, date: '2026-11-30', time: '09:00' }).errors.date, /passed/)
assert.equal(check('interview', { ...inPerson, date: '2026-11-30', time: '18:00' }).errors.date, undefined, 'later today is fine')
assert.match(check('interview', { ...inPerson, date: '2026-02-30' }).errors.date, /Choose the date/)
assert.match(check('interview', { ...inPerson, time: '25:00' }).errors.time, /start time/)
assert.match(check('interview', { ...inPerson, duration: 7 }).errors.duration, /how long/)
assert.match(check('interview', { ...inPerson, replyBy: '2026-12-05' }).errors.replyBy, /on or before/)
assert.match(check('interview', { ...inPerson, replyBy: '2026-11-20' }).errors.replyBy, /passed/)
assert.match(check('interview', { ...inPerson, mode: 'teleport' }).errors.mode, /how the interview/)
assert.match(check('interview', { ...inPerson, mode: 'video', link: 'javascript:alert(1)' }).errors.link, /https/)
assert.equal(check('interview', { ...inPerson, mode: 'video', link: 'meet.google.com/abc-defg-hij' }).value.link, 'https://meet.google.com/abc-defg-hij')
assert.match(check('interview', { ...inPerson, mode: 'phone', callNumber: '12' }).errors.callNumber, /number/)
assert.equal(check('interview', { ...inPerson, mode: 'video', link: 'https://meet.google.com/x' }).value.address, '', 'fields of other formats are dropped')
assert.deepEqual(check('interview', { ...inPerson, mode: 'video', link: 'https://meet.google.com/x' }).value.bring, [], 'nothing to bring to a video call')
assert.match(check('interview', { ...inPerson, role: ' ', company: '' }).errors.role, /job title/)
assert.match(check('interview', { ...inPerson, contactEmail: 'meera at sunrise' }).errors.contactEmail, /valid email/)
assert.match(check('nonsense', {}).errors.purpose, /Choose/)
const docs = defaultDetails('documents', context)
assert.match(check('documents', docs).errors.items, /at least one/)
assert.deepEqual(check('documents', { ...docs, items: ['Professional licence or registration'] }).errors, {})
assert.match(check('documents', { ...docs, items: ['x'], sendHow: 'link', uploadLink: 'ftp://files' }).errors.uploadLink, /https/)
assert.match(check('documents', { ...docs, items: ['x'], dueBy: '2026-11-01' }).errors.dueBy, /passed/)
assert.match(check('shortlisted', { ...defaultDetails('shortlisted', context), nextSteps: '' }).errors.nextSteps, /next/)

// ---------- drafts ----------
const noGaps = (draft, label) => {
  assert.ok(!/undefined|null|NaN|\[object/.test(draft.subject + draft.body), `${label}: no placeholders`)
  assert.ok(!/\n{3,}/.test(draft.body), `${label}: no empty gaps`)
  assert.ok(!/ {2,}/.test(draft.body.replace(/\n/g, '')), `${label}: no double spaces`)
  assert.ok(draft.body.endsWith('Meera Iyer\nHR Manager, Sunrise Hospital'), `${label}: signed`)
}
const nurse = buildDraft('interview', check('interview', inPerson).value, { name: 'Priya Nair' })
noGaps(nurse, 'in person')
assert.equal(nurse.subject, 'Interview invitation: Staff Nurse, ICU at Sunrise Hospital')
assert.ok(nurse.body.startsWith('Dear Priya,\n\nThank you for applying for the Staff Nurse, ICU role at Sunrise Hospital.'))
for (const line of ['Date: Thursday, 3 December 2026', 'Time: 11:00 AM – 11:45 AM IST (45 minutes)', 'Venue: Sunrise Hospital, 3rd floor', 'Directions: Use the staff entrance', 'Interviewer: Meera Iyer, HR Manager', '• A government photo ID', 'by Tuesday, 1 December 2026', 'contact Meera Iyer at meera@sunrise.example.com or +91 98200 11111', 'We look forward to meeting you.']) {
  assert.ok(nurse.body.includes(line), `in person draft has: ${line}`)
}

// A teacher's demo lesson (practical), with no optional details at all.
const teacher = check('interview', { ...inPerson, role: 'Mathematics Teacher', company: 'Green Valley School', mode: 'practical', address: 'Green Valley School, Baner, Pune', directions: '', interviewer: '', interviewerTitle: '', bring: [], replyBy: '', contactEmail: '', contactPhone: '' }).value
const demoLesson = buildDraft('interview', teacher, { name: 'Sneha Joshi' })
assert.equal(demoLesson.subject, 'Invitation to a practical test: Mathematics Teacher at Green Valley School')
assert.ok(demoLesson.body.includes('Place: Green Valley School, Baner, Pune'))
assert.ok(!demoLesson.body.includes('Interviewer:') && !demoLesson.body.includes('Please bring'))
assert.ok(demoLesson.body.includes('If you have any questions, simply reply to this email.'))
assert.ok(demoLesson.body.includes('by replying to this email. If this time'), 'no reply-by date sentence when none is set')
assert.ok(demoLesson.body.endsWith('HR Manager, Green Valley School'))

const video = buildDraft('interview', check('interview', { ...inPerson, mode: 'video', link: 'https://meet.google.com/abc-defg-hij', duration: 90 }).value, { name: 'Unnamed candidate' })
noGaps(video, 'video')
assert.ok(video.body.startsWith('Hello,'), 'no name → Hello')
assert.ok(video.body.includes('Join online (Google Meet): https://meet.google.com/abc-defg-hij'))
assert.ok(video.body.includes('(1 hour 30 minutes)'))
assert.ok(video.body.includes('We look forward to speaking with you.'))
assert.ok(!video.body.includes('Venue'))

const phone = buildDraft('interview', check('interview', { ...inPerson, mode: 'phone' }).value, { name: 'Ravi' })
assert.ok(phone.body.includes('We will call you on: +91 98450 00001') && phone.body.includes('a phone interview'))

const moved = check('reschedule', { ...inPerson, date: '2026-12-07', time: '15:30', reason: 'The interviewer is travelling that day.', previousLabel: 'Thu 3 Dec, 11:00 AM IST' }).value
const reschedule = buildDraft('reschedule', moved, { name: 'Priya Nair' })
noGaps(reschedule, 'reschedule')
assert.equal(reschedule.subject, 'New time for your interview: Staff Nurse, ICU at Sunrise Hospital')
assert.ok(reschedule.body.includes('The interviewer is travelling that day. The new time below replaces Thu 3 Dec, 11:00 AM IST. We are sorry for any inconvenience.'))
assert.ok(reschedule.body.includes('Date: Monday, 7 December 2026') && reschedule.body.includes('3:30 PM – 4:15 PM IST'))
assert.ok(reschedule.body.includes('confirm the new time'))

const shortlisted = buildDraft('shortlisted', check('shortlisted', defaultDetails('shortlisted', context)).value, { name: 'Priya Nair' })
noGaps(shortlisted, 'shortlisted')
assert.equal(shortlisted.subject, 'Your application for Staff Nurse, ICU at Sunrise Hospital: shortlisted')
assert.ok(shortlisted.body.includes('You can expect to hear from us by Monday, 7 December 2026.'))

const documents = buildDraft('documents', check('documents', { ...docs, items: ['Professional licence or registration', 'A government photo ID'], itemsOther: 'A medical fitness certificate' }).value, { name: 'Priya Nair' })
noGaps(documents, 'documents')
assert.ok(documents.body.includes('• Professional licence or registration\n• A government photo ID\n• A medical fitness certificate'))
assert.ok(documents.body.includes('Please reply to this email with them attached by Thursday, 3 December 2026.'))
const upload = buildDraft('documents', check('documents', { ...docs, items: ['x'], sendHow: 'link', uploadLink: 'https://files.example.com/drop' }).value, {})
assert.ok(upload.body.includes('upload them here: https://files.example.com/drop'))

// ---------- summary and calendar ----------
const summary = messageSummary('interview', check('interview', inPerson).value, '2026-11-30T06:00:00.000Z')
assert.deepEqual(summary, { purpose: 'interview', label: 'Invite sent', sentAt: '2026-11-30T06:00:00.000Z', interviewAt: '2026-12-03T05:30:00.000Z', whenLabel: 'Thu 3 Dec, 11:00 AM IST' })
assert.equal(messageSummary('documents', check('documents', { ...docs, items: ['x'] }).value, 'x').interviewAt, null)
assert.equal(whenLabel({}), '')

const ics = buildCalendarFile(check('interview', inPerson).value, { uid: 'abc', candidateName: 'Priya Nair', candidateEmail: 'priya@example.com', now })
assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n'))
for (const line of ['DTSTART:20261203T053000Z', 'DTEND:20261203T061500Z', 'SUMMARY:Interview: Staff Nurse\\, ICU at Sunrise Hospital', 'UID:abc@refile.hiring', 'ATTENDEE;CN=Priya Nair;ROLE=REQ-PARTICIPANT:mailto:priya@example.com']) assert.ok(ics.includes(line), line)
assert.ok(ics.split('\r\n').every(line => line.length <= 75), 'long lines are folded')

console.log('hrInvite: ok')
