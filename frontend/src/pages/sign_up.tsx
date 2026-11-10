import { useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import GoogleIcon from '../components/GoogleIcon'
import { getGoogleAuthorizationUrl, register, type AuthUser } from '../services/authService'
import '../App.css'

type SignupPageProps = {
  onBackToLogin: () => void
  onSignup: (user?: AuthUser) => void
}

function SignupPage({ onBackToLogin, onSignup }: SignupPageProps) {
  const [signupError, setSignupError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSignup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const password = formData.get('password')
    const confirmPassword = formData.get('confirmPassword')

    if (password !== confirmPassword) {
      setSignupError('Passwords do not match.')
      return
    }

    setSignupError('')
    setIsSubmitting(true)
    try {
      const response = await register({
        username: String(formData.get('name')).trim(),
        email: String(formData.get('email')),
        password: String(password),
        role: formData.get('role') === 'OWNER' ? 'OWNER' : 'CLIENT',
      })
      // Registration already returns a session, so go straight into the app
      // instead of asking for the same credentials again.
      onSignup(response.user)
    } catch (error) {
      setSignupError(
        error instanceof ApiError ? error.message : 'Unable to create your account. Please try again.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="signup-title">
        <div className="brand-mark" aria-hidden="true">
          ✦
        </div>

        <p className="eyebrow">Get started</p>
        <h1 id="signup-title">Create your account</h1>
        <p className="subtitle">Book stays as a guest, or list a place and host guests.</p>

        <>
            <form className="login-form" onSubmit={handleSignup}>
              <div className="field">
                <label htmlFor="signup-role">Account type</label>
                <select id="signup-role" name="role" defaultValue="CLIENT">
                  <option value="CLIENT">I want to book stays</option>
                  <option value="OWNER">I want to host a property</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="signup-name">Username</label>
                <input
                  id="signup-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  placeholder="Your username"
                  minLength={3}
                  maxLength={80}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="signup-email">Email address</label>
                <input
                  id="signup-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="signup-password">Password</label>
                <input
                  id="signup-password"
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
                <label htmlFor="signup-confirm-password">Confirm password</label>
                <input
                  id="signup-confirm-password"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Repeat your password"
                  minLength={8}
                  required
                />
              </div>
              {signupError && (
                <p className="error-message" role="alert">
                  {signupError}
                </p>
              )}
              <button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Creating account…' : 'Create account'}
              </button>
            </form>

            <div className="auth-divider" aria-hidden="true">
              <span>or</span>
            </div>
            <button
              className="google-button"
              type="button"
              onClick={() => window.location.assign(getGoogleAuthorizationUrl())}
            >
              <GoogleIcon />
              Continue with Google
            </button>

            <p className="signup-prompt">
              Already have an account?{' '}
              <button className="inline-button" type="button" onClick={onBackToLogin}>
                Sign in
              </button>
            </p>
        </>
      </section>
    </main>
  )
}

export default SignupPage