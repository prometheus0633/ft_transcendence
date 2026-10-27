import { useState } from 'react'
import { getAccessToken } from './api/client'
import ClientExplore from './pages/ClientExplore'
import LoginPage from './pages/loging.tsx'
import SignupPage from './pages/sign_up.tsx'

// The app is state-driven (no router yet); the initial view derives from the
// entry URL so /register deep links open the sign-up form.
function isRegisterEntry() {
  return window.location.pathname.endsWith('/register')
}

function App() {
  const [showSignup, setShowSignup] = useState(isRegisterEntry())
  const [isAuthenticated, setIsAuthenticated] = useState(Boolean(getAccessToken()))

  if (isAuthenticated) {
    return <ClientExplore />
  }

  return showSignup ? (
    <SignupPage onBackToLogin={() => setShowSignup(false)} />
  ) : (
    <LoginPage
      onCreateAccount={() => setShowSignup(true)}
      onLogin={() => setIsAuthenticated(true)}
    />
  )
}

export default App