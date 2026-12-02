import { FENIX_API, WP_API } from './config.js'

async function readResponse(res, failureMessage) {
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const message = String(data?.code || '').startsWith('fenix_')
      ? data?.message
      : null
    throw new Error(message || `${failureMessage} (${res.status})`)
  }
  return data
}

export async function fetchMembers() {
  const members = []
  const perPage = 100
  let page = 1
  let totalPages = 1

  do {
    const res = await fetch(`${FENIX_API}/members?per_page=${perPage}&page=${page}`, {
      cache: 'no-store'
    })
    const data = await readResponse(res, 'Kunde inte hämta medlemmar')

    if (!Array.isArray(data)) {
      throw new Error('Svaret med medlemmar var ogiltigt.')
    }

    members.push(...data)

    const headerTotalPages = Number(res.headers.get('X-WP-TotalPages'))
    totalPages = Number.isInteger(headerTotalPages) && headerTotalPages > 0
      ? headerTotalPages
      : (data.length === perPage ? page + 1 : page)
    page += 1
  } while (page <= totalPages)

  return members
}

export async function updateMember(authHeader, userId, data) {
  if (!authHeader) throw new Error('Du är inte inloggad. Logga in och försök igen.')
  if (!userId) throw new Error('Det gick inte att identifiera medlemmen som ska uppdateras.')

  const res = await fetch(`${FENIX_API}/users/${userId}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader
    },
    body: JSON.stringify(data)
  })
  return readResponse(res, 'Kunde inte uppdatera medlemmen')
}

export async function uploadMemberPhoto(authHeader, userId, file) {
  if (!authHeader) throw new Error('Du är inte inloggad. Logga in och försök igen.')
  if (!userId) throw new Error('Det gick inte att identifiera medlemmen som ska uppdateras.')
  if (!(file instanceof File)) throw new Error('Välj en bild att ladda upp.')

  const form = new FormData()
  form.append('photo', file)

  const res = await fetch(`${FENIX_API}/users/${userId}/photo`, {
    method: 'POST',
    headers: { Authorization: authHeader },
    body: form
  })
  return readResponse(res, 'Kunde inte ladda upp profilbilden')
}

export async function changePassword(authHeader, currentPassword, newPassword) {
  if (!authHeader) throw new Error('Du är inte inloggad. Logga in och försök igen.')

  const res = await fetch(`${FENIX_API}/users/me/password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader
    },
    body: JSON.stringify({ current_password: currentPassword, new_password: newPassword })
  })
  return readResponse(res, 'Kunde inte byta lösenord')
}

export async function deleteMember(authHeader, userId) {
  if (!authHeader) throw new Error('Du är inte inloggad. Logga in och försök igen.')

  const res = await fetch(`${WP_API}/users/${userId}?force=true&reassign=false`, {
    method: 'DELETE',
    headers: { Authorization: authHeader }
  })
  return readResponse(res, 'Kunde inte ta bort medlemmen')
}