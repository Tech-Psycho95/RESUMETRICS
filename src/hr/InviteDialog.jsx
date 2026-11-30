import { useEffect, useMemo, useRef, useState } from 'react'
import { isEmail } from '../../shared/hrContacts.js'
import {
  BRING_ITEMS, buildCalendarFile, buildDraft, defaultDetails, DOCUMENT_ITEMS, DURATIONS, INTERVIEW_MODES, isScheduled, LIMITS,
  meetingPlatform, PURPOSE_INFO, PURPOSES, replyByFor, TIME_ZONES, todayIn, validateDetails
} from '../../shared/hrInvite.js'
import { Field } from './HrDetailsFields.jsx'
import { hrApi } from './hrApi.js'
import { Icon } from './hrUi.jsx'

const STEPS = [['purpose', 'Purpose'], ['details', 'Details'], ['review', 'Review']]
const PURPOSE_ICON = { interview: 'calendar', shortlisted: 'shortlist', documents: 'document', reschedule: 'clock' }
const DETAIL_FIELDS = new Set(['role', 'company', 'senderName', 'senderTitle', 'contactEmail', 'contactPhone', 'note', 'nextSteps', 'expectBy', 'items', 'itemsOther', 'dueBy', 'sendHow', 'uploadLink', 'mode', 'date', 'time', 'duration', 'timeZone', 'address', 'directions', 'link', 'callNumber', 'interviewer', 'interviewerTitle', 'bring', 'bringOther', 'replyBy', 'reason'])
const durationLabel = minutes => minutes < 60 ? `${minutes} min` : minutes % 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes / 60} h`

/** Saves text as a file in the browser. */
function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Tick boxes for a fixed list plus the items already chosen. */
function Checklist({ name, options, value, onChange }) {
  const toggle = item => onChange(value.includes(item) ? value.filter(entry => entry !== item) : [...value, item])
  return <div className="hr-inv-checks" role="group" aria-label={name}>
    {options.map(item => <label key={item} className="hr-check"><input type="checkbox" checked={value.includes(item)} onChange={() => toggle(item)} />{item}</label>)}
  </div>
}

/**
 * The guided email to a shortlisted candidate: what it is for, the details, then the drafted email to review and
 * edit. "Send" records it (demo mode: nothing is delivered). candidate: { id, name, email }. opening: { id, title }.
 * account: the HR account (sender and company). lastMessage: the candidate's last email summary, if any.
 */
export default function InviteDialog({ opening, candidate, account, lastMessage, initialPurpose = null, onClose, onSent }) {
  const [step, setStep] = useState(initialPurpose ? 'details' : 'purpose')
  const [purpose, setPurpose] = useState(initialPurpose)
  const [details, setDetails] = useState(null)
  const [errors, setErrors] = useState({})
  const [draft, setDraft] = useState({ subject: '', body: '' })
  const [edited, setEdited] = useState(false)
  const [to, setTo] = useState(isEmail(candidate.email) ? candidate.email : '')
  const [calendar, setCalendar] = useState(true)
  const [replyTouched, setReplyTouched] = useState(false)
  const [previous, setPrevious] = useState(null)
  const [sending, setSending] = useState(false)
  const [problem, setProblem] = useState('')
  const [sent, setSent] = useState(null)
  const closeRef = useRef(null)

  const sender = useMemo(() => ({ fullName: account?.details?.fullName ?? '', jobTitle: account?.details?.jobTitle ?? '', email: account?.email ?? '', phone: account?.details?.phone ?? '' }), [account])
  const canReschedule = isScheduled(lastMessage?.purpose)
  const lockedEmail = isEmail(candidate.email)

  useEffect(() => { closeRef.current?.focus() }, [])
  useEffect(() => {
    const onKey = event => { if (event.key === 'Escape' && !sending) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, sending])

  // The last interview's details, so a reschedule starts from them.
  useEffect(() => {
    if (!canReschedule) return undefined
    let live = true
    hrApi.listMessages(opening.id, candidate.id).then(messages => {
      if (live) setPrevious(messages.find(message => isScheduled(message.purpose))?.details ?? null)
    }).catch(() => live && setPrevious({}))
    return () => { live = false }
  }, [canReschedule, opening.id, candidate.id])

  const start = chosen => {
    setPurpose(chosen)
    setDetails(defaultDetails(chosen, { roleTitle: opening.title, company: account?.details?.companyName ?? '', sender, candidatePhone: candidate.phone, previous: chosen === 'reschedule' ? previous : null }))
    setErrors({})
    setReplyTouched(false)
    setEdited(false)
    setStep('details')
  }
  // Opened straight on a purpose (e.g. "Reschedule"): fill the form once the previous details are known.
  useEffect(() => { if (initialPurpose && !details && (initialPurpose !== 'reschedule' || previous)) start(initialPurpose) }) // eslint-disable-line react-hooks/exhaustive-deps

  const set = (key, value) => setDetails(current => {
    const next = { ...current, [key]: value }
    // Until HR sets it, the reply-by date follows the interview date.
    if (key === 'date' && !replyTouched && value) next.replyBy = replyByFor(value, todayIn(current.timeZone))
    return next
  })
  const input = (key, extra = {}) => ({ id: `inv-${key}`, value: details?.[key] ?? '', onChange: event => set(key, event.target.value), 'aria-invalid': errors[key] ? 'true' : undefined, ...extra })

  // The form is long: bring the first field with a problem into view and put the cursor in it.
  const showFirstProblem = () => requestAnimationFrame(() => {
    const field = document.querySelector('.hr-modal--invite [aria-invalid="true"], .hr-modal--invite .has-error input')
    field?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    field?.focus({ preventScroll: true })
  })
  const toReview = () => {
    const { value, errors: found } = validateDetails(purpose, details)
    setErrors(found)
    if (Object.keys(found).length) return showFirstProblem()
    if (!edited) setDraft(buildDraft(purpose, value, candidate))
    setStep('review')
  }
  const rebuild = () => {
    const { value } = validateDetails(purpose, details)
    setDraft(buildDraft(purpose, value, candidate))
    setEdited(false)
  }
  const calendarText = () => buildCalendarFile(validateDetails(purpose, details).value, { uid: `${candidate.id}-${details.date}-${details.time}`, candidateName: candidate.name, candidateEmail: to })
  const calendarName = () => `${purpose === 'reschedule' ? 'new-time' : 'interview'}-${candidate.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'candidate'}.ics`

  const send = async () => {
    setSending(true)
    setProblem('')
    try {
      const result = await hrApi.sendMessage(opening.id, candidate.id, { purpose, details, subject: draft.subject, body: draft.body, ...(lockedEmail ? {} : { to }), calendar: isScheduled(purpose) && calendar })
      setSent(result)
      onSent?.(result)
    } catch (error) {
      const fields = error.fields ?? {}
      setErrors(fields)
      setProblem(error.message)
      if (Object.keys(fields).some(key => DETAIL_FIELDS.has(key))) setStep('details')
      showFirstProblem()
    } finally {
      setSending(false)
    }
  }

  const info = purpose ? PURPOSE_INFO[purpose] : null
  const stepIndex = STEPS.findIndex(([key]) => key === step)
  const scheduled = purpose && isScheduled(purpose)
  const mode = details?.mode
  const onSite = mode === 'in_person' || mode === 'practical'

  return <>
    <div className="hr-scrim hr-scrim--over" onClick={() => !sending && onClose()} aria-hidden="true" />
    <section className="hr-modal hr-modal--invite" role="dialog" aria-modal="true" aria-labelledby="hr-invite-title">
      <header className="hr-modal-head">
        <div>
          <p className="hr-eyebrow">{sent ? 'Saved' : `Email to ${candidate.name}`}</p>
          <h2 id="hr-invite-title">{sent ? PURPOSE_INFO[purpose].sent : info ? info.label : 'What is this email for?'}</h2>
          {!sent && <ol className="hr-inv-steps" aria-label="Steps">
            {STEPS.map(([key, label], index) => <li key={key} className={index < stepIndex ? 'is-done' : index === stepIndex ? 'is-current' : ''} aria-current={index === stepIndex ? 'step' : undefined}><span>{index + 1}</span>{label}</li>)}
          </ol>}
        </div>
        <button ref={closeRef} className="hr-icon-btn" type="button" onClick={onClose} disabled={sending} aria-label="Close"><Icon name="close" /></button>
      </header>

      {sent ? <>
        <div className="hr-modal-body hr-inv-sent">
          <span className="hr-inv-sent-mark" aria-hidden="true"><Icon name="check" /></span>
          <p><b>{sent.message.subject}</b></p>
          <p className="hr-muted">To {candidate.name} &lt;{sent.message.to}&gt;{sent.lastMessage.whenLabel ? ` · ${sent.lastMessage.whenLabel}` : ''}</p>
          <p className="hr-inv-demo"><Icon name="info" />Demo mode: the email is saved in your records and was not delivered. Nothing left Refile.</p>
        </div>
        <footer className="hr-modal-foot">
          {sent.message.calendar ? <button className="hr-btn hr-btn--ghost" type="button" onClick={() => download(calendarName(), calendarText(), 'text/calendar')}><Icon name="calendar" />Download calendar file</button> : <span />}
          <button className="hr-btn hr-btn--primary" type="button" onClick={onClose}>Done</button>
        </footer>
      </> : step === 'purpose' ? <>
        <div className="hr-modal-body">
          <div className="hr-inv-purposes" role="radiogroup" aria-label="What this email is for">
            {PURPOSES.map(key => {
              const disabled = key === 'reschedule' && (!canReschedule || !previous)
              return <button key={key} type="button" role="radio" aria-checked={purpose === key} className="hr-inv-purpose" disabled={disabled} onClick={() => start(key)}>
                <span className="hr-inv-purpose-icon" aria-hidden="true"><Icon name={PURPOSE_ICON[key]} /></span>
                <span><b>{PURPOSE_INFO[key].label}</b><small>{disabled ? 'Available after you send an interview invite.' : PURPOSE_INFO[key].blurb}</small></span>
              </button>
            })}
          </div>
          {lastMessage && <p className="hr-sub">Last email: {lastMessage.label}{lastMessage.whenLabel ? ` for ${lastMessage.whenLabel}` : ''}.</p>}
        </div>
        <footer className="hr-modal-foot"><span className="hr-muted">Step 1 of 3</span><button className="hr-btn hr-btn--ghost" type="button" onClick={onClose}>Cancel</button></footer>
      </> : step === 'details' ? <>
        {!details ? <div className="hr-modal-body"><div className="hr-loading"><span className="hr-spinner" /></div></div> : <div className="hr-modal-body hr-inv-form">
          {problem && <p className="hr-alert hr-alert--error" role="alert">{problem}</p>}

          {scheduled && <fieldset>
            <legend>When and where</legend>
            {purpose === 'reschedule' && details.previousLabel && <p className="hr-sub">Currently: {details.previousLabel}</p>}
            <div className="hr-segmented hr-inv-modes" role="radiogroup" aria-label="Interview format">
              {Object.entries(INTERVIEW_MODES).map(([key, label]) => <button key={key} type="button" role="radio" aria-checked={mode === key} aria-pressed={mode === key} onClick={() => set('mode', key)}>{label}</button>)}
            </div>
            {errors.mode && <small className="hr-field-error">{errors.mode}</small>}
            <div className="hr-field-row hr-field-row--3">
              <Field id="inv-date" label="Date" error={errors.date}><input type="date" min={todayIn(details.timeZone)} {...input('date')} /></Field>
              <Field id="inv-time" label="Start time" error={errors.time}><input type="time" step="300" {...input('time')} /></Field>
              <Field id="inv-duration" label="Length" error={errors.duration}>
                <select {...input('duration', { onChange: event => set('duration', Number(event.target.value)) })}>{DURATIONS.map(minutes => <option key={minutes} value={minutes}>{durationLabel(minutes)}</option>)}</select>
              </Field>
            </div>
            <Field id="inv-timeZone" label="Time zone">
              <select {...input('timeZone')}>{TIME_ZONES.map(([zone, , label]) => <option key={zone} value={zone}>{label}</option>)}</select>
            </Field>
            {onSite && <>
              <Field id="inv-address" label={mode === 'practical' ? 'Where the test takes place' : 'Venue address'} error={errors.address}>
                <textarea rows={2} maxLength={LIMITS.address} placeholder="Building, floor, street, city and PIN code" {...input('address')} />
              </Field>
              <Field id="inv-directions" label="Directions or landmark" optional><input maxLength={200} placeholder="e.g. Opposite the metro station; use Gate 2" {...input('directions')} /></Field>
            </>}
            {mode === 'video' && <Field id="inv-link" label="Meeting link" error={errors.link} hint={details.link && meetingPlatform(details.link.includes('://') ? details.link : `https://${details.link}`) ? `Shown as ${meetingPlatform(details.link.includes('://') ? details.link : `https://${details.link}`)}` : 'Google Meet, Zoom, Microsoft Teams or any https:// link'}>
              <input inputMode="url" placeholder="https://meet.google.com/abc-defg-hij" {...input('link')} />
            </Field>}
            {mode === 'phone' && <Field id="inv-callNumber" label="Number you will call" error={errors.callNumber} hint="From the resume. Change it if they gave you another."><input inputMode="tel" {...input('callNumber')} /></Field>}
            {purpose === 'reschedule' && <Field id="inv-reason" label="Reason" optional hint="One sentence, e.g. The interviewer is travelling that day."><input maxLength={200} {...input('reason')} /></Field>}
          </fieldset>}

          {scheduled && <fieldset>
            <legend>People and preparation</legend>
            <div className="hr-field-row">
              <Field id="inv-interviewer" label={mode === 'practical' ? 'Assessor' : 'Interviewer'} optional><input maxLength={80} {...input('interviewer')} /></Field>
              <Field id="inv-interviewerTitle" label="Their job title" optional><input maxLength={80} {...input('interviewerTitle')} /></Field>
            </div>
            {onSite && <div className="hr-field">
              <span>What to bring <i className="hr-optional">optional</i></span>
              <Checklist name="What to bring" options={BRING_ITEMS} value={details.bring} onChange={value => set('bring', value)} />
              <input aria-label="Anything else to bring" maxLength={200} placeholder="Anything else, e.g. your driving licence, knives and chef’s whites" {...input('bringOther')} />
            </div>}
            <Field id="inv-replyBy" label="Ask for a reply by" optional error={errors.replyBy}><input type="date" {...input('replyBy', { onChange: event => { setReplyTouched(true); set('replyBy', event.target.value) } })} /></Field>
          </fieldset>}

          {purpose === 'shortlisted' && <fieldset>
            <legend>What happens next</legend>
            <Field id="inv-nextSteps" label="Next step" error={errors.nextSteps}><textarea rows={2} maxLength={500} {...input('nextSteps')} /></Field>
            <Field id="inv-expectBy" label="They will hear from you by" optional error={errors.expectBy}><input type="date" {...input('expectBy')} /></Field>
          </fieldset>}

          {purpose === 'documents' && <fieldset>
            <legend>Documents</legend>
            <div className={`hr-field${errors.items ? ' has-error' : ''}`}>
              <span>What they should send</span>
              <Checklist name="Documents" options={DOCUMENT_ITEMS} value={details.items} onChange={value => set('items', value)} />
              <input aria-label="Other documents" maxLength={300} placeholder="Anything else, e.g. a 2-minute teaching video, a medical fitness certificate" {...input('itemsOther')} />
              {errors.items && <small className="hr-field-error">{errors.items}</small>}
            </div>
            <div className="hr-field-row">
              <Field id="inv-dueBy" label="Send by" error={errors.dueBy}><input type="date" {...input('dueBy')} /></Field>
              <Field id="inv-sendHow" label="How to send">
                <select {...input('sendHow')}><option value="reply">Reply to this email</option><option value="link">Upload through a link</option></select>
              </Field>
            </div>
            {details.sendHow === 'link' && <Field id="inv-uploadLink" label="Upload link" error={errors.uploadLink}><input inputMode="url" placeholder="https://" {...input('uploadLink')} /></Field>}
          </fieldset>}

          <fieldset>
            <legend>From</legend>
            <div className="hr-field-row">
              <Field id="inv-role" label="Job title" error={errors.role}><input maxLength={120} {...input('role')} /></Field>
              <Field id="inv-company" label="Company" error={errors.company}><input maxLength={120} {...input('company')} /></Field>
            </div>
            <div className="hr-field-row">
              <Field id="inv-senderName" label="Your name" error={errors.senderName}><input maxLength={80} {...input('senderName')} /></Field>
              <Field id="inv-senderTitle" label="Your job title" optional><input maxLength={80} {...input('senderTitle')} /></Field>
            </div>
            <div className="hr-field-row">
              <Field id="inv-contactEmail" label="Contact email for questions" optional error={errors.contactEmail}><input type="email" {...input('contactEmail')} /></Field>
              <Field id="inv-contactPhone" label="Contact phone" optional error={errors.contactPhone}><input inputMode="tel" {...input('contactPhone')} /></Field>
            </div>
            <Field id="inv-note" label="Personal note" optional hint="Added as its own paragraph."><textarea rows={2} maxLength={LIMITS.note} placeholder="e.g. Parking is free in the basement." {...input('note')} /></Field>
          </fieldset>
        </div>}
        <footer className="hr-modal-foot">
          <button className="hr-btn hr-btn--ghost" type="button" onClick={() => (initialPurpose ? onClose() : setStep('purpose'))}><Icon name="back" />{initialPurpose ? 'Cancel' : 'Back'}</button>
          <span className="hr-modal-actions"><span className="hr-muted">Step 2 of 3</span><button className="hr-btn hr-btn--primary" type="button" disabled={!details} onClick={toReview}>Draft the email</button></span>
        </footer>
      </> : <>
        <div className="hr-modal-body hr-inv-review">
          <p className="hr-inv-demo"><Icon name="info" />Demo mode: sending saves the email in your records. It is not delivered to the candidate.</p>
          {problem && <p className="hr-alert hr-alert--error" role="alert">{problem}</p>}
          <div className="hr-inv-mail">
            <div className="hr-inv-mail-row"><span>From</span><b>{details.senderName}</b><span className="hr-muted">&lt;{account?.email}&gt;</span></div>
            <div className={`hr-inv-mail-row${errors.to ? ' has-error' : ''}`}><span>To</span>
              {lockedEmail ? <><b>{candidate.name}</b><span className="hr-muted">&lt;{candidate.email}&gt;</span></>
                : <input type="email" value={to} onChange={event => setTo(event.target.value)} placeholder="The resume has no email. Type the candidate’s address." aria-label="Candidate email" aria-invalid={errors.to ? 'true' : undefined} />}
            </div>
            {errors.to && <small className="hr-field-error">{errors.to}</small>}
            <label className={`hr-inv-mail-row${errors.subject ? ' has-error' : ''}`}><span>Subject</span>
              <input value={draft.subject} maxLength={LIMITS.subject} onChange={event => { setDraft(current => ({ ...current, subject: event.target.value })); setEdited(true) }} aria-invalid={errors.subject ? 'true' : undefined} />
            </label>
            {errors.subject && <small className="hr-field-error">{errors.subject}</small>}
            <textarea className="hr-inv-mail-body" aria-label="Email text" value={draft.body} maxLength={LIMITS.body} onChange={event => { setDraft(current => ({ ...current, body: event.target.value })); setEdited(true) }} aria-invalid={errors.body ? 'true' : undefined} />
            {errors.body && <small className="hr-field-error">{errors.body}</small>}
            {scheduled && <div className="hr-inv-attach">
              <label className="hr-check"><input type="checkbox" checked={calendar} onChange={event => setCalendar(event.target.checked)} />Attach a calendar invite</label>
              {calendar && <button className="hr-link" type="button" onClick={() => download(calendarName(), calendarText(), 'text/calendar')}><Icon name="calendar" />{calendarName()}</button>}
            </div>}
          </div>
          <p className="hr-sub">{edited ? <>You edited the text. <button className="hr-link" type="button" onClick={rebuild}>Rebuild it from the details</button> to undo your edits.</> : 'Edit anything above before sending.'} {draft.body.length.toLocaleString('en-IN')} of 5,000 characters.</p>
        </div>
        <footer className="hr-modal-foot">
          <button className="hr-btn hr-btn--ghost" type="button" disabled={sending} onClick={() => setStep('details')}><Icon name="back" />Details</button>
          <span className="hr-modal-actions"><span className="hr-muted">Step 3 of 3</span><button className="hr-btn hr-btn--primary" type="button" disabled={sending || !draft.subject.trim() || !draft.body.trim()} onClick={send}><Icon name="mail" />{sending ? 'Sending…' : info.send}</button></span>
        </footer>
      </>}
    </section>
  </>
}

/** "Invite sent · Thu 3 Dec, 11:00 AM IST" for a candidate's last email, or ''. */
export const outreachLabel = lastMessage => lastMessage ? [lastMessage.label, lastMessage.whenLabel].filter(Boolean).join(' · ') : ''
