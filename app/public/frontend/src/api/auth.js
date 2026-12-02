import { WP_API as API_BASE, JWT_API as JWT_API_BASE } from './config.js'

export function getAuthHeader(token) {
  return `Bearer ${token}`
}

async function readResponse(res, failureMessage) {
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const messages = {
      jwt_auth_invalid_username: 'Okänt användarnamn. Kontrollera igen eller använd din e-postadress.',
      jwt_auth_incorrect_password: 'Lösenordet är felaktigt. Försök igen.',
      jwt_auth_invalid_email: 'Okänd e-postadress. Kontrollera adressen och försök igen.',
      jwt_auth_failed: 'Inloggningen misslyckades. Kontrollera dina uppgifter och försök igen.',
      '[jwt_auth] invalid_username': 'Okänt användarnamn. Kontrollera igen eller använd din e-postadress.',
      '[jwt_auth] incorrect_password': 'Lösenordet är felaktigt. Försök igen.',
    }
    throw new Error(messages[data?.code] || `${failureMessage} (${res.status})`)
  }
  return data
}

export async function login(identifier, password) {
  const tokenRes = await fetch(`${JWT_API_BASE}/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      username: identifier,
      password
    })
  })
  const tokenData = await readResponse(tokenRes, 'Inloggningen misslyckades')
  if (typeof tokenData?.token !== 'string' || !tokenData.token) {
    throw new Error('Inloggningen returnerade inga giltiga behörighetsuppgifter.')
  }

  const authHeader = getAuthHeader(tokenData.token)
  const user = await fetchUserProfile(authHeader)
  return { user, authHeader }
}

export async function fetchUserProfile(authHeader) {
  const res = await fetch(`${API_BASE}/users/me?context=edit`, {
    headers: { 'Authorization': authHeader }
  })
  const user = await readResponse(res, 'Kunde inte hämta profilen')
  if (!user || typeof user !== 'object' || typeof user.id !== 'number') {
    throw new Error('Profilsvaret var ogiltigt.')
  }
  return user
}