// Mock interviews: users/{uid}/interviews/{id} holds one session; users/{uid}/interviewUsage/{YYYY-MM} counts the
// month's interviews (deleting a session never gives one back). Only the server reads or writes either.
import { getConnectionStore } from '../services/firebaseAdmin.js'

const SESSION_ID = /^[A-Za-z0-9_-]{8,64}$/
const LIST_LIMIT = 40

export class InterviewStoreError extends Error {
  constructor(code, message) { super(message); this.name = 'InterviewStoreError'; this.code = code }
}

export function createInterviewStore({ getDb = getConnectionStore } = {}) {
  const userRef = uid => getDb().collection('users').doc(uid)
  const sessions = uid => userRef(uid).collection('interviews')
  const usageRef = (uid, month) => userRef(uid).collection('interviewUsage').doc(month)
  const countOf = snapshot => (snapshot.exists && Number.isInteger(snapshot.data()?.count) ? Math.max(0, snapshot.data().count) : 0)
  const check = id => { if (!SESSION_ID.test(String(id ?? ''))) throw new InterviewStoreError('not_found', 'That interview does not exist.') }

  /** Takes one of the month's interviews, or throws 'limit'. */
  async function take(uid, month, limit) {
    return getDb().runTransaction(async transaction => {
      const used = countOf(await transaction.get(usageRef(uid, month)))
      if (used >= limit) throw new InterviewStoreError('limit', `You’ve used this month’s ${limit} mock interview${limit === 1 ? '' : 's'}.`)
      transaction.set(usageRef(uid, month), { count: used + 1 }, { merge: true })
      return used + 1
    })
  }
  async function giveBack(uid, month) {
    return getDb().runTransaction(async transaction => {
      const used = countOf(await transaction.get(usageRef(uid, month)))
      if (used) transaction.set(usageRef(uid, month), { count: used - 1 }, { merge: true })
    })
  }
  const used = async (uid, month) => countOf(await usageRef(uid, month).get())

  // The session is stored as one JSON string beside the few fields the list needs: its nested lists (questions,
  // cached AI answers) would otherwise run into Firestore's rules on nested arrays.
  const unpack = snapshot => (snapshot.exists ? JSON.parse(snapshot.data().body) : null)
  async function save(uid, session) {
    check(session.id)
    await sessions(uid).doc(session.id).set({ createdAt: session.createdAt, body: JSON.stringify(session) })
    return session
  }
  async function get(uid, id) {
    check(id)
    const session = unpack(await sessions(uid).doc(id).get())
    if (!session) throw new InterviewStoreError('not_found', 'That interview does not exist.')
    return session
  }
  async function list(uid) {
    const snapshot = await sessions(uid).orderBy('createdAt', 'desc').limit(LIST_LIMIT).get()
    return snapshot.docs.map(doc => JSON.parse(doc.data().body))
  }
  async function remove(uid, id) {
    check(id)
    await sessions(uid).doc(id).delete()
  }

  return { take, giveBack, used, save, get, list, remove }
}

export const interviewStore = createInterviewStore()
