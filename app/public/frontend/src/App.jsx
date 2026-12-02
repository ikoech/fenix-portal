import { useState, useEffect } from 'react'
import { login } from './api/auth'
import Login from './components/Login'
import EventsTab from './components/EventsTab'
import ProfileTab from './components/ProfileTab'
import MembersTab from './components/MembersTab'
import TfaTab from './components/TfaTab'
import DocumentTab from './components/DocumentsTab'
import ContactPage from './components/ContactPage'
import Header from './components/Header'
import Footer from './components/Footer'
import AdminTab from './components/AdminTab'
import { fetchUserProfile } from './api/auth'
import StartPage from './components/StartPage'
import ApplicationPage from './components/ApplicationPage'
import GuestApplication from './components/GuestApplication'
import { ErrorMessage, LoadingIndicator } from './components/StatusMessages'
import './App.css'

function getInitialTab() {
  const params = new URLSearchParams(window.location.search)
  const tabParam = params.get('tab')
  const pathname = window.location.pathname.replace(/\/+$/, '')
  if (!tabParam && pathname === '/bli-medlem') return 'application'
  if (!tabParam && pathname === '/gastanmalan') return 'guest-application'
  const validTabs = ['start', 'events', 'profile', 'admin', 'members', 'tfa', 'Documents', 'contact', 'application', 'guest-application']
  return tabParam && validTabs.includes(tabParam) ? tabParam : 'start'
}

function tabUrl(tab) {
  const url = new URL(window.location.href)
  if (tab === 'start') {
    url.searchParams.delete('tab')
  } else {
    url.searchParams.set('tab', tab)
  }
  if (tab !== 'admin') url.searchParams.delete('section')
  return `${url.pathname}${url.search}${url.hash}`
}

function App() {
  const [user, setUser] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState(getInitialTab)
  const [showLogin, setShowLogin] = useState(false)
  const [loginNotice, setLoginNotice] = useState('')

  const changeTab = tab => {
    setActiveTab(tab)
    if (getInitialTab() === tab) return

    window.history.pushState({ tab }, '', tabUrl(tab))
  }

  useEffect(() => {
    const handlePopState = () => setActiveTab(getInitialTab())
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  // Restore session on load
  useEffect(() => {
    const savedAuth = sessionStorage.getItem('fenix_auth')
    let cancelled = false

    async function restoreSession() {
      if (!savedAuth) {
        setLoading(false)
        return
      }

      try {
        const userData = await fetchUserProfile(savedAuth)
        if (cancelled) return
        setUser(userData)
        sessionStorage.setItem('fenix_user', JSON.stringify(userData))
      } catch (err) {
        if (cancelled) return
        sessionStorage.removeItem('fenix_user')
        sessionStorage.removeItem('fenix_auth')
        setError(`Din session kunde inte återställas. Logga in igen. ${err.message}`)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    restoreSession()

    return () => {
      cancelled = true
    }
  }, [])

  // Handle login
  const handleLogin = async (username, password) => {
    setError(null)
    try {
      const { user: userData, authHeader } = await login(username, password)
      setUser(userData)
      sessionStorage.setItem('fenix_user', JSON.stringify(userData))
      sessionStorage.setItem('fenix_auth', authHeader)
      setShowLogin(false)
      setLoginNotice('')
    } catch (err) {
      setError(err.message)
    }
  }

  // Handle logout
  const handleLogout = () => {
    setUser(null)
    changeTab('start')
    sessionStorage.removeItem('fenix_user')
    sessionStorage.removeItem('fenix_auth')
  }

  const handlePasswordChanged = () => {
    handleLogout()
    setLoginNotice('Ditt lösenord har ändrats. Logga in med ditt nya lösenord.')
    setShowLogin(true)
  }

  if (loading) return <LoadingIndicator />

  const isAdmin = user?.id === 1 || user?.roles?.includes('administrator')

  return (
    <div className={`app${user && activeTab === 'start' ? ' app--start' : ''}`}>
      <Header
        user={user}
        onLogout={handleLogout}
        showTabs={!!user}
        activeTab={activeTab}
        setActiveTab={changeTab}
        isAdmin={isAdmin}
        showPublicTabs={!user}
        onRequestLogin={() => setShowLogin(true)}
      />

      <main className={activeTab === 'members' ? 'main--members' : activeTab === 'guest-application' ? 'main--guest-application' : undefined}>
        {error && !showLogin && <ErrorMessage>{error}</ErrorMessage>}
        {activeTab === 'events' && (
          <EventsTab user={user} onRequireLogin={() => setShowLogin(true)} />
        )}
        {activeTab === 'members' && <MembersTab />}
        {activeTab === 'contact' && <ContactPage />}
        {activeTab === 'application' && <ApplicationPage />}
        {activeTab === 'guest-application' && <GuestApplication />}
        {user && activeTab === 'admin' && <AdminTab user={user} />}
        {user && activeTab === 'profile' && <ProfileTab user={user} onPasswordChanged={handlePasswordChanged} />}
        {user && activeTab === 'tfa' && <TfaTab user={user} />}
        {user && activeTab === 'Documents' && (
          <DocumentTab authHeader={sessionStorage.getItem('fenix_auth')} />
        )}
        {user && activeTab === 'start' && <StartPage user={user} />}

        {!user && activeTab === 'start' && (
          <section className="start-gate">
            <h2>Välkommen till Fenix Medlemsportal</h2>
            <p>Logga in för att se din personliga startsida.</p>
            <button className="btn-primary" onClick={() => setShowLogin(true)}>
              Logga in
            </button>
          </section>
        )}
      </main>

      <Footer />
      {showLogin && !user && (
        <div className="modal-backdrop" onClick={() => setShowLogin(false)}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label="Medlemsinloggning"
            onClick={event => event.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setShowLogin(false)}
              aria-label="Stäng inloggningen"
            >
              ×
            </button>
            {loginNotice && <p className="success-msg" role="status">{loginNotice}</p>}
            <Login onLogin={handleLogin} error={error} />
          </div>
        </div>
      )}
    </div>
  )
}

export default App