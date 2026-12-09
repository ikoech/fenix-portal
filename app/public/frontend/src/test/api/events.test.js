import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { fetchEventSignupSummary, reportEventAbsence, deleteEventAbsence, addEventGuest, createEventSignup } from '../../api/events.js'

const originalFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = originalFetch })

test('roster rejects missing auth and sends the existing authorization header', async () => {
  let called = false
  globalThis.fetch = async (url, options) => {
    called = true
    assert.match(url, /\/fenix\/v1\/event-signups$/)
    assert.equal(options.headers.Authorization, '******')
    return { ok: true, json: async () => ({ counts: {}, signupIds: {}, breakdown: {}, attendees: {}, cancelled: {}, absences: {}, myAbsences: {} }) }
  }
  await assert.rejects(fetchEventSignupSummary(''), /inte inloggad/)
  assert.equal(called, false)
  await fetchEventSignupSummary('******')
  assert.equal(called, true)
})

test('roster surfaces unauthorized response', async () => {
  globalThis.fetch = async () => ({ ok: false, status: 401, json: async () => ({ message: 'Unauthorized' }) })
  await assert.rejects(fetchEventSignupSummary('******'), /Unauthorized/)
})

test('reports and removes an event absence with an optional substitute', async () => {
  const requests = []
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options })
    return { ok: true, json: async () => ({ id: 12 }) }
  }

  await reportEventAbsence('******', 42, '  Test Ersättare  ')
  await deleteEventAbsence('******', 42)

  assert.match(requests[0].url, /\/fenix\/v1\/event-absences$/)
  assert.equal(requests[0].options.method, 'POST')
  assert.deepEqual(JSON.parse(requests[0].options.body), { event_id: 42, substitute_name: 'Test Ersättare' })
  assert.match(requests[1].url, /\/event-absences\/42$/)
  assert.equal(requests[1].options.method, 'DELETE')
})

test('guest request sends trimmed name, email and company', async () => {
  globalThis.fetch = async (url, options) => {
    assert.match(url, /\/event-signups\/42\/guests$/)
    assert.equal(options.headers.Authorization, '******')
    assert.deepEqual(JSON.parse(options.body), { name: 'Guest', email: 'guest@example.com', company: 'Example AB' })
    return { ok: true, json: async () => ({ id: 'guest-id', name: 'Guest', email: 'guest@example.com', company: 'Example AB', status: 'active' }) }
  }
  const guest = await addEventGuest('******', 42, '  Guest  ', ' guest@example.com ', ' Example AB ')
  assert.equal(guest.email, 'guest@example.com')
  assert.equal(guest.status, 'active')
})

test('guest request surfaces invalid email errors', async () => {
  globalThis.fetch = async () => ({ ok: false, status: 400, json: async () => ({ message: 'Invalid email' }) })
  await assert.rejects(addEventGuest('******', 42, 'Guest', 'invalid'), /Invalid email/)
})

test('admin can request a signup for a particular member', async () => {
  globalThis.fetch = async (url, options) => {
    assert.deepEqual(JSON.parse(options.body), { event_id: 42, member_id: 7 })
    return { ok: true, json: async () => ({ id: 12 }) }
  }
  await createEventSignup('******', 42, 7)
})
