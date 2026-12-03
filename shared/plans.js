// Plans, prices and limits: one definition for the pricing page (src/plan/PlanPage.jsx) and the server checks
// (server/db/resumeStore.js, server/middleware/requirePro.js). Prices are in rupees and include GST.

export const PRICES = Object.freeze({ monthly: 75, yearly: 599, lifetime: 1999 })

/** Yearly against twelve monthly payments, as a whole percent (33). */
export const YEARLY_SAVING_PERCENT = Math.round((1 - PRICES.yearly / (PRICES.monthly * 12)) * 100)

/** Resumes a free account can create. Deleting one gives the slot back only when it was under COUNTED_DELETE_PERCENT complete. */
export const FREE_RESUME_LIMIT = 2
export const COUNTED_DELETE_PERCENT = 75

/**
 * NIMBUS AI edits per resume (its cover letter shares the count). One feature run that reaches the AI and comes back
 * with a result is one edit; checks, spelling and page fitting never count. See shared/nimbusFeatures.js.
 */
export const AI_EDITS_PER_RESUME = Object.freeze({ free: 5, pro: 30 })

/** Mock interviews a month. Free gets quick ones only; Pro and Lifetime are capped because each costs real AI use. */
export const INTERVIEWS_PER_MONTH = Object.freeze({ free: 1, pro: 8 })
export const aiEditLimit = pro => pro ? AI_EDITS_PER_RESUME.pro : AI_EDITS_PER_RESUME.free

export const PRO_FEATURES = Object.freeze({
  jobTailoring: 'Job tailoring',
  jobTracker: 'Job tracker',
  // Guided NIMBUS tools (server/routes/nimbus.routes.js PRO_FEATURES); free-form NIMBUS stays free with a daily cap.
  nimbusPro: 'NIMBUS Pro tools'
})

/**
 * users/{uid}.plan = { tier: 'free' | 'pro', status: 'active' | ..., term: 'monthly' | 'yearly' | 'lifetime', source, currentPeriodEnd }.
 * Pro needs an active status; a monthly or yearly plan also stops at currentPeriodEnd (lifetime has none).
 */
export function isProPlan(plan, now = Date.now()) {
  if (!plan || plan.tier !== 'pro' || plan.status !== 'active') return false
  if (!plan.currentPeriodEnd) return true
  const end = Date.parse(plan.currentPeriodEnd)
  return Number.isFinite(end) && end > now
}

/** "2,399" — Indian digit grouping. */
export const formatRupees = amount => Number(amount).toLocaleString('en-IN')
