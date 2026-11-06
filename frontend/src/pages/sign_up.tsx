import { useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import GoogleIcon from '../components/GoogleIcon'
import { getGoogleAuthorizationUrl, register } from '../services/authService'
import '../App.css'

type SignupPageProps = {
  onBackToLogin: () => void
}

function SignupPage({ onBackToLogin }: SignupPageProps) {
  const [accountCreated, setAccountCreated] = useState(false)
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
      await register({
        username: String(formData.get('name')),
        email: String(formData.get('email')),
        password: String(password),
        phoneNumber: `+212${String(formData.get('phoneNumber')).replace(/\D/g, '')}`,
        role: formData.get('role') === 'OWNER' ? 'OWNER' : 'CLIENT',
      })
      setAccountCreated(true)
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
        <p className="subtitle">Join us and start playing today.</p>

        {accountCreated ? (
          <>
            <p className="success-message" role="status">
              Your account has been created successfully.
            </p>
            <button className="text-button" type="button" onClick={onBackToLogin}>
              Back to sign in
            </button>
          </>
        ) : (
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
                <label htmlFor="signup-phone">Phone number</label>
                <div className="phone-input">
                  <span>+212</span>
                  <input
                    id="signup-phone"
                    name="phoneNumber"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    placeholder="612345678"
                    pattern="[0-9]{9}"
                    maxLength={9}
                    required
                  />
                </div>
              </div>
              <div className="field">
                <label htmlFor="signup-password">Password</label>
                <input
                  id="signup-password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Create a password"
                  minLength={8}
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
        )}
      </section>
    </main>
  )
}

export default SignupPage