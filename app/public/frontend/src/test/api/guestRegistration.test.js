import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { fetchGuestRegistrationOptions, submitGuestRegistration } from '../../api/guestRegistration.js'

const originalFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = originalFetch })

test('guest registration options include upcoming meetings and registered hosts', async () => {
  const options = [{ id: 42, title: 'Fenix', date: '20270101', hosts: [{ id: 7, name: 'Host' }] }]
  globalThis.fetch = async () => ({ ok: true, json: async () => options })

  assert.deepEqual(await fetchGuestRegistrationOptions(), options)
})

test('guest registration submits a meeting and host and receives an email acknowledgement', async () => {
  const fields = { name: 'Ada', email: 'ada@example.com', event_id: 42, inviter_id: 7 }
  const confirmation = {
    message: 'Din gästanmälan är registrerad. En bekräftelse har skickats till din e-post.',
    email_status: { guest: true, inviter: true, team_lead: true }
  }
  globalThis.fetch = async (url, options) => {
    assert.match(url, /\/guest-registrations$/)
    assert.equal(options.method, 'POST')
    assert.deepEqual(JSON.parse(options.body), fields)
    return { ok: true, json: async () => confirmation }
  }

  assert.deepEqual(await submitGuestRegistration(fields), confirmation)
})
