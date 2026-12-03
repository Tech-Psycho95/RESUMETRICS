// Paragraph spacing of a cover letter, set from the Format panel.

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
