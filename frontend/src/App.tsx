import { useCallback, useEffect, useState } from 'react'
import { getAccessToken, getStoredUser } from './api/client'
import type { ShellSection } from './components/AppShell'
import BookingsPage from './pages/BookingsPage'
import ClientExplore from './pages/ClientExplore'
import HostDashboard from './pages/HostDashboard'
import MessagesPage from './pages/MessagesPage'
import ProfilePage from './pages/ProfilePage'
import PropertyPage from './pages/PropertyPage'
import SavedPage from './pages/SavedPage'
import ForgotPasswordPage from './pages/forgot_password.tsx'
import LoginPage from './pages/loging.tsx'
import SignupPage from './pages/sign_up.tsx'
import { exchangeGoogleCode, logout, type AuthUser } from './services/authService'
import { createConversation } from './services/chatService'
import { ensureChatSession, stopChatSession } from './services/chatInbox'
import { SAVED_UPDATED_EVENT, readSavedIds, toggleSavedId } from './services/savedService'

type View =
  | { name: 'explore' }
  | { name: 'bookings' }
  | { name: 'saved' }
  | { name: 'profile' }
  | { name: 'host' }
  | { name: 'messages'; conversationId?: string }
  | { name: 'property'; propertyId: string }

function viewFromPath(pathname: string): View {
  return pathname === '/messages' ? { name: 'messages' } : { name: 'explore' }
}

const sectionViews: Record<ShellSection, View> = {
  explore: { name: 'explore' },
  bookings: { name: 'bookings' },
  saved: { name: 'saved' },
  messages: { name: 'messages' },
  profile: { name: 'profile' },
  host: { name: 'host' },
}

// The app is state-driven (no router yet); the initial view derives from the
// entry URL so /register deep links open the sign-up form.
function isRegisterEntry() {
  return window.location.pathname.endsWith('/register')
}

function App() {
  const [showSignup, setShowSignup] = useState(isRegisterEntry())
  const [showForgotPassword, setShowForgotPassword] = useState(false)
  const [isAuthenticated, setIsAuthenticated] = useState(Boolean(getAccessToken()))
  const [user, setUser] = useState<AuthUser | null>(getStoredUser<AuthUser>())
  const [googleAuthError, setGoogleAuthError] = useState('')
  const [messagesError, setMessagesError] = useState('')
  const [view, setView] = useState<View>(() => viewFromPath(window.location.pathname))
  const [savedIds, setSavedIds] = useState<string[]>(() =>
    readSavedIds(getStoredUser<AuthUser>()?.id),
  )
  const isGoogleCallback = window.location.pathname === '/auth/callback'
  const googleCallbackCode = new URLSearchParams(window.location.search).get('code')
  const displayedGoogleAuthError =
    isGoogleCallback && !googleCallbackCode
      ? 'Google sign-in did not return an authorization code.'
      : googleAuthError

  useEffect(() => {
    if (!isGoogleCallback || !googleCallbackCode) {
      return
    }

    exchangeGoogleCode(googleCallbackCode)
      .then((response) => {
        setUser(response.user ?? null)
        setIsAuthenticated(true)
        window.history.replaceState({}, '', '/')
      })
      .catch(() => {
        setGoogleAuthError('Unable to complete Google sign-in. Please try again.')
        window.history.replaceState({}, '', '/')
      })
  }, [googleCallbackCode, isGoogleCallback])

  // One chat session for the whole signed-in app: the socket and unread
  // counts stay alive across pages and stop as soon as the user logs out.
  useEffect(() => {
    if (!isAuthenticated || user?.id === undefined || user?.id === null) return
    ensureChatSession(String(user.id))
    return () => stopChatSession()
  }, [isAuthenticated, user?.id])

  useEffect(() => {
    function refreshSaved() {
      setSavedIds(readSavedIds(user?.id))
    }

    refreshSaved()
    window.addEventListener(SAVED_UPDATED_EVENT, refreshSaved)
    return () => window.removeEventListener(SAVED_UPDATED_EVENT, refreshSaved)
  }, [user?.id])

  const navigate = useCallback((section: ShellSection) => {
    const nextView = sectionViews[section]
    setView(nextView)
    window.history.pushState({}, '', section === 'messages' ? '/messages' : '/')
  }, [])

  useEffect(() => {
    const handlePopState = () => setView(viewFromPath(window.location.pathname))
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const openProperty = useCallback((propertyId: string) => {
    setView({ name: 'property', propertyId })
  }, [])

  // Reuses an existing thread when there is one, then opens it. A failure to
  // create still lands on the inbox so the user is never stuck on a dead click.
  const openMessages = useCallback(
    async (participantId?: string, propertyId?: string) => {
      setMessagesError('')
      setView({ name: 'messages' })
      window.history.pushState({}, '', '/messages')

      if (!participantId) {
        return
      }
      try {
        const conversation = await createConversation(participantId, propertyId)
        setView({ name: 'messages', conversationId: conversation.id })
      } catch {
        setMessagesError('Unable to start a conversation with this host. Please try again.')
      }
    },
    [],
  )

  const handleToggleSaved = useCallback(
    (propertyId: string | number) => {
      setSavedIds(toggleSavedId(user?.id, propertyId))
    },
    [user?.id],
  )

  const handleLogout = useCallback(async () => {
    try {
      await logout()
    } finally {
      setUser(null)
      setIsAuthenticated(false)
      setSavedIds([])
      setView({ name: 'explore' })
      setMessagesError('')
      window.history.replaceState({}, '', '/')
    }
  }, [])

  if (displayedGoogleAuthError) {
    return (
      <main className="login-page">
        <section className="login-card" aria-labelledby="google-auth-error-title">
          <p className="eyebrow">Sign-in problem</p>
          <h1 id="google-auth-error-title">Google sign-in failed</h1>
          <p className="error-message" role="alert">
            {displayedGoogleAuthError}
          </p>
          <button className="text-button" type="button" onClick={() => setGoogleAuthError('')}>
            Back to sign in
          </button>
        </section>
      </main>
    )
  }

  if (isAuthenticated) {
    if (view.name === 'property') {
      return (
        <PropertyPage
          key={view.propertyId}
          propertyId={view.propertyId}
          user={user}
          savedIds={savedIds}
          onToggleSaved={handleToggleSaved}
          onMessageHost={(ownerId, propertyId) => {
            void openMessages(String(ownerId), String(propertyId))
          }}
          onNavigate={navigate}
          onLogout={handleLogout}
        />
      )
    }

    if (view.name === 'messages') {
      return (
        <MessagesPage
          key={`${view.conversationId ?? 'inbox'}:${messagesError}`}
          user={user}
          savedCount={savedIds.length}
          initialConversationId={view.conversationId ?? null}
          initialError={messagesError}
          onNavigate={navigate}
          onLogout={handleLogout}
        />
      )
    }

    if (view.name === 'bookings') {
      return (
        <BookingsPage
          user={user}
          savedCount={savedIds.length}
          onOpenProperty={openProperty}
          onMessageHost={(ownerId, propertyId) => {
            void openMessages(ownerId, propertyId)
          }}
          onNavigate={navigate}
          onLogout={handleLogout}
        />
      )
    }

    if (view.name === 'saved') {
      return (
        <SavedPage
          user={user}
          savedIds={savedIds}
          onToggleSaved={handleToggleSaved}
          onOpenProperty={openProperty}
          onNavigate={navigate}
          onLogout={handleLogout}
        />
      )
    }

    if (view.name === 'profile') {
      return (
        <ProfilePage
          user={user}
          savedCount={savedIds.length}
          onNavigate={navigate}
          onLogout={handleLogout}
        />
      )
    }

    if (view.name === 'host') {
      return (
        <HostDashboard
          user={user}
          savedCount={savedIds.length}
          onMessageGuest={(guestId, propertyId) => {
            void openMessages(guestId, propertyId)
          }}
          onNavigate={navigate}
          onLogout={handleLogout}
        />
      )
    }

    return (
      <ClientExplore
        user={user}
        savedIds={savedIds}
        onToggleSaved={handleToggleSaved}
        onOpenProperty={openProperty}
        onNavigate={navigate}
        onLogout={handleLogout}
      />
    )
  }

  if (showSignup) {
    return <SignupPage onBackToLogin={() => setShowSignup(false)} />
  }

  if (showForgotPassword) {
    return <ForgotPasswordPage onBackToLogin={() => setShowForgotPassword(false)} />
  }

  return (
    <LoginPage
      onCreateAccount={() => {
        setShowForgotPassword(false)
        setShowSignup(true)
      }}
      onForgotPassword={() => {
        setShowSignup(false)
        setShowForgotPassword(true)
      }}
      onLogin={(loggedInUser) => {
        setUser(loggedInUser ?? null)
        setIsAuthenticated(true)
      }}
    />
  )
}

export default App
