import { useEffect, useState } from 'react'
import { fetchGuestRegistrationOptions, submitGuestRegistration } from '../api/guestRegistration'
import { formatACFDate } from '../utils/date'
import '../css/GuestApplication.css'

function GuestApplication() {
  const [events, setEvents] = useState([])
  const [eventId, setEventId] = useState('')
  const [inviterId, setInviterId] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let active = true
    fetchGuestRegistrationOptions()
      .then(data => {
        if (active) setEvents(data)
      })
      .catch(err => {
        if (active) setLoadError(err.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => { active = false }
  }, [])

  const selectedEvent = events.find(event => String(event.id) === eventId)
  const handleSubmit = async event => {
    event.preventDefault()
    if (submitting) return

    const form = event.currentTarget
    const data = new FormData(form)
    const fields = {
      name: data.get('name'),
      company: data.get('company'),
      email: data.get('email'),
      phone: data.get('phone'),
      industry: data.get('industry'),
      event_id: Number(data.get('event_id')),
      inviter_id: Number(data.get('inviter_id')),
      consent: data.has('consent')
    }

    setError('')
    setSubmitting(true)
    try {
      const response = await submitGuestRegistration(fields)
      setResult(response)
      form.reset()
      setEventId('')
      setInviterId('')
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  const clearForm = () => {
    setEventId('')
    setInviterId('')
    setError('')
  }

  return (
    <section className="guest-application">
      <header className="guest-application-heading">
        <p>Besök oss</p>
        <h1>Besök oss som gäst</h1>
      </header>

      {result ? (
        <section className={`guest-application-result${Object.values(result.email_status).every(Boolean) ? '' : ' guest-application-result--warning'}`} role="status">
          <h2>{Object.values(result.email_status).every(Boolean) ? 'Tack, din anmälan är klar!' : 'Din anmälan är registrerad'}</h2>
          <p>{result.message}</p>
          <button type="button" onClick={() => setResult(null)}>Gör en ny anmälan</button>
        </section>
      ) : (
        <form className="guest-application-form" onSubmit={handleSubmit} onReset={clearForm}>
          <div className="guest-application-intro">
            <h2>Gäst-anmälan</h2>
            <p><strong>Här anmäler du dig som gäst till Affärsnätverket Fenix.</strong></p>
            <p>Fyll i dina uppgifter och välj mötet samt medlemmen som bjudit in dig. Du behöver inte invänta något godkännande.</p>
            <p>När anmälan är klar skickas en bekräftelse med mötets datum, tid och plats till dig. Samma information skickas till din värd och teamansvarig.</p>
            <div className="guest-application-note">
              <span aria-hidden="true">✓</span>
              <span>Fält markerade med <strong>*</strong> är obligatoriska.</span>
            </div>
          </div>

          {loading && <p className="guest-application-message" role="status">Hämtar kommande möten...</p>}
          {loadError && <p className="guest-application-error" role="alert">{loadError}</p>}
          {!loading && !loadError && events.length === 0 && (
            <p className="guest-application-message">Det finns inga kommande möten med anmälda värdar just nu.</p>
          )}

          {!loading && !loadError && events.length > 0 && (
            <>
              <div className="guest-application-field">
                <label htmlFor="guest-name">Namn (Gäst) <span>*</span></label>
                <input id="guest-name" name="name" type="text" placeholder="Ditt svar" autoComplete="name" maxLength="200" required />
              </div>

              <div className="guest-application-field">
                <label htmlFor="guest-company">Företag (Gäst)</label>
                <input id="guest-company" name="company" type="text" placeholder="Ditt svar" autoComplete="organization" maxLength="200" />
              </div>

              <div className="guest-application-field">
                <label htmlFor="guest-email">Mejladress (Gäst) <span>*</span></label>
                <input id="guest-email" name="email" type="email" placeholder="Ditt svar" autoComplete="email" maxLength="254" required />
              </div>

              <div className="guest-application-field">
                <label htmlFor="guest-phone">Telefonnummer (Gäst) <span>*</span></label>
                <input id="guest-phone" name="phone" type="tel" placeholder="Ditt svar" autoComplete="tel" maxLength="64" required />
              </div>

              <div className="guest-application-field">
                <label htmlFor="guest-industry">Bransch/expertområde (Gäst) <span>*</span></label>
                <input id="guest-industry" name="industry" type="text" placeholder="Ditt svar" maxLength="200" required />
              </div>

              <div className="guest-application-field">
                <label htmlFor="guest-event">Vilket möte önskar du delta i som gäst? <span>*</span></label>
                <select
                  id="guest-event"
                  name="event_id"
                  value={eventId}
                  onChange={event => {
                    setEventId(event.target.value)
                    setInviterId('')
                  }}
                  required
                >
                  <option value="">Välj ett möte</option>
                  {events.map(meeting => (
                    <option key={meeting.id} value={meeting.id}>
                      {meeting.title} · {formatACFDate(meeting.date)}
                      {meeting.time ? ` · ${meeting.time}` : ''}
                    </option>
                  ))}
                </select>
                {selectedEvent && <small>{selectedEvent.location || 'Plats meddelas senare'}</small>}
              </div>

              <div className="guest-application-field">
                <label htmlFor="guest-inviter">Vem har bjudit in dig? <span>*</span></label>
                <select
                  id="guest-inviter"
                  name="inviter_id"
                  value={inviterId}
                  onChange={event => setInviterId(event.target.value)}
                  disabled={!selectedEvent}
                  required
                >
                  <option value="">Välj en medlem</option>
                  {selectedEvent?.hosts.map(host => (
                    <option key={host.id} value={host.id}>
                      {host.name}{host.company ? ` · ${host.company}` : ''}
                    </option>
                  ))}
                </select>
                <small>Värden behöver vara anmäld till mötet.</small>
              </div>

              <div className="guest-application-consent">
                <label>
                  <input type="checkbox" name="consent" required />
                  <span>Jag godkänner att Affärsnätverket Fenix behandlar mina personuppgifter för att hantera min gästanmälan enligt <a href="/portal?tab=integrity-policy" target="_blank" rel="noopener noreferrer">integritetspolicyn</a>. <strong>*</strong></span>
                </label>
              </div>
            </>
          )}

          {error && <p className="guest-application-error" role="alert">{error}</p>}
          {!loading && !loadError && events.length > 0 && (
            <div className="guest-application-actions">
              <button type="submit" disabled={submitting}>{submitting ? 'Skickar...' : 'Skicka'}</button>
              <button type="reset" disabled={submitting}>Rensa formuläret</button>
            </div>
          )}
        </form>
      )}
    </section>
  )
}

export default GuestApplication
