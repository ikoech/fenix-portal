import { WP_API as API_BASE, FENIX_API } from './config.js'
const SIGNUPS_API = `${FENIX_API}/event-signups`

export async function fetchEvents() {
  const events = []
  let page = 1
  let totalPages = 1
  do {
    const res = await fetch(`${API_BASE}/event?per_page=100&page=${page}&_embed=1`)
    if (!res.ok) throw new Error(`Kunde inte hämta evenemang (${res.status})`)
    const data = await res.json()
    if (!Array.isArray(data)) throw new Error('Svaret med evenemang var ogiltigt.')
    events.push(...data)
    const pages = Number(res.headers.get('X-WP-TotalPages'))
    totalPages = Number.isInteger(pages) && pages > 0 ? pages : (data.length === 100 ? page + 1 : page)
    page += 1
  } while (page <= totalPages)
  return events
}

export async function fetchEventSignupSummary(authHeader) {
  if (!authHeader) throw new Error('Du är inte inloggad. Logga in och försök igen.')

  const res = await fetch(SIGNUPS_API, {
    cache: 'no-store',
    headers: { Authorization: authHeader }
  })
  if (!res.ok) {
    const error = await res.json().catch(() => null)
    throw new Error(error?.message || `Kunde inte hämta anmälningar (${res.status})`)
  }
  const summary = await res.json()
  if (!summary || typeof summary !== 'object' || !summary.counts || !summary.signupIds ||
      !summary.breakdown || !summary.attendees || !summary.cancelled ||
      !summary.absences || !summary.myAbsences) {
    throw new Error('Svaret med anmälningar var ogiltigt.')
  }
  return summary
}

export async function reportEventAbsence(authHeader, eventId, substituteName = '') {
  if (!authHeader) throw new Error('Du är inte inloggad. Logga in och försök igen.')

  const res = await fetch(`${FENIX_API}/event-absences`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader
    },
    body: JSON.stringify({
      event_id: eventId,
      substitute_name: substituteName.trim()
    })
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(data?.message || `Kunde inte rapportera frånvaro (${res.status})`)
  return data
}

export async function deleteEventAbsence(authHeader, eventId) {
  if (!authHeader) throw new Error('Du är inte inloggad. Logga in och försök igen.')

  const res = await fetch(`${FENIX_API}/event-absences/${eventId}`, {
    method: 'DELETE',
    headers: { Authorization: authHeader }
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(data?.message || `Kunde inte ta bort frånvaro (${res.status})`)
  return data
}

export async function createEventSignup(authHeader, eventId, memberId) {
  const res = await fetch(SIGNUPS_API, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': authHeader
    },
    body: JSON.stringify({
      event_id: eventId,
      ...(memberId ? { member_id: memberId } : {})
    })
  })
  if (!res.ok) {
    const error = await res.json()
    throw new Error(error.message || `Anmälan misslyckades (${res.status})`)
  }
  return res.json()
}

export async function deleteEventSignup(authHeader, signupId) {
  const res = await fetch(`${SIGNUPS_API}/${signupId}`, {
    method: 'DELETE',
    headers: { 'Authorization': authHeader }
  })
  if (!res.ok) {
    const error = await res.json()
    throw new Error(error.message || `Kunde inte avboka anmälan (${res.status})`)
  }
  return res.json()
}

async function guestRequest(authHeader, url, options) {
  if (!authHeader) throw new Error('Du är inte inloggad. Logga in och försök igen.')
  const res = await fetch(url, {
    ...options,
    headers: { Authorization: authHeader, 'Content-Type': 'application/json' }
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(data?.message || `Gästbegäran misslyckades (${res.status})`)
  return data
}

export function addEventGuest(authHeader, signupId, name, email, company = '') {
  return guestRequest(authHeader, `${SIGNUPS_API}/${signupId}/guests`, {
    method: 'POST', body: JSON.stringify({ name: name.trim(), email: email.trim(), company: company.trim() })
  })
}

export function removeEventGuest(authHeader, signupId, guestId) {
  return guestRequest(authHeader, `${SIGNUPS_API}/${signupId}/guests/${encodeURIComponent(guestId)}`, {
    method: 'DELETE'
  })
}

export async function fetchEventSignups(authHeader) {
  if (!authHeader) throw new Error('Du är inte inloggad. Logga in och försök igen.')

  const res = await fetch(`${API_BASE}/event-signups`, {
    headers: { Authorization: authHeader }
  })
  if (!res.ok) throw new Error(`Kunde inte hämta anmälningar (${res.status})`)
  return res.json()
}