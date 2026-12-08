import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as adminApi from '../../api/admin.js'
import { deleteEvent } from '../../api/admin.js'

test('admin API does not expose event guest approval actions', () => {
  assert.equal('getPendingGuests' in adminApi, false)
  assert.equal('approveGuest' in adminApi, false)
  assert.equal('rejectGuest' in adminApi, false)
})

test('event deletion sends an authenticated DELETE request', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async (url, options) => {
    assert.match(url, /\/event\/42$/)
    assert.equal(options.method, 'DELETE')
    assert.equal(options.headers.Authorization, 'test-authorization')
    return { ok: true, json: async () => ({ deleted: true }) }
  }

  try {
    assert.deepEqual(await deleteEvent('test-authorization', 42), { deleted: true })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('event deletion reports the WordPress error message', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => ({
    ok: false,
    status: 403,
    json: async () => ({ message: 'You are not allowed to delete this event.' })
  })

  try {
    await assert.rejects(deleteEvent('test-authorization', 42), /not allowed to delete/)
  } finally {
    globalThis.fetch = originalFetch
  }
})
