import { useState } from 'react'
import { ApiError } from '../api/client'
import LanguageSwitcher from '../i18n/LanguageSwitcher'
import { useI18n } from '../i18n'
import { confirmAccountDeletion } from '../services/privacyService'
import '../App.css'
import AuthAside from '../components/AuthAside'
import ThemeToggle from '../components/ThemeToggle'
import { LogoMark } from '../components/Icon'

type ConfirmDeletionPageProps = {
  token: string
  /** Called once the account is gone, to clear the local session. */
  onDeleted: () => void
  onCancel: () => void
}

// Landing page for the link in the account-deletion email
// (/confirm-deletion?token=…). Nothing is deleted until the button is pressed.
function ConfirmDeletionPage({ token, onDeleted, onCancel }: ConfirmDeletionPageProps) {
  const { t } = useI18n()
  const [isDone, setIsDone] = useState(false)
  const [error, setError] = useState('')
  const [isDeleting, setIsDeleting] = useState(false)

  async function confirm() {
    setError('')
    setIsDeleting(true)
    try {
      await confirmAccountDeletion(token)
      setIsDone(true)
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : t('privacy.confirmFailed'))
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <main className="login-page">
      <div className="auth-controls">
        <ThemeToggle variant="compact" />
        <LanguageSwitcher />
      </div>
      <AuthAside />
      <section className="login-card" aria-labelledby="confirm-deletion-title">
        <div className="brand-mark" aria-hidden="true">
          <LogoMark size={40} />
        </div>
        <p className="eyebrow">{t('privacy.eyebrow')}</p>
        <h1 id="confirm-deletion-title">{isDone ? t('privacy.deletedTitle') : t('privacy.confirmTitle')}</h1>

        {isDone ? (
          <>
            <p className="success-message" role="status">
              {t('privacy.deletedBody')}
            </p>
            <button type="button" onClick={onDeleted}>
              {t('privacy.backHome')}
            </button>
          </>
        ) : !token ? (
          <p className="error-message auth-card-error" role="alert">
            {t('privacy.linkIncomplete')}
          </p>
        ) : (
          <>
            <p className="subtitle">{t('privacy.confirmBody')}</p>
            {error && (
              <p className="error-message" role="alert">
                {error}
              </p>
            )}
            <button className="danger-solid" type="button" disabled={isDeleting} onClick={() => void confirm()}>
              {isDeleting ? t('privacy.deleting') : t('privacy.confirmButton')}
            </button>
            <button className="text-button" type="button" onClick={onCancel}>
              {t('privacy.keepAccount')}
            </button>
          </>
        )}
      </section>
    </main>
  )
}

export default ConfirmDeletionPage
