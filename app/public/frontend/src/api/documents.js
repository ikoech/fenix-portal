import { FENIX_API } from './config.js'

function authHeaders(authHeader) {
  if (!authHeader) throw new Error('Du är inte inloggad. Logga in och försök igen.')
  return { Authorization: authHeader }
}

async function responseData(response, fallback) {
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const message = String(data?.code || '').startsWith('fenix_') ? data?.message : null
    throw new Error(message || fallback)
  }
  return data
}

export async function fetchDocuments(authHeader) {
  const response = await fetch(`${FENIX_API}/documents`, {
    cache: 'no-store',
    headers: authHeaders(authHeader)
  })
  const data = await responseData(response, `Kunde inte hämta dokument (${response.status}).`)
  if (!Array.isArray(data)) throw new Error('Svaret med dokument var ogiltigt.')
  return data
}

export async function createDocument(authHeader, title, file) {
  if (!(file instanceof File)) throw new Error('Välj en fil att ladda upp.')
  const body = new FormData()
  body.append('title', title.trim())
  body.append('file', file)
  const response = await fetch(`${FENIX_API}/documents`, {
    method: 'POST',
    headers: authHeaders(authHeader),
    body
  })
  return responseData(response, `Dokumentet kunde inte laddas upp (${response.status}).`)
}

export async function deleteDocument(authHeader, documentId) {
  const response = await fetch(`${FENIX_API}/documents/${encodeURIComponent(documentId)}`, {
    method: 'DELETE',
    headers: authHeaders(authHeader)
  })
  return responseData(response, `Dokumentet kunde inte tas bort (${response.status}).`)
}

export async function downloadDocument(authHeader, document) {
  if (document.file_url) return document.file_url
  const response = await fetch(`${FENIX_API}/documents/${encodeURIComponent(document.id)}/download`, {
    headers: authHeaders(authHeader)
  })
  const data = response.headers.get('content-type')?.includes('application/json')
    ? await response.json().catch(() => null)
    : null
  if (!response.ok) {
    const message = String(data?.code || '').startsWith('fenix_') ? data?.message : null
    throw new Error(message || `Dokumentet kunde inte hämtas (${response.status}).`)
  }
  if (data?.redirect_url) return data.redirect_url

  const blob = await response.blob()
  return { blob, fileName: document.file_name || document.title || 'dokument' }
}
