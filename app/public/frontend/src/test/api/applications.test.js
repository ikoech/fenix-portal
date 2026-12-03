import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { submitApplication } from '../../api/applications.js'

const originalFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = originalFetch })

test('application submission returns its confirmation details', async () => {
  const confirmation = {
    message: 'Din ansökan har skickats. Vi återkommer normalt inom 2–4 veckor.',
    confirmation_sent: true
  }
  globalThis.fetch = async (url, options) => {
    assert.match(url, /\/fenix\/v1\/applications$/)
    assert.equal(options.method, 'POST')
    return { ok: true, json: async () => confirmation }
  }

  assert.deepEqual(await submitApplication({ fornamn: 'Ada' }), confirmation)
})

test('application submission rejects incomplete confirmation responses', async () => {
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({ message: 'Din ansökan har skickats.' })
  })

  await assert.rejects(
    submitApplication({ fornamn: 'Ada' }),
    /Ansökan kunde inte bekräftas/
  )
})
