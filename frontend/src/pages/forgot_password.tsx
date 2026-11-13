import { useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import LanguageSwitcher from '../i18n/LanguageSwitcher'
import { useI18n } from '../i18n'
import { requestPasswordReset } from '../services/authService'
import '../App.css'
import AuthAside from '../components/AuthAside'
import ThemeToggle from '../components/ThemeToggle'
import { LogoMark } from '../components/Icon'

type ForgotPasswordPageProps = {
  onBackToLogin: () => void
}

function ForgotPasswordPage({ onBackToLogin }: ForgotPasswordPageProps) {
  const { t } = useI18n()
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
        error instanceof ApiError ? error.message : t('auth.resetSendFailed'),
      )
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
      <section className="login-card" aria-labelledby="forgot-password-title">
        <div className="brand-mark" aria-hidden="true">
          <LogoMark size={40} />
        </div>

        <p className="eyebrow">{t('auth.resetEyebrow')}</p>
        <h1 id="forgot-password-title">{t('auth.forgotTitle')}</h1>
        <p className="subtitle">{t('auth.forgotSubtitle')}</p>

        {resetSent ? (
          <>
            <p className="success-message" role="status">
              {t('auth.resetSent')}
            </p>
            <button className="text-button" type="button" onClick={onBackToLogin}>
              {t('common.backToSignIn')}
            </button>
          </>
        ) : (
          <>
            <form className="login-form" onSubmit={handlePasswordReset}>
              <div className="field">
                <label htmlFor="reset-email">{t('auth.email')}</label>
                <input
                  id="reset-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder={t('auth.emailPlaceholder')}
                  required
                />
              </div>
              {resetError && (
                <p className="error-message" role="alert">
                  {resetError}
                </p>
              )}
              <button type="submit" disabled={isSubmitting}>
                {isSubmitting ? t('auth.sendingLink') : t('auth.sendResetLink')}
              </button>
            </form>

            <button className="text-button" type="button" onClick={onBackToLogin}>
              {t('common.backToSignIn')}
            </button>
          </>
        )}
      </section>
    </main>
  )
}

export default ForgotPasswordPage
