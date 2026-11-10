import { useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import { resetPassword } from '../services/authService'
import '../App.css'

type ResetPasswordPageProps = {
  token: string
  onDone: () => void
  onRequestNewLink: () => void
}

// Landing page for the link in the password-recovery email
// (/reset-password?token=…). The token is single use and expires after an hour.
function ResetPasswordPage({ token, onDone, onRequestNewLink }: ResetPasswordPageProps) {
  const [isDone, setIsDone] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const password = String(formData.get('password'))

    if (password !== String(formData.get('confirmPassword'))) {
      setError('Passwords do not match.')
      return
    }

    setError('')
    setIsSubmitting(true)
    try {
      await resetPassword(token, password)
      setIsDone(true)
    } catch (requestError) {
      setError(
        requestError instanceof ApiError && requestError.status === 401
          ? 'This reset link is invalid or has expired. Request a new one.'
          : requestError instanceof ApiError
            ? requestError.message
            : 'Unable to reset your password. Please try again.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="reset-password-title">
        <div className="brand-mark" aria-hidden="true">
          ✦
        </div>

        <p className="eyebrow">Reset your password</p>
        <h1 id="reset-password-title">Choose a new password</h1>

        {isDone ? (
          <>
            <p className="success-message" role="status">
              Your password has been changed. You can now sign in with the new one.
            </p>
            <button className="text-button" type="button" onClick={onDone}>
              Continue to sign in
            </button>
          </>
        ) : !token ? (
          <>
            <p className="error-message auth-card-error" role="alert">
              This reset link is incomplete. Open the link from your email again, or request a new
              one.
            </p>
            <button className="text-button" type="button" onClick={onRequestNewLink}>
              Request a new link
            </button>
          </>
        ) : (
          <>
            <p className="subtitle">Pick a password you have not used here before.</p>
            <form className="login-form" onSubmit={handleSubmit}>
              <div className="field">
                <label htmlFor="reset-password">New password</label>
                <input
                  id="reset-password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  minLength={8}
                  maxLength={72}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="reset-confirm-password">Confirm new password</label>
                <input
                  id="reset-confirm-password"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Repeat your new password"
                  minLength={8}
                  maxLength={72}
                  required
                />
              </div>
              {error && (
                <p className="error-message" role="alert">
                  {error}
                </p>
              )}
              <button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Saving…' : 'Save new password'}
              </button>
            </form>
            <button className="text-button" type="button" onClick={onRequestNewLink}>
              Request a new link
            </button>
          </>
        )}
      </section>
    </main>
  )
}

export default ResetPasswordPage
