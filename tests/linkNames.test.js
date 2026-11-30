// Link names on the resume: the site's own name by default, or a name the person gave the link
// (src/templates/templateDataAdapter.js). Rendering is checked in /tests/text-clash.html.
import assert from 'node:assert/strict'
import { MAX_LINK_NAME, adaptResumeForTemplate, knownLinkName, linkDisplayLabel, linkNameKey, projectLinkName, withLinkName } from '../src/templates/templateDataAdapter.js'
import { LINK_SITES } from '../src/templates/linkSites.js'

// A link is named by where it leads, never the generic "Website".
const defaults = {
  'https://www.codechef.com/users/vanshdeepp25': 'CodeChef',
  'leetcode.com/u/Bwd7mLXcPq': 'LeetCode',
  'wa.me//918178558785': 'WhatsApp',
  'https://in.linkedin.com/in/someone': 'LinkedIn',
  'github.com/Van5hdeep': 'GitHub',
  'x.com/someone': 'X (Twitter)',
  't.me/someone': 'Telegram',
  'huggingface.co/someone': 'Hugging Face',
  // Not only tech: design, writing, research, media, acting, freelancing, healthcare, certificates.
  'behance.net/janedoe': 'Behance',
  'www.artstation.com/jane': 'ArtStation',
  'janedoe.substack.com': 'Substack',
  'muckrack.com/jane-doe': 'Muck Rack',
  'scholar.google.co.in/citations?user=x': 'Google Scholar',
  'https://orcid.org/0000-0002-1825-0097': 'ORCID',
  'vimeo.com/123': 'Vimeo',
  'podcasts.apple.com/us/podcast/x': 'Apple Podcasts',
  'www.imdb.com/name/nm0000': 'IMDb',
  'upwork.com/freelancers/~01': 'Upwork',
  'doximity.com/pub/jane-doe-md': 'Doximity',
  'coursera.org/verify/ABC': 'Coursera',
  'drive.google.com/file/d/1': 'Google Drive',
  'dropbox.com/s/abc': 'Dropbox',
  // Whole-host patterns only match that host: linux.com is not X, chat.me is not Telegram.
  'linux.com/news': 'linux.com',
  'chat.me/someone': 'chat.me',
  // A page the person built shows its own address (and the editor asks for a name).
  'vanshdeep.vercel.app': 'vanshdeep.vercel.app',
  'janedoe.myportfolio.com': 'janedoe.myportfolio.com',
  'janedoe.wixsite.com/studio': 'janedoe.wixsite.com',
  'https://example.org/portfolio': 'example.org'
}
for (const [url, name] of Object.entries(defaults)) assert.equal(linkDisplayLabel(url), name, url)

// Whether the address names its site: the editor asks for a name when it does not.
assert.equal(knownLinkName('behance.net/janedoe'), 'Behance')
for (const url of ['example.org/portfolio', 'janedoe.myportfolio.com', 'sites.google.com/view/jane', 'jane.github.io', 'janedoe.com']) assert.equal(knownLinkName(url), '', url)
assert.ok(LINK_SITES.length > 140, 'covers many careers, not only tech')

// A name the person typed wins; a "name" that is really an address does not.
assert.equal(linkDisplayLabel('github.com/Van5hdeep', 'My code'), 'My code')
assert.equal(linkDisplayLabel('github.com/Van5hdeep', 'github.com/Van5hdeep'), 'GitHub')

// Header links keep their name in links[n].label, and the chip shows it.
const header = adaptResumeForTemplate({ links: [{ label: 'Competitive programming', url: 'codechef.com/users/v' }, { label: '', url: 'wa.me/91817' }] }).contactItems
assert.deepEqual(header.map(item => item.value), ['Competitive programming', 'WhatsApp'])
assert.deepEqual(header.map(item => item.path), ['links.0.label', 'links.1.label'])

// Project links keep their names by address, so a name stays with its link when links are added or reordered.
assert.equal(linkNameKey('https://www.GitHub.com/Van5hdeep/west/'), 'github.com/van5hdeep/west')
let names = withLinkName({}, 'https://github.com/Van5hdeep/west', '  Source   code ')
assert.deepEqual(names, { 'github.com/van5hdeep/west': 'Source code' })
assert.equal(projectLinkName('github.com/Van5hdeep/west', names), 'Source code')
assert.equal(projectLinkName('github.com/Van5hdeep/taskr', names), 'GitHub', 'an unnamed link shows its site')
assert.equal(withLinkName({}, 'github.com/x', 'a'.repeat(200))['github.com/x'].length, MAX_LINK_NAME)
// An empty name removes it, and the link shows its site's name again.
names = withLinkName(names, 'github.com/Van5hdeep/west', '')
assert.deepEqual(names, {})
assert.equal(projectLinkName('github.com/Van5hdeep/west', names), 'GitHub')
assert.deepEqual(withLinkName({ a: 'b' }, '', 'name'), { a: 'b' }, 'no address, no change')

console.log('linkNames: all checks passed')
