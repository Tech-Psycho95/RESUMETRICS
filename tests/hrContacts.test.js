import assert from 'node:assert/strict'
import { candidateContact, isEmail, linkHost, safeLinkUrl } from '../shared/hrContacts.js'

// Links: http(s) only; a bare site gains https://; anything else is dropped.
assert.equal(safeLinkUrl('https://www.linkedin.com/in/meera'), 'https://www.linkedin.com/in/meera')
assert.equal(safeLinkUrl('behance.net/meera'), 'https://behance.net/meera')
assert.equal(safeLinkUrl('www.imdb.com/name/nm0000001'), 'https://www.imdb.com/name/nm0000001')
assert.equal(safeLinkUrl('http://clinic.example.org'), 'http://clinic.example.org/')
for (const bad of ['javascript:alert(1)', 'JavaScript:alert(1)', 'data:text/html,hi', 'mailto:a@b.co', 'ftp://files.example.com', 'ASP.NET', 'Socket.IO', 'my portfolio', '', null, 42, 'https://localhost']) {
  assert.equal(safeLinkUrl(bad), '', `refused: ${bad}`)
}
assert.equal(linkHost('https://www.behance.net/x'), 'behance.net')
assert.equal(linkHost('not a url'), '')

assert.ok(isEmail(' nurse.priya@example.com '))
assert.ok(!isEmail('priya at example dot com'))
assert.ok(!isEmail(''))

// A teacher's resume: label kept, site shown when there is no label, duplicates and unsafe links dropped.
const contact = candidateContact({
  email: ' priya.nair@example.com ', phone: '+91 98450 00000', location: 'Kochi, Kerala',
  links: [
    { label: 'Teaching portfolio', url: 'priya-teaches.example.com/' },
    { label: '', url: 'https://www.youtube.com/@priyateaches' },
    'https://priya-teaches.example.com/',
    { label: 'Bad', url: 'javascript:void(0)' },
    { label: 'Label only', url: '' }
  ]
})
assert.deepEqual(contact, {
  email: 'priya.nair@example.com',
  phone: '+91 98450 00000',
  location: 'Kochi, Kerala',
  links: [{ label: 'Teaching portfolio', url: 'https://priya-teaches.example.com/' }, { label: 'youtube.com', url: 'https://www.youtube.com/@priyateaches' }]
})

// Missing or odd data never throws.
assert.deepEqual(candidateContact(), { email: '', phone: '', location: '', links: [] })
assert.deepEqual(candidateContact({ links: 'nope', email: 7 }), { email: '', phone: '', location: '', links: [] })
// At most six links.
assert.equal(candidateContact({ links: Array.from({ length: 10 }, (_, index) => `https://site${index}.example.com`) }).links.length, 6)

console.log('hrContacts: ok')
