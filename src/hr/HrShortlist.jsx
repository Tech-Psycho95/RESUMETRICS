import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { isEmail } from '../../shared/hrContacts.js'
import { hrApi } from './hrApi.js'
import { useHrSession } from './HrApp.jsx'
import InviteDialog from './InviteDialog.jsx'
import { formatDate, Icon, PageHeader, ScoreMark } from './hrUi.jsx'

const SORTS = {
  recent: (a, b) => String(b.decidedAt ?? '').localeCompare(String(a.decidedAt ?? '')) || a.rank - b.rank,
  score: (a, b) => b.score - a.score || a.name.localeCompare(b.name),
  name: (a, b) => a.name.localeCompare(b.name)
}
const SORT_LABELS = { recent: 'Recent', score: 'Best score', name: 'Name' }
const OUTREACH = { all: 'All', waiting: 'Not contacted', contacted: 'Contacted' }
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`
const telHref = phone => `tel:${phone.replace(/[^\d+]/g, '')}`

/** The clipboard API first; where it is refused (no permission, an embedded frame), the older copy command. */
async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    const field = Object.assign(document.createElement('textarea'), { value, readOnly: true })
    field.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
    document.body.append(field)
    field.select()
    try { return document.execCommand('copy') } catch { return false } finally { field.remove() }
  }
}

/** One contact value: the value itself (a mail or call link when it is one) and a copy button. */
function ContactValue({ value, href, kind, onCopy, missing }) {
  if (!value) return <span className="hr-contact-missing">{missing}</span>
  return <span className="hr-contact">
    {href ? <a href={href} title={`${value} · ${kind === 'Email' ? 'opens your mail app' : 'call this number'}`}>{value}</a> : <span title={value}>{value}</span>}
    <button className="hr-copy" type="button" onClick={() => onCopy(value, kind)} aria-label={`Copy ${kind.toLowerCase()} ${value}`} title={`Copy ${kind.toLowerCase()}`}><Icon name="copy" /></button>
  </span>
}

/**
 * Everyone shortlisted, across every opening, with the contact details read from their resume. ?opening=<id> narrows
 * it to one opening (the opening page links here that way).
 */
export default function HrShortlist() {
  const [params, setParams] = useSearchParams()
  const openingFilter = params.get('opening') || 'all'
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('recent')
  const [outreach, setOutreach] = useState('all')
  const [emailing, setEmailing] = useState(null)      // the row being emailed
  const account = useHrSession()?.account ?? null

  const load = useCallback(() => hrApi.listShortlist().then(next => { setData(next); setError('') }).catch(problem => setError(problem.message)), [])
  useEffect(() => { load() }, [load])
  useEffect(() => { if (!notice) return undefined; const timer = setTimeout(() => setNotice(''), 3000); return () => clearTimeout(timer) }, [notice])

  const all = useMemo(() => data?.candidates ?? [], [data])
  const countFor = useMemo(() => all.reduce((counts, row) => counts.set(row.openingId, (counts.get(row.openingId) ?? 0) + 1), new Map()), [all])
  // Only openings with someone shortlisted are offered as a filter (plus the one in the address, if it has nobody yet).
  const openings = useMemo(() => (data?.openings ?? []).filter(opening => countFor.has(opening.id) || opening.id === openingFilter), [data, countFor, openingFilter])
  const rows = useMemo(() => {
    const words = query.trim().toLowerCase()
    return all
      .filter(row => openingFilter === 'all' || row.openingId === openingFilter)
      .filter(row => outreach === 'all' || (outreach === 'contacted') === Boolean(row.lastMessage))
      .filter(row => !words || [row.name, row.headline, row.email, row.phone, row.location].join(' ').toLowerCase().includes(words))
      .sort(SORTS[sort])
  }, [all, openingFilter, query, sort, outreach])
  const groups = useMemo(() => openings.map(opening => ({ opening, rows: rows.filter(row => row.openingId === opening.id) })).filter(group => group.rows.length), [openings, rows])

  if (!data) {
    return <div className="hr-page">
      {error ? <p className="hr-alert hr-alert--error" role="alert">{error} <button className="hr-link" type="button" onClick={load}>Try again</button></p> : <div className="hr-loading"><span className="hr-spinner" /></div>}
    </div>
  }

  const copy = async (value, kind) => {
    setNotice(await copyText(value) ? `${kind} copied.` : `Couldn’t copy. Select the ${kind.toLowerCase()} and copy it instead.`)
  }
  const emails = [...new Set(rows.map(row => row.email).filter(isEmail))]
  const chooseOpening = value => setParams(value === 'all' ? {} : { opening: value }, { replace: true })
  const filtered = Boolean(query.trim()) || openingFilter !== 'all' || outreach !== 'all'
  const contacted = all.filter(row => row.lastMessage).length
  const clearFilters = () => { setQuery(''); setOutreach('all'); chooseOpening('all') }
  // After an email is recorded, the row shows it straight away (the next load confirms it).
  const recordSent = (row, result) => setData(current => ({ ...current, candidates: current.candidates.map(item => item.id === row.id && item.openingId === row.openingId ? { ...item, lastMessage: result.lastMessage, messageCount: (item.messageCount ?? 0) + 1 } : item) }))
  const openingOf = id => (data.openings ?? []).find(opening => opening.id === id)
  const openingCount = countFor.size
  const lede = all.length
    ? `${plural(all.length, 'candidate')} across ${plural(openingCount, 'opening')} · ${contacted} contacted. Contact details are read from each resume.`
    : 'Candidates you shortlist in any opening appear here with their contact details.'

  return <div className="hr-page">
    <PageHeader eyebrow="Hiring pipeline" title="Shortlisted" lede={lede}>
      {all.length > 0 && <button className="hr-btn hr-btn--ghost" type="button" disabled={!emails.length} onClick={() => copy(emails.join(', '), emails.length === 1 ? 'Email' : `${emails.length} emails`)}
        title="Copy the email addresses of everyone in view">
        <Icon name="copy" />Copy {emails.length === 1 ? 'email' : `${emails.length} emails`}
      </button>}
    </PageHeader>
    {error && <p className="hr-alert hr-alert--error" role="alert">{error}</p>}

    {all.length === 0 ? <section className="hr-empty">
      <h2>No one shortlisted yet</h2>
      <p className="hr-muted">Open a job opening, review its ranked resumes and choose <b>Shortlist</b>. Each shortlisted candidate shows up here with the email, phone and links from their resume.</p>
      <Link className="hr-btn hr-btn--primary" to="/hr/openings"><Icon name="openings" />Go to job openings</Link>
    </section> : <>
      <section className="hr-filters" aria-label="Filter the shortlist">
        <label className="hr-filter-select">
          <span className="hr-visually-hidden">Opening</span>
          <select value={openingFilter} onChange={event => chooseOpening(event.target.value)}>
            <option value="all">All openings ({all.length})</option>
            {openings.map(opening => <option key={opening.id} value={opening.id}>{opening.title} ({countFor.get(opening.id) ?? 0})</option>)}
          </select>
        </label>
        <input className="hr-search" type="search" placeholder="Search name, email or phone" value={query} onChange={event => setQuery(event.target.value)} aria-label="Search the shortlist" />
        <div className="hr-segmented" role="group" aria-label="Contacted or not">
          {Object.keys(OUTREACH).map(key => <button key={key} type="button" aria-pressed={outreach === key} onClick={() => setOutreach(key)}>{OUTREACH[key]} <span>{key === 'all' ? all.length : key === 'contacted' ? contacted : all.length - contacted}</span></button>)}
        </div>
        <div className="hr-segmented" role="group" aria-label="Sort">
          {Object.keys(SORTS).map(key => <button key={key} type="button" aria-pressed={sort === key} onClick={() => setSort(key)}>{SORT_LABELS[key]}</button>)}
        </div>
        <span className="hr-filters-count">{filtered ? <>Showing {rows.length} of {all.length} · <button className="hr-link" type="button" onClick={clearFilters}>Clear filters</button></> : `${plural(rows.length, 'candidate')}`}</span>
      </section>

      {groups.length === 0 && <section className="hr-panel"><p className="hr-table-empty">No shortlisted candidates match. <button className="hr-link" type="button" onClick={clearFilters}>Clear filters</button></p></section>}

      {groups.map(({ opening, rows: people }) => <section key={opening.id} className="hr-panel" aria-label={`Shortlisted for ${opening.title}`}>
        <div className="hr-panel-head">
          <div>
            <h2>{opening.title} <span className="hr-count">{people.length}</span></h2>
            <span className="hr-sub">{[opening.status === 'closed' ? 'Closed' : null, opening.employmentType, opening.location].filter(Boolean).join(' · ')}</span>
          </div>
          <Link to={`/hr/openings/${opening.id}`}>Open opening</Link>
        </div>
        <div className="hr-sl-wrap"><table className="hr-table hr-table--shortlist">
          {/* Fixed widths, so the columns line up from one opening's table to the next. */}
          <colgroup><col className="hr-sl-col-name" /><col className="hr-sl-col-score" /><col className="hr-sl-col-contact" /><col className="hr-sl-col-links" /><col className="hr-sl-col-outreach" /></colgroup>
          <thead><tr>
            <th>Candidate</th>
            <th>Score</th>
            <th>Contact</th>
            <th>Links</th>
            <th>Outreach</th>
          </tr></thead>
          <tbody>
            {people.map(row => <tr key={row.id}>
              <td className="hr-sl-name">
                <Link to={`/hr/openings/${row.openingId}?candidate=${row.id}`} title="Open the full resume breakdown"><b>{row.name}</b></Link>
                {row.headline && <span className="hr-sub">{row.headline}</span>}
                {row.location && <span className="hr-sl-place"><Icon name="pin" />{row.location}</span>}
              </td>
              <td className="hr-sl-score"><ScoreMark score={row.score} size="sm" /><span className="hr-sub">Rank {row.rank} of {row.rankOf}</span></td>
              <td className="hr-sl-contact">
                <span className={`hr-sl-line${row.email ? '' : ' is-missing'}`}><Icon name="mail" /><ContactValue value={row.email} href={isEmail(row.email) ? `mailto:${row.email}` : ''} kind="Email" onCopy={copy} missing="No email on the resume" /></span>
                <span className={`hr-sl-line${row.phone ? '' : ' is-empty'}`}><Icon name="phone" /><ContactValue value={row.phone} href={/\d{5,}/.test(row.phone.replace(/\D/g, '')) ? telHref(row.phone) : ''} kind="Phone" onCopy={copy} missing="No phone on the resume" /></span>
              </td>
              <td className="hr-sl-links">{row.links.length
                ? <span className="hr-tags">{row.links.map(link => <a key={link.url} className="hr-tag hr-sl-link" href={link.url} target="_blank" rel="noopener noreferrer" title={link.url}><Icon name="link" /><span>{link.label}</span></a>)}</span>
                : <span className="hr-muted">No links</span>}</td>
              <td className="hr-sl-outreach">
                {row.lastMessage
                  ? <><span className="hr-status hr-status--shortlisted"><Icon name="mail" />{row.lastMessage.label}</span><span className="hr-sub">{row.lastMessage.whenLabel || `Sent ${formatDate(row.lastMessage.sentAt)}`}</span></>
                  : <><span className="hr-status hr-status--new">Not contacted</span><span className="hr-sub">Shortlisted {formatDate(row.decidedAt) || 'recently'}</span></>}
                <button className="hr-btn hr-btn--ghost hr-sl-email-btn" type="button" onClick={() => setEmailing(row)}><Icon name="mail" />{row.lastMessage ? 'Email again' : 'Email'}</button>
              </td>
            </tr>)}
          </tbody>
        </table></div>
      </section>)}
    </>}

    {emailing && <InviteDialog opening={{ id: emailing.openingId, title: openingOf(emailing.openingId)?.title ?? '' }} candidate={emailing} account={account} lastMessage={emailing.lastMessage}
      onClose={() => setEmailing(null)} onSent={result => { recordSent(emailing, result); setNotice(`${result.lastMessage.label} to ${emailing.name} (demo, not delivered).`) }} />}
    {notice && <p className="hr-toast" role="status">{notice}</p>}
  </div>
}
