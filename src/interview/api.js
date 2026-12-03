// The browser's calls for the mock interview (server/routes/interview.routes.js).
import { authHeaders } from '../utils/authHeaders.js'
import { BRAND } from '../../shared/brand.js'

async function call(path, { method = 'GET', body } = {}) {
  let response
  try {
    response = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/interview${path}`, {
      method, headers: { 'Content-Type': 'application/json', ...await authHeaders() }, body: body ? JSON.stringify(body) : undefined
    })
  } catch {
    throw new Error(`Couldn’t reach ${BRAND.name}. Check your connection.`)
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw Object.assign(new Error(data.error || 'That didn’t work. Please try again.'), { status: response.status, code: data.code, retryAfterSeconds: data.retryAfterSeconds })
  return data
}

export const getInterviews = () => call('')
export const getInterview = id => call(`/${encodeURIComponent(id)}`)
export const createInterview = body => call('', { method: 'POST', body })
export const prepareInterview = id => call(`/${encodeURIComponent(id)}/prepare`, { method: 'POST', body: {} })
export const answerInterview = (id, answer) => call(`/${encodeURIComponent(id)}/answer`, { method: 'POST', body: { answer } })
export const nextQuestion = (id, end = false) => call(`/${encodeURIComponent(id)}/next`, { method: 'POST', body: { end } })
export const deleteInterview = id => call(`/${encodeURIComponent(id)}`, { method: 'DELETE' })
