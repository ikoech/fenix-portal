import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { updateMember } from '../../api/members.js'

const originalFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = originalFetch })

test('profile update sends company and multiline profile fields to the existing endpoint', async () => {
  const data = {
    name: 'Member',
    email: 'member@example.com',
    acf: { company: 'Company', expertise: 'First line\nSecond line', specific_search: 'One\nTwo' }
  }
  globalThis.fetch = async (url, options) => {
    assert.match(url, /\/fenix\/v1\/users\/42$/)
    assert.equal(options.method, 'POST')
    assert.equal(options.headers.Authorization, 'test-authorization')
    assert.deepEqual(JSON.parse(options.body), data)
    return { ok: true, json: async () => data }
  }
  assert.deepEqual(await updateMember('test-authorization', 42, data), data)
})

test('profile update surfaces backend errors', async () => {
  globalThis.fetch = async () => ({
    ok: false,
    status: 400,
    json: async () => ({ code: 'fenix_invalid_profile_value', message: 'Fältet får innehålla högst 1000 tecken giltig text.' })
  })
  await assert.rejects(updateMember('test-authorization', 42, { acf: {} }), /1000 tecken/)
})

test('profile update does not expose untranslated server errors', async () => {
  globalThis.fetch = async () => ({
    ok: false,
    status: 403,
    json: async () => ({ code: 'rest_forbidden', message: 'Sorry, you are not allowed to do that.' })
  })
  await assert.rejects(updateMember('test-authorization', 42, { acf: {} }), /Kunde inte uppdatera medlemmen \(403\)/)
})
