import { useState } from 'react'
import { getAccessToken } from './api/client'
import ClientExplore from './pages/ClientExplore'
import LoginPage from './pages/loging.tsx'
import SignupPage from './pages/sign_up.tsx'

function App() {
  const [showSignup, setShowSignup] = useState(false)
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
