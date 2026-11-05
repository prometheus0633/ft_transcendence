import { useEffect, useState } from 'react'
import { getAccessToken, getStoredUser } from './api/client'
import ClientExplore from './pages/ClientExplore'
import HostDashboard from './pages/HostDashboard'
import PropertyHostProfile from './pages/PropertyHostProfile'
import ProfilePage from './pages/ProfilePage'
import PropertyPage from './pages/PropertyPage'
import ForgotPasswordPage from './pages/forgot_password.tsx'
import LoginPage from './pages/loging.tsx'
import SignupPage from './pages/sign_up.tsx'
import { exchangeGoogleCode, type AuthUser } from './services/authService'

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
  const [showProfile, setShowProfile] = useState(false)
  const [showHostDashboard, setShowHostDashboard] = useState(false)
  const [showHostProfile, setShowHostProfile] = useState(false)
  const [selectedProperty, setSelectedProperty] = useState<{
    id: string | number
    title: string
    category: string
    location: string
    price: string
    image: string
    images: string[]
    ownerUsername: string
    description?: string
  } | null>(null)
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
    if (showHostProfile) {
      return (
        <PropertyHostProfile
          user={user}
          onBack={() => setShowHostProfile(false)}
          onAddProperty={() => {
            setShowHostProfile(false)
            setShowHostDashboard(true)
          }}
          onLogout={() => {
            setIsAuthenticated(false)
            setUser(null)
            setShowHostProfile(false)
          }}
        />
      )
    }
    if (showHostDashboard) {
      return (
        <HostDashboard
          user={user}
          onPropertyCreated={() => {
            setShowHostDashboard(false)
            setShowHostProfile(false)
            setShowProfile(true)
          }}
          onBack={() => {
            setShowHostDashboard(false)
            setShowHostProfile(true)
          }}
          onLogout={() => {
            setIsAuthenticated(false)
            setUser(null)
            setShowHostDashboard(false)
          }}
        />
      )
    }
    if (selectedProperty) {
      return (
        <PropertyPage
          property={selectedProperty}
          user={user}
          onBack={() => setSelectedProperty(null)}
          onLogout={() => {
            setIsAuthenticated(false)
            setUser(null)
            setSelectedProperty(null)
          }}
        />
      )
    }
    if (showProfile) {
      return (
        <ProfilePage
          user={user}
          onBack={() => setShowProfile(false)}
          onHostDashboard={() => {
            setShowProfile(false)
            setShowHostProfile(true)
          }}
          onUserUpdated={setUser}
          onLogout={() => {
            setIsAuthenticated(false)
            setUser(null)
            setShowProfile(false)
          }}
        />
      )
    }
    return (
      <ClientExplore
        user={user}
        onProperty={setSelectedProperty}
        onProfile={() => setShowProfile(true)}
        onLogout={() => {
          setIsAuthenticated(false)
          setUser(null)
        }}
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