import { useCallback, useEffect, useRef, useState } from 'react'
import { SESSION_EXPIRED_EVENT, getAccessToken, getStoredUser } from './api/client'
import { useI18n } from './i18n'
import { useRipple } from './hooks/useRipple'
import type { ShellSection } from './components/AppShell'
import ToastViewport from './components/ToastViewport'
import BookingsPage from './pages/BookingsPage'
import ClientExplore from './pages/ClientExplore'
import AdminDashboard from './pages/AdminDashboard'
import HostDashboard from './pages/HostDashboard'
import MessagesPage from './pages/MessagesPage'
import ProfilePage from './pages/ProfilePage'
import PropertyPage from './pages/PropertyPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import ConfirmDeletionPage from './pages/ConfirmDeletionPage'
import SavedPage from './pages/SavedPage'
import ForgotPasswordPage from './pages/forgot_password.tsx'
import LoginPage from './pages/loging.tsx'
import SignupPage from './pages/sign_up.tsx'
import {
  exchangeGoogleCode,
  fetchCurrentUser,
  logout,
  restoreSession,
  type AuthUser,
} from './services/authService'
import { createConversation } from './services/chatService'
import { ensureChatSession, stopChatSession } from './services/chatInbox'
import { setNotificationUser } from './services/notificationService'
import { NAVIGATE_EVENT } from './components/NotificationBell'
import { SAVED_UPDATED_EVENT, readSavedIds, toggleSavedId } from './services/savedService'
import { clearToasts, showToast } from './services/toastService'
import { LogoMark } from './components/Icon'

type View =
  | { name: 'explore' }
  | { name: 'bookings' }
  | { name: 'saved' }
  | { name: 'profile' }
  | { name: 'host' }
  | { name: 'admin' }
  | { name: 'messages'; conversationId?: string }
  | { name: 'property'; propertyId: string }

type Route = { pathname: string; search: string }

const sectionPaths: Record<ShellSection, string> = {
  explore: '/',
  bookings: '/bookings',
  saved: '/saved',
  messages: '/messages',
  profile: '/profile',
  host: '/host',
  admin: '/admin',
}

const GOOGLE_CALLBACK_PATH = '/auth/callback'
const RESET_PASSWORD_PATH = '/reset-password'
const CONFIRM_DELETION_PATH = '/confirm-deletion'
const authPaths = ['/register', '/forgot-password', GOOGLE_CALLBACK_PATH]

function readRoute(): Route {
  return { pathname: window.location.pathname, search: window.location.search }
}

// Every screen has its own URL, so the browser's back and forward buttons,
// reloads and shared links all land on the right page.
function viewFromPath(pathname: string): View {
  const [, section, detail] = pathname.split('/')
  switch (section) {
    case 'bookings':
      return { name: 'bookings' }
    case 'saved':
      return { name: 'saved' }
    case 'profile':
      return { name: 'profile' }
    case 'host':
      return { name: 'host' }
    case 'admin':
      return { name: 'admin' }
    case 'messages':
      return { name: 'messages', conversationId: detail || undefined }
    case 'stays':
      return detail ? { name: 'property', propertyId: decodeURIComponent(detail) } : { name: 'explore' }
    default:
      return { name: 'explore' }
  }
}

function App() {
  const { t } = useI18n()
  useRipple()
  const [route, setRoute] = useState<Route>(readRoute)
  const [isAuthenticated, setIsAuthenticated] = useState(Boolean(getAccessToken()))
  const [user, setUser] = useState<AuthUser | null>(getStoredUser<AuthUser>())
  // A tab without an access token may still own a refresh cookie (a new tab,
  // a reopened browser). Try that before showing the sign-in form.
  const [isRestoring, setIsRestoring] = useState(
    () =>
      !getAccessToken() &&
      window.location.pathname !== GOOGLE_CALLBACK_PATH &&
      window.location.pathname !== RESET_PASSWORD_PATH &&
      window.location.pathname !== CONFIRM_DELETION_PATH,
  )
  const [googleAuthError, setGoogleAuthError] = useState('')
  const [messagesError, setMessagesError] = useState('')
  const [savedIds, setSavedIds] = useState<string[]>(() =>
    readSavedIds(getStoredUser<AuthUser>()?.id),
  )
  const inAppNavigations = useRef(0)

  const view = viewFromPath(route.pathname)
  const isGoogleCallback = route.pathname === GOOGLE_CALLBACK_PATH
  const googleCallbackCode = isGoogleCallback
    ? new URLSearchParams(route.search).get('code')
    : null
  const displayedGoogleAuthError =
    isGoogleCallback && !googleCallbackCode ? t('auth.googleNoCode') : googleAuthError

  const adoptUser = useCallback((nextUser: AuthUser | null) => {
    setUser(nextUser)
    setIsAuthenticated(true)
    setSavedIds(readSavedIds(nextUser?.id))
  }, [])

  const go = useCallback((path: string, options: { replace?: boolean } = {}) => {
    const current = `${window.location.pathname}${window.location.search}`
    if (path !== current) {
      if (options.replace) {
        window.history.replaceState({}, '', path)
      } else {
        window.history.pushState({}, '', path)
        inAppNavigations.current += 1
      }
    }
    setRoute(readRoute())
    window.scrollTo({ top: 0 })
  }, [])

  // Notifications (and other components outside the page tree) ask to navigate.
  useEffect(() => {
    const handleNavigate = (event: Event) => {
      const path = (event as CustomEvent<string>).detail
      if (typeof path === 'string' && path.startsWith('/')) go(path)
    }
    window.addEventListener(NAVIGATE_EVENT, handleNavigate)
    return () => window.removeEventListener(NAVIGATE_EVENT, handleNavigate)
  }, [go])

  useEffect(() => {
    const handlePopState = () => {
      inAppNavigations.current = Math.max(0, inAppNavigations.current - 1)
      setRoute(readRoute())
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  // Session start-up: renew from the refresh cookie, or re-read the profile so
  // a name changed in another tab shows up here.
  useEffect(() => {
    let isActive = true

    if (getAccessToken()) {
      fetchCurrentUser()
        .then((fresh) => {
          if (isActive) setUser(fresh)
        })
        .catch(() => undefined)
      return () => {
        isActive = false
      }
    }

    const { pathname } = window.location
    if (pathname === GOOGLE_CALLBACK_PATH || pathname === RESET_PASSWORD_PATH || pathname === CONFIRM_DELETION_PATH) {
      return
    }

    restoreSession()
      .then((restored) => {
        if (isActive && restored) adoptUser(restored)
      })
      .finally(() => {
        if (isActive) setIsRestoring(false)
      })

    return () => {
      isActive = false
    }
  }, [adoptUser])

  useEffect(() => {
    function handleSessionExpired() {
      setIsAuthenticated(false)
      setUser(null)
      setSavedIds([])
      setMessagesError('')
      showToast(t('app.sessionExpired'), 'info')
    }

    window.addEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired)
  }, [t])

  useEffect(() => {
    if (!isGoogleCallback || !googleCallbackCode) {
      return
    }

    let isActive = true
    exchangeGoogleCode(googleCallbackCode)
      .then((response) => {
        if (!isActive) return
        adoptUser(response.user ?? null)
        go('/', { replace: true })
      })
      .catch(() => {
        if (!isActive) return
        setGoogleAuthError(t('auth.googleFailed'))
        go('/', { replace: true })
      })

    return () => {
      isActive = false
    }
  }, [googleCallbackCode, isGoogleCallback, go, adoptUser, t])

  // One chat session for the whole signed-in app: the socket and unread
  // counts stay alive across pages and stop as soon as the user logs out.
  useEffect(() => {
    if (!isAuthenticated || user?.id === undefined || user?.id === null) return
    ensureChatSession(String(user.id))
    return () => stopChatSession()
  }, [isAuthenticated, user?.id])

  useEffect(() => {
    setNotificationUser(isAuthenticated ? user?.id : null)
  }, [isAuthenticated, user?.id])

  useEffect(() => {
    function refreshSaved() {
      setSavedIds(readSavedIds(user?.id))
    }

    window.addEventListener(SAVED_UPDATED_EVENT, refreshSaved)
    // Another tab saving a stay updates this one too.
    window.addEventListener('storage', refreshSaved)
    return () => {
      window.removeEventListener(SAVED_UPDATED_EVENT, refreshSaved)
      window.removeEventListener('storage', refreshSaved)
    }
  }, [user?.id])

  const navigate = useCallback(
    (section: ShellSection) => {
      setMessagesError('')
      go(sectionPaths[section])
    },
    [go],
  )

  const openProperty = useCallback(
    (propertyId: string) => {
      go(`/stays/${encodeURIComponent(propertyId)}`)
    },
    [go],
  )

  const leaveProperty = useCallback(() => {
    // Return to wherever the stay was opened from (explore, saved, bookings).
    if (inAppNavigations.current > 0) {
      window.history.back()
    } else {
      go('/')
    }
  }, [go])

  // Reuses an existing thread when there is one, then opens it. A failure to
  // create still lands on the inbox so the user is never stuck on a dead click.
  const openMessages = useCallback(
    async (participantId?: string, propertyId?: string) => {
      setMessagesError('')
      go('/messages')

      if (!participantId) {
        return
      }
      try {
        const conversation = await createConversation(participantId, propertyId || undefined)
        // Only follow through if the user is still waiting on the inbox.
        if (window.location.pathname === '/messages') {
          go(`/messages/${conversation.id}`, { replace: true })
        }
      } catch {
        setMessagesError(t('app.startConversationFailed'))
      }
    },
    [go, t],
  )

  const selectConversation = useCallback(
    (conversationId: string) => {
      setMessagesError('')
      go(`/messages/${conversationId}`, { replace: true })
    },
    [go],
  )

  const handleToggleSaved = useCallback(
    (propertyId: string | number) => {
      const wasSaved = readSavedIds(user?.id).includes(String(propertyId))
      setSavedIds(toggleSavedId(user?.id, propertyId))
      showToast(wasSaved ? t('app.removedToast') : t('app.savedToast'), 'success')
    },
    [user?.id, t],
  )

  const handleSignedIn = useCallback(
    (signedInUser?: AuthUser) => {
      adoptUser(signedInUser ?? null)
      setIsRestoring(false)
      if (authPaths.includes(window.location.pathname)) {
        go('/', { replace: true })
      }
    },
    [go, adoptUser],
  )

  const handleLogout = useCallback(async () => {
    try {
      await logout()
    } catch {
      // The local session is cleared regardless of the network result.
    } finally {
      setUser(null)
      setIsAuthenticated(false)
      setSavedIds([])
      setMessagesError('')
      clearToasts()
      go('/', { replace: true })
    }
  }, [go])

  function renderScreen() {
    if (displayedGoogleAuthError) {
      return (
        <main className="login-page">
          <section className="login-card" aria-labelledby="google-auth-error-title">
            <p className="eyebrow">{t('auth.signInProblem')}</p>
            <h1 id="google-auth-error-title">{t('auth.googleFailedTitle')}</h1>
            <p className="error-message" role="alert">
              {displayedGoogleAuthError}
            </p>
            <button
              className="text-button"
              type="button"
              onClick={() => {
                setGoogleAuthError('')
                go('/', { replace: true })
              }}
            >
              {t('common.backToSignIn')}
            </button>
          </section>
        </main>
      )
    }

    if (route.pathname === RESET_PASSWORD_PATH) {
      return (
        <ResetPasswordPage
          token={new URLSearchParams(route.search).get('token') ?? ''}
          onDone={() => go('/', { replace: true })}
          onRequestNewLink={() => go('/forgot-password', { replace: true })}
        />
      )
    }

    if (route.pathname === CONFIRM_DELETION_PATH) {
      return (
        <ConfirmDeletionPage
          token={new URLSearchParams(route.search).get('token') ?? ''}
          // The account no longer exists: drop the local session too.
          onDeleted={() => void handleLogout()}
          onCancel={() => go('/', { replace: true })}
        />
      )
    }

    if (isRestoring || (isGoogleCallback && !isAuthenticated)) {
      return (
        <main className="app-splash" aria-busy="true">
          <div className="brand-mark app-splash-mark" aria-hidden="true">
            <LogoMark size={48} />
          </div>
          <p>{t('app.splash')}</p>
        </main>
      )
    }

    if (!isAuthenticated) {
      if (route.pathname === '/register') {
        return <SignupPage onBackToLogin={() => go('/')} onSignup={handleSignedIn} />
      }
      if (route.pathname === '/forgot-password') {
        return <ForgotPasswordPage onBackToLogin={() => go('/')} />
      }
      return (
        <LoginPage
          onCreateAccount={() => go('/register')}
          onForgotPassword={() => go('/forgot-password')}
          onLogin={handleSignedIn}
        />
      )
    }

    const shell = {
      user,
      onNavigate: navigate,
      onLogout: handleLogout,
    }

    switch (view.name) {
      case 'property':
        return (
          <PropertyPage
            key={view.propertyId}
            {...shell}
            propertyId={view.propertyId}
            savedIds={savedIds}
            onToggleSaved={handleToggleSaved}
            onBack={leaveProperty}
            onMessageHost={(ownerId, propertyId) => {
              void openMessages(String(ownerId), String(propertyId))
            }}
          />
        )
      case 'messages':
        return (
          <MessagesPage
            {...shell}
            savedCount={savedIds.length}
            conversationId={view.conversationId ?? null}
            startError={messagesError}
            onSelectConversation={selectConversation}
            onOpenProperty={openProperty}
          />
        )
      case 'bookings':
        return (
          <BookingsPage
            {...shell}
            savedCount={savedIds.length}
            onOpenProperty={openProperty}
            onMessageHost={(ownerId, propertyId) => {
              void openMessages(ownerId, propertyId)
            }}
          />
        )
      case 'saved':
        return (
          <SavedPage
            {...shell}
            savedIds={savedIds}
            onToggleSaved={handleToggleSaved}
            onOpenProperty={openProperty}
          />
        )
      case 'profile':
        return <ProfilePage {...shell} savedCount={savedIds.length} onUserUpdated={setUser} />
      case 'host':
        return (
          <HostDashboard
            {...shell}
            savedCount={savedIds.length}
            onOpenProperty={openProperty}
            onMessageGuest={(guestId, propertyId) => {
              void openMessages(guestId, propertyId)
            }}
          />
        )
      case 'admin':
        // Administrators and moderators get the dashboard (moderators see only
        // listing moderation); anyone else lands on Explore.
        return user?.role === 'ADMIN' || user?.role === 'MODERATOR' ? (
          <AdminDashboard {...shell} savedCount={savedIds.length} />
        ) : (
          <ClientExplore
            {...shell}
            savedIds={savedIds}
            onToggleSaved={handleToggleSaved}
            onOpenProperty={openProperty}
          />
        )
      default:
        return (
          <ClientExplore
            {...shell}
            savedIds={savedIds}
            onToggleSaved={handleToggleSaved}
            onOpenProperty={openProperty}
          />
        )
    }
  }

  return (
    <>
      {renderScreen()}
      <ToastViewport />
    </>
  )
}

export default App
