import { useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import LanguageSwitcher from '../i18n/LanguageSwitcher'
import { useI18n } from '../i18n'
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
  const { t } = useI18n()
  const [isDone, setIsDone] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const password = String(formData.get('password'))

    if (password !== String(formData.get('confirmPassword'))) {
      setError(t('auth.passwordsDoNotMatch'))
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
          ? t('auth.resetExpired')
          : requestError instanceof ApiError
            ? requestError.message
            : t('auth.resetFailed'),
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <LanguageSwitcher className="language-switcher-auth" />
      <section className="login-card" aria-labelledby="reset-password-title">
        <div className="brand-mark" aria-hidden="true">
          ✦
        </div>

        <p className="eyebrow">{t('auth.resetEyebrow')}</p>
        <h1 id="reset-password-title">{t('auth.resetTitle')}</h1>

        {isDone ? (
          <>
            <p className="success-message" role="status">
              {t('auth.resetDone')}
            </p>
            <button className="text-button" type="button" onClick={onDone}>
              {t('auth.continueToSignIn')}
            </button>
          </>
        ) : !token ? (
          <>
            <p className="error-message auth-card-error" role="alert">
              {t('auth.resetIncomplete')}
            </p>
            <button className="text-button" type="button" onClick={onRequestNewLink}>
              {t('auth.requestNewLink')}
            </button>
          </>
        ) : (
          <>
            <p className="subtitle">{t('auth.resetSubtitle')}</p>
            <form className="login-form" onSubmit={handleSubmit}>
              <div className="field">
                <label htmlFor="reset-password">{t('auth.newPassword')}</label>
                <input
                  id="reset-password"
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
                <label htmlFor="reset-confirm-password">{t('auth.confirmNewPassword')}</label>
                <input
                  id="reset-confirm-password"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  placeholder={t('auth.repeatNewPassword')}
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
                {isSubmitting ? t('common.saving') : t('auth.saveNewPassword')}
              </button>
            </form>
            <button className="text-button" type="button" onClick={onRequestNewLink}>
              {t('auth.requestNewLink')}
            </button>
          </>
        )}
      </section>
    </main>
  )
}

export default ResetPasswordPage
