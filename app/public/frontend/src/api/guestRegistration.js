import { FENIX_API } from './config.js'

const GUEST_REGISTRATION_API = `${FENIX_API}/guest-registrations`

async function readResponse(response, failureMessage) {
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(data?.message || `${failureMessage} (${response.status})`)
  }
  return data
}

export async function fetchGuestRegistrationOptions() {
  const response = await fetch(`${FENIX_API}/guest-registration-options`, { cache: 'no-store' })
  const data = await readResponse(response, 'Kunde inte hämta möten')
  if (!Array.isArray(data) || data.some(event =>
    !event || !Number.isInteger(event.id) || typeof event.title !== 'string' ||
    typeof event.date !== 'string' || !Array.isArray(event.hosts) ||
    event.hosts.some(host => !host || !Number.isInteger(host.id) || typeof host.name !== 'string')
  )) {
    throw new Error('Svaret innehöll inte giltiga möten och värdar.')
  }
  return data
}

export async function submitGuestRegistration(fields) {
  const response = await fetch(GUEST_REGISTRATION_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(fields)
  })
  const data = await readResponse(response, 'Gästanmälan misslyckades')
  if (!data || typeof data.message !== 'string' || !data.email_status ||
    ['guest', 'inviter', 'team_lead'].some(key => typeof data.email_status[key] !== 'boolean')) {
    throw new Error('Gästanmälan kunde inte bekräftas. Kontakta info@natverketfenix.se innan du försöker igen.')
  }
  return data
}
