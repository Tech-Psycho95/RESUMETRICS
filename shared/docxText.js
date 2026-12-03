// The text of a Word file, from its own XML: page headers and footers (where many resumes keep the name, email and
// phone), text boxes, and every paragraph and table cell on its own line. Pure; the caller unzips the file.

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decode = text => text.replace(/&(#x?[0-9a-f]+|\w+);/gi, (whole, name) => (name[0] === '#'
  ? String.fromCodePoint(name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : Number(name.slice(1)))
  : ENTITIES[name] ?? whole))
const attribute = (attributes, name) => decode(new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attributes)?.[1] ?? '')

/** A .rels part as { id: target }. */
export function relationships(xml = '') {
  return Object.fromEntries([...String(xml).matchAll(/<Relationship\b([^>]*)\/?>/g)].map(([, attributes]) => [attribute(attributes, 'Id'), attribute(attributes, 'Target')]))
}

/** One XML part (document, header or footer) as { lines, links: [{ url, text }] }. */
export function readPart(xml = '', rels = {}) {
  const lines = []
  const links = []
  const open = [] // paragraphs being read; a text box nests one inside another
  let reading = false
  let link = null
  let skip = 0
  const token = /<(\/?)([\w:.-]+)((?:\s+[^<>]*?)?)(\/?)>|([^<]+)/g
  for (const [, closing, name, attributes, selfClosing, text] of String(xml).matchAll(token)) {
    // A text box is stored twice, once for old readers: skip the copy.
    if (name === 'mc:Fallback') { skip += closing ? -1 : selfClosing ? 0 : 1; continue }
    if (skip) continue
    const paragraph = open.at(-1)
    if (text !== undefined) {
      if (reading && paragraph) { const value = decode(text); paragraph.text += value; if (link) link.text += value }
      else if (paragraph?.instruction) { const url = /HYPERLINK\s+(?:&quot;|")([^"&]+)/.exec(text)?.[1]; if (url) links.push({ url, text: '' }) }
      continue
    }
    if (name === 'w:p') {
      if (closing) {
        const done = open.pop()
        if (done?.text.trim()) lines.push(...done.text.split('\n').map(line => line.trim()).filter(Boolean).map((line, index) => (done.bullet && !index ? `• ${line}` : line)))
      } else if (!selfClosing) open.push({ text: '', bullet: false, instruction: false })
    } else if (name === 'w:t') reading = !closing && !selfClosing
    else if (name === 'w:instrText' && paragraph) paragraph.instruction = !closing
    else if (name === 'w:tab' && paragraph && !/w:pos=/.test(attributes)) paragraph.text += ' '
    else if ((name === 'w:br' || name === 'w:cr') && paragraph) paragraph.text += '\n'
    else if (name === 'w:numPr' && paragraph && !closing) paragraph.bullet = true
    else if (name === 'w:pStyle' && paragraph && /list/i.test(attribute(attributes, 'w:val'))) paragraph.bullet = true
    else if (name === 'w:hyperlink') {
      if (closing) { if (link?.url) links.push(link); link = null } else link = { url: rels[attribute(attributes, 'r:id')] ?? '', text: '' }
    }
  }
  return { lines, links }
}

/**
 * parts: { document: xml, headers: [{ xml, rels }], footers: [{ xml, rels }], rels: xml } →
 * { text, links }. Headers come first and footers last; a line repeated by several headers is kept once.
 */
export function docxText({ document = '', rels = '', headers = [], footers = [] }) {
  const read = list => list.map(part => readPart(part.xml, relationships(part.rels)))
  const top = read(headers)
  const bottom = read(footers)
  const body = readPart(document, relationships(rels))
  const bodyLines = new Set(body.lines)
  const once = parts => [...new Set(parts.flatMap(part => part.lines))].filter(line => !bodyLines.has(line) && !/^(page )?\d+( of \d+)?$/i.test(line))
  return {
    text: [...once(top), ...body.lines, ...once(bottom)].join('\n'),
    links: [...top, body, ...bottom].flatMap(part => part.links)
  }
}
