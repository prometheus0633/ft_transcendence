import { useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import { login } from '../services/authService'
import '../App.css'

type LoginPageProps = {
  onCreateAccount: () => void
  onLogin: () => void
}

function LoginPage({ onCreateAccount, onLogin }: LoginPageProps) {
  const [showForgotPassword, setShowForgotPassword] = useState(false)
  const [resetSent, setResetSent] = useState(false)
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

  function handlePasswordReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setResetSent(true)
  }

  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="login-title">
        <div className="brand-mark" aria-hidden="true">
          ✦
        </div>

        {showForgotPassword ? (
          <>
            <p className="eyebrow">Reset your password</p>
            <h1 id="login-title">Forgot your password?</h1>
            <p className="subtitle">
              Enter your email address and we&apos;ll send you a reset link.
            </p>

            {resetSent ? (
              <p className="success-message" role="status">
                If an account exists for that email, a reset link has been sent.
              </p>
            ) : (
              <form className="login-form" onSubmit={handlePasswordReset}>
                <div className="field">
                  <label htmlFor="reset-email">Email address</label>
                  <input
                    id="reset-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    required
                  />
                </div>
                <button type="submit">Send reset link</button>
              </form>
            )}

            <button
              className="text-button"
              type="button"
              onClick={() => {
                setShowForgotPassword(false)
                setResetSent(false)
              }}
            >
              Back to sign in
            </button>
          </>
        ) : (
          <>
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
                  <button
                    className="forgot-password"
                    type="button"
                    onClick={() => setShowForgotPassword(true)}
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  required
                />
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

            <p className="signup-prompt">
              Don&apos;t have an account?{' '}
              <button className="inline-button" type="button" onClick={onCreateAccount}>
                Create one
              </button>
            </p>
          </>
        )}
      </section>
    </main>
  )
}

export default LoginPage