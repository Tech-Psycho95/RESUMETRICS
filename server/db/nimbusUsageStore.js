import { FieldValue } from 'firebase-admin/firestore'
import { getConnectionStore } from '../services/firebaseAdmin.js'

// NIMBUS AI edits per resume (shared/plans.js AI_EDITS_PER_RESUME): users/{uid}/nimbusUsage/{resumeId} = { aiEdits }.
// Kept beside the resume, not on it: a resume save replaces the whole resume document. Only the server writes it.
// The resume must already be saved, so a fresh id per request can't reset the count; duplicating a resume copies
// its count (server/db/resumeStore.js) and deleting one doesn't give edits back.

export class NimbusUsageError extends Error {
  constructor(code, message, extra = {}) {
    super(message)
    this.name = 'NimbusUsageError'
    this.code = code
    Object.assign(this, extra)
  }
}

const RESUME_ID = /^[A-Za-z0-9_-]{16,64}$/
const countOf = snapshot => (snapshot.exists && Number.isInteger(snapshot.data()?.aiEdits) ? Math.max(0, snapshot.data().aiEdits) : 0)

export function createNimbusUsageStore({ getDb = getConnectionStore, timestamp = () => FieldValue.serverTimestamp() } = {}) {
  const userRef = uid => getDb().collection('users').doc(uid)
  const usageRef = (uid, resumeId) => userRef(uid).collection('nimbusUsage').doc(resumeId)
  const resumeRef = (uid, resumeId) => userRef(uid).collection('resumes').doc(resumeId)
  const checkId = resumeId => { if (!RESUME_ID.test(String(resumeId ?? ''))) throw new NimbusUsageError('not_saved', 'Save your resume first, then NIMBUS can work on it.') }

  /** Takes one AI edit, or throws 'limit' (none left) or 'not_saved'. Resolves { used, limit }. */
  async function take(uid, resumeId, limit) {
    checkId(resumeId)
    return getDb().runTransaction(async transaction => {
      const [resume, usage] = await Promise.all([transaction.get(resumeRef(uid, resumeId)), transaction.get(usageRef(uid, resumeId))])
      if (!resume.exists) throw new NimbusUsageError('not_saved', 'Save your resume first, then NIMBUS can work on it.')
      const used = countOf(usage)
      if (used >= limit) throw new NimbusUsageError('limit', `You’ve used all ${limit} AI edits on this resume.`, { used, limit })
      transaction.set(usageRef(uid, resumeId), { aiEdits: used + 1, updatedAt: timestamp() }, { merge: true })
      return { used: used + 1, limit }
    })
  }

  /** Gives one edit back after a run that produced nothing (AI busy, nothing safe to change). */
  async function giveBack(uid, resumeId) {
    checkId(resumeId)
    return getDb().runTransaction(async transaction => {
      const usage = await transaction.get(usageRef(uid, resumeId))
      const used = Math.max(0, countOf(usage) - 1)
      if (usage.exists) transaction.set(usageRef(uid, resumeId), { aiEdits: used, updatedAt: timestamp() }, { merge: true })
      return used
    })
  }

  async function used(uid, resumeId) {
    checkId(resumeId)
    return countOf(await usageRef(uid, resumeId).get())
  }

  /** [{ resumeId, used }] for every resume that has used NIMBUS. */
  async function list(uid) {
    const snapshot = await userRef(uid).collection('nimbusUsage').limit(200).get()
    return snapshot.docs.map(doc => ({ resumeId: doc.id, used: countOf(doc) }))
  }

  return { take, giveBack, used, list }
}

/** In-memory stand-in with the same behaviour, for tests and the route's unit checks. */
export function createMemoryNimbusUsageStore({ savedResumes = null } = {}) {
  const counts = new Map()
  const key = (uid, resumeId) => `${uid}/${resumeId}`
  const check = (uid, resumeId) => {
    if (!RESUME_ID.test(String(resumeId ?? '')) || (savedResumes && !savedResumes.has(resumeId))) throw new NimbusUsageError('not_saved', 'Save your resume first, then NIMBUS can work on it.')
  }
  return {
    async take(uid, resumeId, limit) {
      check(uid, resumeId)
      const used = counts.get(key(uid, resumeId)) ?? 0
      if (used >= limit) throw new NimbusUsageError('limit', `You’ve used all ${limit} AI edits on this resume.`, { used, limit })
      counts.set(key(uid, resumeId), used + 1)
      return { used: used + 1, limit }
    },
    async giveBack(uid, resumeId) { const used = Math.max(0, (counts.get(key(uid, resumeId)) ?? 0) - 1); counts.set(key(uid, resumeId), used); return used },
    async used(uid, resumeId) { check(uid, resumeId); return counts.get(key(uid, resumeId)) ?? 0 },
    async list(uid) { return [...counts.entries()].filter(([name]) => name.startsWith(`${uid}/`)).map(([name, used]) => ({ resumeId: name.slice(uid.length + 1), used })) }
  }
}

export const nimbusUsageStore = createNimbusUsageStore()
