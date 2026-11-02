import { useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import { resetPassword } from '../services/authService'
import '../App.css'

type ResetPasswordPageProps = {
  onDone: () => void
}

/** Target of the link emailed by the recovery endpoint: /reset-password?token=… */
function ResetPasswordPage({ onDone }: ResetPasswordPageProps) {
  const token = new URLSearchParams(window.location.search).get('token') ?? ''
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isUpdated, setIsUpdated] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const newPassword = String(formData.get('newPassword'))
    const confirmPassword = String(formData.get('confirmPassword'))

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setError('')
    setIsSubmitting(true)
    try {
      await resetPassword({ token, newPassword })
      setIsUpdated(true)
    } catch (requestError) {
      const invalidLink =
        requestError instanceof ApiError &&
        (requestError.status === 400 || requestError.status === 401)
      setError(
        invalidLink
          ? 'This reset link is invalid or has expired. Request a new one.'
          : 'Unable to reset your password. Please try again.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="reset-title">
        <div className="brand-mark" aria-hidden="true">
          ✦
        </div>

        <p className="eyebrow">Choose a new password</p>
        <h1 id="reset-title">Reset your password</h1>

        {!token ? (
          <>
            <p className="error-message" role="alert">
              This reset link is incomplete. Request a new one from the sign-in page.
            </p>
            <button className="text-button" type="button" onClick={onDone}>
              Back to sign in
            </button>
          </>
        ) : isUpdated ? (
          <>
            <p className="success-message" role="status">
              Your password has been updated. Sign in with your new password.
            </p>
            <button className="text-button" type="button" onClick={onDone}>
              Back to sign in
            </button>
          </>
        ) : (
          <>
            <p className="subtitle">Pick something you have not used before.</p>
            <form className="login-form" onSubmit={handleSubmit}>
              <div className="field">
                <label htmlFor="new-password">New password</label>
                <input
                  id="new-password"
                  name="newPassword"
                  type="password"
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  minLength={8}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="confirm-password">Confirm new password</label>
                <input
                  id="confirm-password"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Repeat your new password"
                  minLength={8}
                  required
                />
              </div>
              {error && (
                <p className="error-message" role="alert">
                  {error}
                </p>
              )}
              <button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Updating…' : 'Update password'}
              </button>
            </form>

            <button className="text-button" type="button" onClick={onDone}>
              Back to sign in
            </button>
          </>
        )}
      </section>
    </main>
  )
}

export default ResetPasswordPage
