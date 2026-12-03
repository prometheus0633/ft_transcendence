import { useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import GoogleIcon from '../components/GoogleIcon'
import LanguageSwitcher from '../i18n/LanguageSwitcher'
import LegalLinks from '../legal/LegalLinks'
import { useI18n } from '../i18n'
import { getGoogleAuthorizationUrl, login, type AuthUser } from '../services/authService'
import '../App.css'
import AuthAside from '../components/AuthAside'
import ThemeToggle from '../components/ThemeToggle'
import { LogoMark } from '../components/Icon'

type LoginPageProps = {
  onCreateAccount: () => void
  onForgotPassword: () => void
  onLogin: (user?: AuthUser) => void
}

function LoginPage({ onCreateAccount, onForgotPassword, onLogin }: LoginPageProps) {
  const { t } = useI18n()
  const [loginError, setLoginError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoginError('')
    setIsSubmitting(true)

    const formData = new FormData(event.currentTarget)
    try {
      const response = await login({
        email: String(formData.get('email')),
        password: String(formData.get('password')),
      })
      onLogin(response.user)
    } catch (error) {
      setLoginError(error instanceof ApiError ? error.message : t('auth.signInFailed'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <div className="auth-controls">
        <ThemeToggle variant="compact" />
        <LanguageSwitcher />
      </div>
      <AuthAside />
      <section className="login-card" aria-labelledby="login-title">
        <div className="brand-mark" aria-hidden="true">
          <LogoMark size={40} />
        </div>

        <p className="eyebrow">{t('auth.welcomeBack')}</p>
        <h1 id="login-title">{t('auth.signInTitle')}</h1>
        <p className="subtitle">{t('auth.signInSubtitle')}</p>

        <form className="login-form" onSubmit={handleLogin}>
          <div className="field">
            <label htmlFor="email">{t('auth.email')}</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder={t('auth.emailPlaceholder')}
              required
            />
          </div>
          <div className="field">
            <div className="password-label">
              <label htmlFor="password">{t('auth.password')}</label>
            </div>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder={t('auth.passwordPlaceholder')}
              required
            />
            <button className="forgot-password" type="button" onClick={onForgotPassword}>
              {t('auth.forgotPassword')}
            </button>
          </div>
          {loginError && (
            <p className="error-message" role="alert">
              {loginError}
            </p>
          )}
          <button type="submit" disabled={isSubmitting}>
            {isSubmitting ? t('auth.signingIn') : t('auth.signIn')}
          </button>
        </form>

        <div className="auth-divider" aria-hidden="true">
          <span>{t('common.or')}</span>
        </div>
        <button
          className="google-button"
          type="button"
          onClick={() => window.location.assign(getGoogleAuthorizationUrl())}
        >
          <GoogleIcon />
          {t('auth.continueWithGoogle')}
        </button>

        <p className="signup-prompt">
          {t('auth.noAccount')}{' '}
          <button className="inline-button" type="button" onClick={onCreateAccount}>
            {t('auth.createOne')}
          </button>
        </p>
        <LegalLinks className="mt-6 justify-center text-xs" />
      </section>
    </main>
  )
}

export default LoginPage
