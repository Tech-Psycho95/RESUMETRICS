// Contact details of a shortlisted resume, read from the stored resume data (server/routes/hr.routes.js GET /shortlist).
// Only http(s) links leave here, so the portal never renders a javascript: or data: address as a link.

const MAX_LINKS = 6
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
// Without a scheme, only clear links (the rule resume reading uses): "www." first, or a domain followed by a path.
// Bare names such as "ASP.NET" are not links.
const BARE_DOMAIN = /^(www\.[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?|[a-z0-9-]+(\.[a-z0-9-]+)+\/\S*)$/i

const clean = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : ''

/** An absolute http(s) address for a resume link, or '' when it isn't one. "linkedin.com/in/x" gains https://. */
export function safeLinkUrl(value) {
  const raw = clean(value, 500)
  if (!raw || /\s/.test(raw)) return ''
  const candidate = /^https?:\/\//i.test(raw) ? raw : BARE_DOMAIN.test(raw) ? `https://${raw}` : ''
  if (!candidate) return ''
  try {
    const url = new URL(candidate)
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname.includes('.') ? url.href : ''
  } catch {
    return ''
  }
}

/** The site part of an address, without "www.": "linkedin.com". */
export function linkHost(url) {
  try { return new URL(url).hostname.replace(/^www\./i, '') } catch { return '' }
}

export const isEmail = value => EMAIL.test(String(value ?? '').trim())

/**
 * { email, phone, location, links: [{ label, url }] } from a resume. A link keeps the label the resume gave it and
 * otherwise shows its site; the same address twice is listed once.
 */
export function candidateContact(resumeData = {}) {
  const seen = new Set()
  const links = []
  for (const link of Array.isArray(resumeData?.links) ? resumeData.links : []) {
    const url = safeLinkUrl(typeof link === 'string' ? link : link?.url)
    const key = url.replace(/\/$/, '').toLowerCase()
    if (!url || seen.has(key)) continue
    seen.add(key)
    links.push({ label: clean(typeof link === 'string' ? '' : link?.label, 40) || linkHost(url), url })
    if (links.length >= MAX_LINKS) break
  }
  return {
    email: clean(resumeData?.email, 254),
    phone: clean(resumeData?.phone, 40),
    location: clean(resumeData?.location, 80),
    links
  }
}
