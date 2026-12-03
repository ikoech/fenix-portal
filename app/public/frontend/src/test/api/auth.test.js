import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { login } from '../../api/auth.js'

const originalFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = originalFetch })

test('unknown username login error is translated without exposing HTML', async () => {
  globalThis.fetch = async () => ({
    ok: false,
    status: 403,
    json: async () => ({
      code: 'jwt_auth_invalid_username',
      message: '<strong>Error:</strong> Unknown username. Check again or try your email address.'
    })
  })

  await assert.rejects(
    login('missing-user', 'secret'),
    /Okänt användarnamn\. Kontrollera igen eller använd din e-postadress\./
  )
})

test('unrecognized login errors use a Swedish fallback', async () => {
  globalThis.fetch = async () => ({
    ok: false,
    status: 500,
    json: async () => ({ code: 'unexpected', message: 'Internal server error' })
  })

  await assert.rejects(login('user', 'secret'), /Inloggningen misslyckades \(500\)/)
})
