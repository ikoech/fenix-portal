import { WP_API as API_BASE } from './config.js'

export async function fetchAllWithCount(endpoint, authHeader) {
  const items = []
  const perPage = 100
  let page = 1
  let totalPages = 1

  do {
    const res = await fetch(`${API_BASE}/${endpoint}?per_page=${perPage}&page=${page}`, {
      headers: { 'Authorization': authHeader }
    })
    const data = await res.json().catch(() => null)
    if (!res.ok) {
      throw new Error(data?.message || `Kunde inte hämta ${endpoint} (${res.status})`)
    }
    if (!Array.isArray(data)) {
      throw new Error(`Svaret från ${endpoint} var ogiltigt`)
    }

    items.push(...data)
    const headerTotalPages = Number(res.headers.get('X-WP-TotalPages'))
    totalPages = Number.isInteger(headerTotalPages) && headerTotalPages > 0
      ? headerTotalPages
      : (data.length === perPage ? page + 1 : page)
    page += 1
  } while (page <= totalPages)

  return items
}

export async function updateEvent(authHeader, eventId, data) {
  const res = await fetch(`${API_BASE}/event/${eventId}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': authHeader
    },
    body: JSON.stringify(data)
  })
  if (!res.ok) throw new Error('Kunde inte uppdatera evenemanget')
  return res.json()
}

export async function deleteEvent(authHeader, eventId) {
  const res = await fetch(`${API_BASE}/event/${eventId}`, {
    method: 'DELETE',
    headers: { 'Authorization': authHeader }
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    throw new Error(data?.message || `Kunde inte ta bort evenemanget (${res.status})`)
  }
  return data
}
