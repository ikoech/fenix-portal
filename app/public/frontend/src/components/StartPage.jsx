import { useEffect, useState } from 'react'
import { fetchEvents, fetchEventSignupSummary } from '../api/events'
import { fetchMemberDirectory } from '../api/directory'
import { fetchMembers } from '../api/members'
import { listMeetingApplicants } from '../api/applications'
import { WP_API as API } from '../api/config'
import { parseEventDate as parseAcfDate, selectNextEvent, buildRosterPrintHtml, downloadRosterCSV } from '../utils/eventRoster'
import { getGuestStatus } from '../utils/guestStatus'
import { ErrorMessage, LoadingIndicator } from './StatusMessages'
import '../css/GuestStatus.css'
import '../css/StartPage.css'

const fmtKr = n => new Intl.NumberFormat('sv-SE').format(n) + ' kr'

/** Format ACF date to string */
const fmtDate = iso => {
  const d = parseAcfDate(iso)
  if (!d) return 'Inget datum'
  return d.toLocaleDateString('sv-SE', { weekday: 'short', day: 'numeric', month: 'short' })
}
/** Check if ACF date is within this week */
const isThisWeek = iso => {
  const d = parseAcfDate(iso)
  if (!d) return false
  const now = new Date()
  const mon = new Date(now)
  mon.setDate(now.getDate() - ((now.getDay() + 6) % 7))
  mon.setHours(0, 0, 0, 0)
  const sun = new Date(mon)
  sun.setDate(mon.getDate() + 7)
  return d >= mon && d < sun
}
/** Start page component */
export default function StartPage({ user }) {
  const [stats, setStats] = useState({ members: null, week: null, attending: null, tfa: null })
  const [events, setEvents] = useState([])
  const [currentEvent, setCurrentEvent] = useState(null)
  const [attendees, setAttendees] = useState([])
  const [cancelled, setCancelled] = useState([])
  const [members, setMembers] = useState([])
  const [absences, setAbsences] = useState({})
  const [counts, setCounts] = useState({})
  const [breakdown, setBreakdown] = useState({})
  const [err, setErr] = useState(null)
  const [loaded, setLoaded] = useState(false)
  const [downloadingWorkbook, setDownloadingWorkbook] = useState(false)
  const [today] = useState(() => {
    const date = new Date()
    date.setHours(0, 0, 0, 0)
    return date
  })

  useEffect(() => {
    const auth = sessionStorage.getItem('fenix_auth')
    const headers = auth ? { Authorization: auth } : {}
    let live = true

    async function load() {
      try {
        // Events ascending by ACF date (client-side sort since meta isn't queryable)
        const [evs, memberDirectory] = await Promise.all([fetchEvents(), fetchMembers()])
        evs.sort((a, b) => {
          const da = parseAcfDate(a.acf?.event_date)
          const db = parseAcfDate(b.acf?.event_date)
          if (!da) return 1
          if (!db) return -1
          return da - db
        })

        // TFA total sum deal_amount across all pages
        let tfa = 0, page = 1
        for (;;) {
        const res = await fetch(`${API}/tfa?per_page=100&page=${page}`, { headers })
        if (!res.ok) break
        const rows = await res.json()
        if (!Array.isArray(rows) || rows.length === 0) break
        tfa += rows.reduce((s, r) => {
            const raw = r.acf?.deal_amount
            if (raw == null) return s
            // Strip commas, spaces, and other non-digits except decimal point
            const num = Number(String(raw).replace(/[^0-9.]/g, ''))
            return s + (isNaN(num) ? 0 : num)
        }, 0)
        if (rows.length < 100) break
        page += 1
        }

        // Signup counts and attendees come from the custom signup summary endpoint
        const summary = await fetchEventSignupSummary(auth)
        const next = selectNextEvent(evs, today)

        const people = next ? (summary.attendees?.[next.id] ?? []) : []
        const cancelledPeople = next ? (summary.cancelled?.[next.id] ?? []) : []
        const nextCount = next ? Number(summary.counts[next.id]) || 0 : 0

        if (!live) return
        setEvents([...evs].reverse())
        setCurrentEvent(next)
        setMembers(memberDirectory)
        setCounts(summary.counts)
        setBreakdown(summary.breakdown)
        setAttendees(people)
        setCancelled(cancelledPeople)
        setAbsences(summary.absences)
        setStats({
          members: memberDirectory.length,
          week: evs.filter(e => isThisWeek(e.acf?.event_date)).length,
          attending: nextCount,
          tfa,
        })
        setLoaded(true)
      } catch (e) {
        if (live) setErr(e.message)
      }
    }

    load()
    return () => { live = false }
  }, [today])

  const printSignupList = async () => {
    if (!currentEvent) return

    const titleDocument = new DOMParser().parseFromString(currentEvent.title?.rendered || 'Event', 'text/html')
    const title = titleDocument.documentElement.textContent || 'Event'
    const printWindow = window.open('', '_blank')
    if (!printWindow) {
      setErr('Utskriftsfönstret kunde inte öppnas. Tillåt popup-fönster och försök igen.')
      return
    }

    try {
      const summary = await fetchEventSignupSummary(sessionStorage.getItem('fenix_auth'))
      const eventDate = parseAcfDate(currentEvent.acf?.event_date)
      const printDate = eventDate ? eventDate.toLocaleDateString('sv-SE', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Inget datum'
      printWindow.document.write(buildRosterPrintHtml(title, printDate,
        summary.attendees[currentEvent.id] || [], summary.cancelled[currentEvent.id] || []))
      printWindow.document.close()
      printWindow.focus()
      window.setTimeout(() => printWindow.print(), 250)
    } catch (e) {
      printWindow.close()
      setErr(e.message)
    }
  }

  const downloadSignupList = async () => {
    if (!currentEvent) return

    const titleDocument = new DOMParser().parseFromString(currentEvent.title?.rendered || 'Event', 'text/html')
    const title = titleDocument.documentElement.textContent || 'Event'
    const eventDate = parseAcfDate(currentEvent.acf?.event_date)
    const csvDate = eventDate ? eventDate.toLocaleDateString('sv-SE') : 'Inget datum'

    try {
      const summary = await fetchEventSignupSummary(sessionStorage.getItem('fenix_auth'))
      downloadRosterCSV(title, csvDate, summary.attendees[currentEvent.id] || [])
    } catch (e) {
      setErr(e.message)
    }
  }

  const downloadMeetingList = async () => {
    if (!currentEvent) return

    const titleDocument = new DOMParser().parseFromString(currentEvent.title?.rendered || 'Möte', 'text/html')
    const title = titleDocument.documentElement.textContent || 'Möte'
    const eventDate = parseAcfDate(currentEvent.acf?.event_date)
    const displayDate = eventDate
      ? eventDate.toLocaleDateString('sv-SE', { day: 'numeric', month: 'long', year: 'numeric' })
      : 'Inget datum'
    const auth = sessionStorage.getItem('fenix_auth')

    setDownloadingWorkbook(true)
    setErr(null)
    try {
      const [directory, summary, applicants] = await Promise.all([
        fetchMemberDirectory(auth),
        fetchEventSignupSummary(auth),
        listMeetingApplicants(auth),
      ])
      const { downloadMeetingWorkbook } = await import('../utils/meetingWorkbook')
      await downloadMeetingWorkbook({
        title,
        eventDate: displayDate,
        members: directory.filter(row => row.type === 'member'),
        attendees: summary.attendees[currentEvent.id] || [],
        absences: summary.absences[currentEvent.id] || [],
        applicants,
      })
    } catch (error) {
      setErr(`Möteslistan kunde inte laddas ner: ${error.message}`)
    } finally {
      setDownloadingWorkbook(false)
    }
  }

  const cards = [
    { label: 'Medlemmar totalt', value: stats.members },
    { label: 'Veckans event', value: stats.week },
    { label: 'Kommande', value: stats.attending },
    { label: 'TFA totalt', value: stats.tfa !== null ? fmtKr(stats.tfa) : null },
  ]
  const upcomingEvents = events
    .filter(event => {
      const date = parseAcfDate(event.acf?.event_date)
      return date && date >= today
    })
    .sort((left, right) => parseAcfDate(left.acf?.event_date) - parseAcfDate(right.acf?.event_date))
  const attendingMemberIds = new Set(
    attendees.filter(person => person.type === 'member').map(person => Number(person.id))
  )
  const reportedAbsences = new Map(
    (absences[currentEvent?.id] || []).map(absence => [Number(absence.id), absence])
  )
  const absentMembers = members.filter(member => !attendingMemberIds.has(Number(member.id)))

  return (
    <div className="startpage">
      <section className="sp-hero">
        <h1>Hej, {user?.name} 👋</h1>
        <p>Välkommen till Fenix Medlemsportal</p>
      </section>

      <ErrorMessage>{err}</ErrorMessage>
      {!loaded && !err && <LoadingIndicator />}

      {loaded && <><section className="sp-stats">
        {cards.map(c => (
          <article className="stat-card" key={c.label}>
            <span className="stat-value">{c.value ?? '–'}</span>
            <span className="stat-label">{c.label}</span>
          </article>
        ))}
      </section>

      <div className="sp-grid">
        <section className="sp-panel">
          <h2>Kommande event</h2>
          {loaded && upcomingEvents.length === 0 && <p className="muted">Inga kommande event.</p>}
          <ul className="event-list">
            {upcomingEvents.slice(0, 5).map(ev => (
              <li key={ev.id}>
                <div>
                  <strong className="ev-title" dangerouslySetInnerHTML={{ __html: ev.title?.rendered ?? '' }} />
                  <small className="ev-meta">
                    {fmtDate(ev.acf?.event_date)}
                    {ev.acf?.event_time ? ` ${ev.acf.event_time}` : ''}
                    {ev.acf?.location ? ` · ${ev.acf.location}` : ''}
                  </small>
                </div>
                <span className="pill">
                  {Number(counts[ev.id]) || 0} deltagare
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="sp-panel">
          <div className="signup-panel-header">
            <div>
              <h2>{currentEvent ? `Deltagare: ${currentEvent.title?.rendered?.replace(/<[^>]*>/g, '')}` : 'Deltagare'}</h2>
              {currentEvent && <p className="ev-meta">{fmtDate(currentEvent.acf?.event_date)}</p>}
            </div>
          </div>
          {loaded && !currentEvent && <p className="muted">Inga kommande event.</p>}
          {currentEvent && <p className="ev-meta">
            {attendees.filter(person => person.type === 'member' || person.status === 'active').length} aktiva deltagare · {breakdown[currentEvent.id]?.members || 0} medlemmar, {breakdown[currentEvent.id]?.guests || 0} gäster
          </p>}
          {currentEvent && (
            <div className="signup-download-actions" aria-label="Ladda ner listor">
              <button className="download-signups download-signups--primary" type="button" onClick={downloadMeetingList} disabled={downloadingWorkbook}>
                {downloadingWorkbook ? 'Skapar möteslista...' : 'Ladda ner möteslista (Excel)'}
              </button>
              <button className="download-signups" type="button" onClick={downloadSignupList}>
                Ladda ner deltagarlista (CSV)
              </button>
              <button className="download-signups" type="button" onClick={printSignupList}>
                Skriv ut deltagarlista / spara PDF
              </button>
            </div>
          )}
          {currentEvent && attendees.length === 0 && <p className="muted">Inga anmälda än.</p>}
          {attendees.length > 0 && (
            <>
              <h3 className="signup-list-heading">Deltagare ({attendees.length})</h3>
              <ul className="member-list">
                {attendees.map(m => (
                  <li key={`${m.signup_id}-${m.type}-${m.id}`}>
                    {m.avatar_url && (
                      <img
                        className="avatar"
                        src={m.avatar_url}
                        alt=""
                        onError={e => { e.target.style.display = 'none' }}
                      />
                    )}
                    <span>{m.name}<small className="roster-type">
                      {m.type === 'guest' ? <>Gäst inbjuden av {m.inviter_name} · <span className={getGuestStatus(m).className}>{getGuestStatus(m).label}</span></> : 'Medlem'}
                      {m.company ? ` · ${m.company}` : ''}
                      {m.email ? ` · ${m.email}` : ''}
                    </small></span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {cancelled.length > 0 && (
            <>
              <h3 className="signup-list-heading cancelled-heading">Avanmälda ({cancelled.length})</h3>
              <ul className="member-list cancelled-list">
                {cancelled.map(m => <li key={`${m.signup_id}-${m.type}-${m.id}`}>{m.name}{m.type === 'guest' ? ` · Gäst inbjuden av ${m.inviter_name}${m.email ? ` · ${m.email}` : ''}` : ' · Medlem'}</li>)}
              </ul>
            </>
          )}
          {currentEvent && absentMembers.length > 0 && (
            <>
              <h3 className="signup-list-heading absence-heading">Frånvarande / ej anmälda ({absentMembers.length})</h3>
              <ul className="member-list absence-list">
                {absentMembers.map(member => {
                  const absence = reportedAbsences.get(Number(member.id))
                  return (
                    <li key={member.id}>
                      {member.acf?.photo && (
                        <img
                          className="avatar"
                          src={member.acf.photo}
                          alt=""
                          onError={e => { e.target.style.display = 'none' }}
                        />
                      )}
                      <span>
                        {member.name}
                        <small className="roster-type">
                          {absence
                            ? `Frånvaro anmäld${absence.substitute?.name ? ` · Ersättare: ${absence.substitute.name}` : ''}`
                            : 'Inte anmäld'}
                          {member.acf?.company ? ` · ${member.acf.company}` : ''}
                        </small>
                      </span>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </section>
      </div>
      </>}
    </div>
  )
}