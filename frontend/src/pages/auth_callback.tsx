import { useEffect, useRef, useState } from 'react'
import { exchangeGoogleCode } from '../services/authService'
import '../App.css'

type AuthCallbackPageProps = {
  onAuthenticated: () => void
  onFailure: () => void
}

/**
 * Landing page for the Google OAuth2 handshake. The auth service sends the
 * browser here with a single-use code; the code is exchanged for an access
 * token and the app continues signed in.
 */
function AuthCallbackPage({ onAuthenticated, onFailure }: AuthCallbackPageProps) {
  const [error, setError] = useState('')
  const exchangeStarted = useRef(false)

  useEffect(() => {
    // the code is single-use, so React's double-invoked dev effects must not
    // submit it twice
    if (exchangeStarted.current) {
      return
    }
    exchangeStarted.current = true

    const params = new URLSearchParams(window.location.search)
    const code = params.get('code')

    if (!code) {
      setError(
        params.get('error') === 'google_sign_in_failed'
          ? 'Google could not verify this account. Please sign in another way.'
          : 'This sign-in link is invalid or has expired.',
      )
      return
    }

    exchangeGoogleCode(code)
      .then(() => {
        window.history.replaceState({}, '', '/')
        onAuthenticated()
      })
      .catch(() => {
        setError('This sign-in link is invalid or has expired. Please try again.')
      })
  }, [onAuthenticated])

  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="callback-title">
        <div className="brand-mark" aria-hidden="true">
          ✦
        </div>

        <p className="eyebrow">Google sign-in</p>
        <h1 id="callback-title">{error ? 'Sign-in failed' : 'Finishing sign-in…'}</h1>

        {error ? (
          <>
            <p className="error-message" role="alert">
              {error}
            </p>
            <button className="text-button" type="button" onClick={onFailure}>
              Back to sign in
            </button>
          </>
        ) : (
          <p className="subtitle" role="status">
            Verifying your Google account. This only takes a moment.
          </p>
        )}
      </section>
    </main>
  )
}

export default AuthCallbackPage
