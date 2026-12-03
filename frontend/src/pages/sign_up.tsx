import { useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import GoogleIcon from '../components/GoogleIcon'
import LanguageSwitcher from '../i18n/LanguageSwitcher'
import { useI18n } from '../i18n'
import { LEGAL_CONTENT } from '../legal/content'
import LegalLinks, { PRIVACY_PATH, TERMS_PATH } from '../legal/LegalLinks'
import { getGoogleAuthorizationUrl, register, type AuthUser } from '../services/authService'
import '../App.css'
import AuthAside from '../components/AuthAside'
import ThemeToggle from '../components/ThemeToggle'
import { LogoMark } from '../components/Icon'

type SignupPageProps = {
  onBackToLogin: () => void
  onSignup: (user?: AuthUser) => void
}

function SignupPage({ onBackToLogin, onSignup }: SignupPageProps) {
  const { t, language } = useI18n()
  const legal = LEGAL_CONTENT[language].labels
  const [signupError, setSignupError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSignup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const password = formData.get('password')
    const confirmPassword = formData.get('confirmPassword')

    if (password !== confirmPassword) {
      setSignupError(t('auth.passwordsDoNotMatch'))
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
      onSignup(response.user)
    } catch (error) {
      setSignupError(error instanceof ApiError ? error.message : t('auth.signUpFailed'))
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
      <section className="login-card" aria-labelledby="signup-title">
        <div className="brand-mark" aria-hidden="true">
          <LogoMark size={40} />
        </div>

        <p className="eyebrow">{t('auth.getStarted')}</p>
        <h1 id="signup-title">{t('auth.createTitle')}</h1>
        <p className="subtitle">{t('auth.createSubtitle')}</p>

        <>
            <form className="login-form" onSubmit={handleSignup}>
              <div className="field">
                <label htmlFor="signup-role">{t('auth.accountType')}</label>
                <select id="signup-role" name="role" defaultValue="CLIENT">
                  <option value="CLIENT">{t('auth.roleClient')}</option>
                  <option value="OWNER">{t('auth.roleOwner')}</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="signup-name">{t('auth.username')}</label>
                <input
                  id="signup-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  placeholder={t('auth.usernamePlaceholder')}
                  minLength={3}
                  maxLength={80}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="signup-email">{t('auth.email')}</label>
                <input
                  id="signup-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder={t('auth.emailPlaceholder')}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="signup-password">{t('auth.password')}</label>
                <input
                  id="signup-password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  placeholder={t('auth.passwordHint')}
                  minLength={8}
                  maxLength={72}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="signup-confirm-password">{t('auth.confirmPassword')}</label>
                <input
                  id="signup-confirm-password"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  placeholder={t('auth.confirmPasswordPlaceholder')}
                  minLength={8}
                  required
                />
              </div>
              {signupError && (
                <p className="error-message" role="alert">
                  {signupError}
                </p>
              )}
              <p className="m-0 text-xs leading-relaxed text-muted">
                {legal.agreement}{' '}
                <a className="font-medium text-accent hover:underline" href={TERMS_PATH} target="_blank" rel="noreferrer">
                  {legal.terms}
                </a>{' '}
                {legal.agreementAnd}{' '}
                <a className="font-medium text-accent hover:underline" href={PRIVACY_PATH} target="_blank" rel="noreferrer">
                  {legal.privacy}
                </a>
                .
              </p>
              <button type="submit" disabled={isSubmitting}>
                {isSubmitting ? t('auth.creatingAccount') : t('auth.createAccount')}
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
              {t('auth.haveAccount')}{' '}
              <button className="inline-button" type="button" onClick={onBackToLogin}>
                {t('auth.signIn')}
              </button>
            </p>
            <LegalLinks className="mt-6 justify-center text-xs" />
        </>
      </section>
    </main>
  )
}

export default SignupPage
