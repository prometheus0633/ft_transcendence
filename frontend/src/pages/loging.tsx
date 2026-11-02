import { useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import { googleSignInUrl, login } from '../services/authService'
import '../App.css'

type LoginPageProps = {
  onCreateAccount: () => void
  onForgotPassword: () => void
  onLogin: () => void
}

function LoginPage({ onCreateAccount, onForgotPassword, onLogin }: LoginPageProps) {
  const [loginError, setLoginError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoginError('')
    setIsSubmitting(true)

    const formData = new FormData(event.currentTarget)
    try {
      await login({
        email: String(formData.get('email')),
        password: String(formData.get('password')),
      })
      onLogin()
    } catch (error) {
      setLoginError(error instanceof ApiError ? error.message : 'Unable to sign in. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="login-title">
        <div className="brand-mark" aria-hidden="true">
          ✦
        </div>

        <p className="eyebrow">Welcome back</p>
        <h1 id="login-title">Sign in to your account</h1>
        <p className="subtitle">Enter your details to continue.</p>

        <form className="login-form" onSubmit={handleLogin}>
          <div className="field">
            <label htmlFor="email">Email address</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              required
            />
          </div>
          <div className="field">
            <div className="password-label">
              <label htmlFor="password">Password</label>
            </div>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              required
            />
            <button className="forgot-password" type="button" onClick={onForgotPassword}>
              Forgot password?
            </button>
          </div>
          {loginError && (
            <p className="error-message" role="alert">
              {loginError}
            </p>
          )}
          <button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <div className="auth-divider">or</div>

        <button
          className="google-button"
          type="button"
          onClick={() => window.location.assign(googleSignInUrl())}
        >
          Continue with Google
        </button>

        <p className="signup-prompt">
          Don&apos;t have an account?{' '}
          <button className="inline-button" type="button" onClick={onCreateAccount}>
            Create one
          </button>
        </p>
      </section>
    </main>
  )
}

export default LoginPage