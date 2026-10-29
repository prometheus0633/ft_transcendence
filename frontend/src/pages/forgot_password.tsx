import { useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import { requestPasswordReset } from '../services/authService'
import '../App.css'

type ForgotPasswordPageProps = {
  onBackToLogin: () => void
}

function ForgotPasswordPage({ onBackToLogin }: ForgotPasswordPageProps) {
  const [resetSent, setResetSent] = useState(false)
  const [resetError, setResetError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handlePasswordReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setResetError('')
    setIsSubmitting(true)

    const formData = new FormData(event.currentTarget)
    try {
      await requestPasswordReset({
        email: String(formData.get('email')),
      })
      setResetSent(true)
    } catch (error) {
      setResetError(
        error instanceof ApiError
          ? error.message
          : 'Unable to send the reset link. Please try again.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="forgot-password-title">
        <div className="brand-mark" aria-hidden="true">
          ✦
        </div>

        <p className="eyebrow">Reset your password</p>
        <h1 id="forgot-password-title">Forgot your password?</h1>
        <p className="subtitle">Enter your email and we&apos;ll send you a reset link.</p>

        {resetSent ? (
          <>
            <p className="success-message" role="status">
              If an account exists for that email, a reset link has been sent.
            </p>
            <button className="text-button" type="button" onClick={onBackToLogin}>
              Back to sign in
            </button>
          </>
        ) : (
          <>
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
              {resetError && (
                <p className="error-message" role="alert">
                  {resetError}
                </p>
              )}
              <button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Sending link…' : 'Send reset link'}
              </button>
            </form>

            <button className="text-button" type="button" onClick={onBackToLogin}>
              Back to sign in
            </button>
          </>
        )}
      </section>
    </main>
  )
}

export default ForgotPasswordPage
