import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { fetchDocuments, createDocument, deleteDocument, downloadDocument } from '../../api/documents.js'

const originalFetch = globalThis.fetch
const originalFile = globalThis.File
const originalFormData = globalThis.FormData

afterEach(() => {
  globalThis.fetch = originalFetch
  globalThis.File = originalFile
  globalThis.FormData = originalFormData
})

test('document listing requires authentication and validates the response', async () => {
  globalThis.fetch = async (url, options) => {
    assert.match(url, /\/fenix\/v1\/documents$/)
    assert.equal(options.headers.Authorization, 'Bearer token')
    return { ok: true, json: async () => [] }
  }
  await assert.rejects(fetchDocuments(''), /inte inloggad/)
  assert.deepEqual(await fetchDocuments('Bearer token'), [])
})

test('document upload sends the file as multipart data', async () => {
  const formData = new Map()
  globalThis.FormData = class {
    append(key, value) { formData.set(key, value) }
  }
  globalThis.File = class {}
  const file = new File()
  globalThis.fetch = async (url, options) => {
    assert.match(url, /\/fenix\/v1\/documents$/)
    assert.equal(options.method, 'POST')
    assert.equal(options.headers.Authorization, 'Bearer token')
    assert.equal(formData.get('title'), 'Mötesanteckningar')
    assert.equal(formData.get('file'), file)
    return { ok: true, json: async () => ({ id: 7 }) }
  }

  assert.equal((await createDocument('Bearer token', '  Mötesanteckningar  ', file)).id, 7)
})

test('document deletion uses the authenticated owner endpoint', async () => {
  globalThis.fetch = async (url, options) => {
    assert.match(url, /\/fenix\/v1\/documents\/7$/)
    assert.equal(options.method, 'DELETE')
    assert.equal(options.headers.Authorization, 'Bearer token')
    return { ok: true, json: async () => ({ deleted: true }) }
  }

  assert.deepEqual(await deleteDocument('Bearer token', 7), { deleted: true })
})

test('document requests do not expose unrelated server messages', async () => {
  globalThis.fetch = async () => ({
    ok: false,
    status: 401,
    json: async () => ({ code: 'rest_forbidden', message: 'Sorry, you are not allowed to do that.' })
  })

  await assert.rejects(fetchDocuments('Bearer expired'), /Kunde inte hämta dokument \(401\)/)
})

test('download reports non-portal errors in Swedish', async () => {
  globalThis.fetch = async () => ({
    ok: false,
    status: 401,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ code: 'rest_forbidden', message: 'Sorry, you are not allowed to do that.' })
  })

  await assert.rejects(downloadDocument('Bearer expired', { id: 7 }), /Dokumentet kunde inte hämtas \(401\)/)
})
