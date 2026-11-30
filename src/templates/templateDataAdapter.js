import { siteNameFor } from './linkSites.js'

const asArray = value => Array.isArray(value) ? value : []

const clean = value => String(value ?? '').trim()

const unique = values => [...new Set(values.map(clean).filter(Boolean))]
const linkHref = value => {
  const url = clean(value)
  if (/^https?:\/\//i.test(url)) return url
  if (/^[a-z][a-z\d+.-]*:/i.test(url) || !url) return undefined
  return `https://${url}`
}

const looksLikeAddress = value => /^(https?:\/\/|www\.)|^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$)/i.test(clean(value))
const hostOf = value => clean(value).replace(/^[a-z]+:\/\//i, '').replace(/^www\./i, '').split(/[/?#]/)[0].toLowerCase()

/** The name of the site a link leads to ("Behance"), or '' when the address does not say (src/templates/linkSites.js). */
export const knownLinkName = url => siteNameFor(hostOf(url))

// Links are shown by where they lead ("LinkedIn", "GitHub"), not as raw addresses. A label the person typed always
// wins; otherwise the site's name, then its domain (and the editor asks the person to name it).
export function linkDisplayLabel(url, label = '') {
  if (clean(label) && !looksLikeAddress(label)) return clean(label)
  return knownLinkName(url) || hostOf(url) || clean(url)
}

/**
 * Key for a project link's own name (presentation.linkNames): the address without scheme, www or trailing slash,
 * lower case. Keyed by address, so a name stays with its link when links are added, removed or reordered.
 */
export const linkNameKey = url => clean(url).toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '')

export const MAX_LINK_NAME = 60
/** presentation.linkNames with one project link named (an empty name removes it, so the link shows its site name). */
export function withLinkName(linkNames, address, name) {
  const key = linkNameKey(address)
  const next = { ...(linkNames ?? {}) }
  if (!key) return next
  const clean = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_LINK_NAME)
  if (clean) next[key] = clean
  else delete next[key]
  return next
}

/** A project link's name: the one the person gave it, else where it leads. */
export const projectLinkName = (url, linkNames = {}) => clean(linkNames?.[linkNameKey(url)]) || linkDisplayLabel(url)

/**
 * Presentation-only adapter between Resumetrics' normalized resume data and a
 * template. It deliberately does not mutate the source object: parsing, AI
 * edits, persistence, and templates can therefore keep using the same schema.
 */
export function adaptResumeForTemplate(resumeData = {}) {
  const links = asArray(resumeData.links)
    .map((link, index) => typeof link === 'string'
      ? { index, label: link, url: link }
      : { index, label: clean(link?.label) || clean(link?.url), url: clean(link?.url) })
    .filter(link => link.label || link.url)

  const skillsByCategory = Object.entries(resumeData.skills ?? {})
    .map(([category, values]) => ({ category, values: unique(asArray(values)) }))
    .filter(group => group.values.length)

  return {
    ...resumeData,
    contactItems: [
      { path: 'email', value: clean(resumeData.email), kind: 'email' },
      { path: 'phone', value: clean(resumeData.phone), kind: 'phone' },
      { path: 'location', value: clean(resumeData.location), kind: 'location' },
      ...links.map(link => {
        const href = linkHref(link.url || (looksLikeAddress(link.label) ? link.label : ''))
        return href
          ? { path: `links.${link.index}.label`, value: linkDisplayLabel(link.url || link.label, link.label), kind: 'link', href, label: link.label, address: link.url }
          : { path: `links.${link.index}.label`, value: link.label, kind: 'text' }
      })
    ].filter(item => item.value),
    links,
    skillsByCategory,
    allSkills: unique(skillsByCategory.flatMap(group => group.values)),
    // These optional groups let a template render future normalized fields
    // without forcing the current parser or editor to add them.
    languages: unique(asArray(resumeData.languages)),
    customSections: asArray(resumeData.customSections).filter(section => section && typeof section === 'object')
  }
}
