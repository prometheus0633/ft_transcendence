import { useState } from 'react'
import { getAccessToken } from './api/client'
import ClientExplore from './pages/ClientExplore'
import AuthCallbackPage from './pages/auth_callback.tsx'
import ForgotPasswordPage from './pages/forgot_password.tsx'
import LoginPage from './pages/loging.tsx'
import ResetPasswordPage from './pages/reset_password.tsx'
import SignupPage from './pages/sign_up.tsx'

type View = 'login' | 'signup' | 'forgot' | 'callback' | 'reset'

// The app is state-driven (no router yet); the initial view derives from the
// entry URL so deep links — /register, /forgot-password, /reset-password and
// the Google OAuth2 callback /auth/callback — open the right screen.
function initialView(): View {
  const path = window.location.pathname.replace(/\/+$/, '')
  if (path.endsWith('/auth/callback')) return 'callback'
  if (path.endsWith('/reset-password')) return 'reset'
  if (path.endsWith('/register')) return 'signup'
  if (path.endsWith('/forgot-password')) return 'forgot'
  return 'login'
}

const VIEW_PATHS: Record<View, string> = {
  login: '/',
  signup: '/register',
  forgot: '/forgot-password',
  reset: '/reset-password',
  callback: '/auth/callback',
}

function App() {
  const [view, setView] = useState<View>(initialView)
  const [isAuthenticated, setIsAuthenticated] = useState(Boolean(getAccessToken()))

  // Keep the address bar in step so a reload lands on the same screen (and a
  // consumed reset token is not left in the URL).
  function navigate(next: View) {
    window.history.replaceState({}, '', VIEW_PATHS[next])
    setView(next)
  }

  // The callback screen must run even when a stale token is still stored.
  if (view === 'callback') {
    return (
      <AuthCallbackPage
        onAuthenticated={() => {
          navigate('login')
          setIsAuthenticated(true)
        }}
        onFailure={() => navigate('login')}
      />
    )
  }

  if (isAuthenticated) {
    return <ClientExplore />
  }

  if (view === 'signup') {
    return <SignupPage onBackToLogin={() => navigate('login')} />
  }

  if (view === 'forgot') {
    return <ForgotPasswordPage onBackToLogin={() => navigate('login')} />
  }

  if (view === 'reset') {
    return <ResetPasswordPage onDone={() => navigate('login')} />
  }

  return (
    <LoginPage
      onCreateAccount={() => navigate('signup')}
      onForgotPassword={() => navigate('forgot')}
      onLogin={() => setIsAuthenticated(true)}
    />
  )
}

export default App
