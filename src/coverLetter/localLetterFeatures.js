// Instant NIMBUS features for the cover letter (shared/nimbusFeatures.js, engine 'local'): no AI, no AI edit used.
// Letter operations plus two the studio applies itself: set_letter_spacing and fit_one_page. Pure.

/** Paragraph gap (em) and line height for each spacing. Standard matches the letter's own CSS. */
export const LETTER_SPACING = Object.freeze({
  compact: { gap: 0.6, line: 1.4 },
  standard: { gap: 0.9, line: 1.55 },
  spacious: { gap: 1.25, line: 1.7 }
})
/** CSS variables for a letter's spacing (empty for standard, so the stylesheet decides). */
export const letterSpacingStyle = spacing => {
  const value = LETTER_SPACING[spacing]
  return value && spacing !== 'standard' ? { '--letter-gap': `${value.gap}em`, '--letter-line': value.line } : {}
}

const done = (title, operations, message) => ({ title, operations, message })
const nothing = message => ({ title: '', operations: [], message })

/**
 * Run one Instant letter feature. ctx: { letter, job: { title, company } }.
 * Returns { title, operations, message }.
 */
export function runLocalLetterFeature(id, answers = {}, ctx = {}) {
  switch (id) {
    case 'letter-address': {
      const name = String(answers.name ?? '').trim()
      const title = String(answers.title ?? '').trim()
      const company = String(answers.company ?? '').trim()
      const operations = [
        ...(name ? [{ type: 'set_letter_field', target: 'recipientName', value: name }] : []),
        ...(title ? [{ type: 'set_letter_field', target: 'recipientTitle', value: title }] : []),
        ...(company ? [{ type: 'set_letter_field', target: 'company', value: company }] : []),
        // A named reader gets "Dear Priya Shah," and "Yours sincerely,"; an unnamed one "Dear Hiring Manager," and "Yours faithfully,".
        { type: 'set_letter_field', target: 'salutation', value: name ? `Dear ${name},` : 'Dear Hiring Manager,' },
        { type: 'set_letter_field', target: 'signoff', value: name ? 'Yours sincerely,' : 'Yours faithfully,' }
      ]
      return done('Address the letter', operations, name ? `Addressed to ${name}${company ? ` at ${company}` : ''}.` : `Addressed to the hiring manager${company ? ` at ${company}` : ''}.`)
    }
    case 'letter-subject': {
      const subject = String(answers.subject ?? '').trim()
      return subject ? done('Add a subject line', [{ type: 'set_letter_field', target: 'subject', value: subject.slice(0, 140) }], `Subject: “${subject}”.`) : nothing('Type a subject first.')
    }
    case 'letter-spacing': {
      const spacing = { crowded: 'spacious', sparse: 'compact', uneven: 'standard' }[answers.feel] ?? 'standard'
      return done({ spacious: 'More room between paragraphs', compact: 'Tighter paragraphs', standard: 'Even spacing' }[spacing], [{ type: 'set_letter_spacing', spacing }], { spacious: 'Gave the paragraphs more room.', compact: 'Brought the paragraphs closer together.', standard: 'Back to the letter’s standard spacing.' }[spacing])
    }
    case 'letter-fit':
      return done('Fit on one page', [{ type: 'fit_one_page' }], '')
    default:
      return nothing('That feature isn’t available here.')
  }
}

/** Ideas for typed answers: the company from the job post, a subject from the role. */
export function letterSuggestions(question, ctx = {}) {
  const company = ctx.letter?.recipient?.company || ctx.job?.company || ''
  const role = ctx.role || ctx.job?.title || ''
  if (question.suggestFrom === 'company') return company ? [company] : []
  if (question.suggestFrom === 'subject') return role ? [`Application for ${role}`, `${role} application`] : ['Application for the advertised role']
  return []
}
