import { useState } from 'react'
import { getAccessToken, getStoredUser } from './api/client'
import ClientExplore from './pages/ClientExplore'
import HostDashboard from './pages/HostDashboard'
import ProfilePage from './pages/ProfilePage'
import PropertyPage from './pages/PropertyPage'
import ForgotPasswordPage from './pages/forgot_password.tsx'
import LoginPage from './pages/loging.tsx'
import SignupPage from './pages/sign_up.tsx'
import type { AuthUser } from './services/authService'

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
  const [showProfile, setShowProfile] = useState(false)
  const [showHostDashboard, setShowHostDashboard] = useState(false)
  const [selectedProperty, setSelectedProperty] = useState<{
    id: string | number
    title: string
    category: string
    location: string
    price: string
    image: string
    ownerUsername: string
    description?: string
  } | null>(null)

  if (isAuthenticated) {
    if (showHostDashboard) {
      return (
        <HostDashboard
          user={user}
          onBack={() => setShowHostDashboard(false)}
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
            setShowHostDashboard(true)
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