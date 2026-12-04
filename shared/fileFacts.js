// What a resume file is made of, measured while it is read, for the "Can software read it?" check
// (shared/readability.js). Pure: the caller hands over what pdf.js or the Word XML gave.
import { hasColumns } from './pdfLayout.js'

const WHITE = /^#?f{3}(f{3})?$/i

/**
 * One PDF page. operatorList is page.getOperatorList(); OPS is pdf.js's table of operator numbers.
 * Text counts as hidden when it is drawn invisibly, or drawn white on a page with nothing dark behind it.
 */
export function pdfPageFacts({ pieces, width, operatorList, OPS }) {
  const { fnArray = [], argsArray = [] } = operatorList ?? {}
  const images = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintJpegXObject].filter(value => value !== undefined))
  let invisible = false
  let white = false
  let whiteText = false
  let darkFill = false
  let imageCount = 0
  let mode = 0
  fnArray.forEach((fn, index) => {
    const args = argsArray[index] ?? []
    if (images.has(fn)) imageCount += 1
    else if (fn === OPS.setTextRenderingMode) mode = args[0]
    else if (fn === OPS.setFillRGBColor) white = typeof args[0] === 'string' ? WHITE.test(args[0]) : args.every(value => value >= 250)
    else if (fn === OPS.setFillGray) white = args[0] >= .98
    else if (fn === OPS.showText || fn === OPS.showSpacedText) {
      if (mode === 3) invisible = true
      else if (white) whiteText = true
    } else if (fn === OPS.fill || fn === OPS.eoFill || fn === OPS.fillStroke || (fn === OPS.constructPath && [OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke].includes(args[0]))) {
      if (!white) darkFill = true
    }
  })
  return {
    columns: hasColumns(pieces, width),
    images: imageCount > 0,
    hiddenText: invisible || (whiteText && !darkFill),
    tinyText: pieces.some(piece => piece.height < 4 && piece.text.length > 2)
  }
}

/** Pages together: true on any page is true for the file. */
export const mergeFacts = pages => pages.reduce((all, facts) => {
  for (const [key, value] of Object.entries(facts)) all[key] = Boolean(all[key] || value)
  return all
}, {})

/** A Word file's XML: parts as docxText takes them. */
export function docxFacts({ document = '', headers = [] }) {
  const all = [document, ...headers.map(part => part.xml)].join('\n')
  const textOf = xml => [...String(xml).matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map(match => match[1]).join(' ')
  const contact = /[\w.+-]+@[\w-]+\.\w+|\+?\d[\d -]{8,}\d/
  return {
    columns: /<w:cols\b[^>]*w:num="[2-9]"/.test(document),
    tables: /<w:tbl[\s>]/.test(document),
    textBoxes: /<w:txbxContent\b/.test(all),
    images: /<(?:pic:pic|v:imagedata)\b/.test(all),
    headerOnlyContact: contact.test(headers.map(part => textOf(part.xml)).join(' ')) && !contact.test(textOf(document)),
    hiddenText: /<w:vanish\s*\/>|<w:color w:val="FFFFFF"/i.test(document) && !/<w:shd\b[^>]*w:fill="(?!FFFFFF|auto)[0-9A-F]{6}"/i.test(document),
    tinyText: /<w:sz w:val="[1-7]"\s*\/>/.test(document)
  }
}
