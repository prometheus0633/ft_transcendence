import { useState } from 'react'
import { ApiError } from '../api/client'
import { useI18n } from '../i18n'
import {
  downloadJson,
  downloadReadable,
  exportMyData,
  requestAccountDeletion,
  summarise,
  type DataExport,
  type DeletionRequested,
} from '../services/privacyService'

const CONFIRM_WORD = 'DELETE'

/**
 * GDPR controls on the profile page: download everything we hold about the
 * user (JSON and a readable page), and request the deletion of the account.
 * Deletion only happens after the user clicks the link we email them.
 */
function PrivacyDataCard() {
  const { t } = useI18n()
  const [data, setData] = useState<DataExport | null>(null)
  const [isExporting, setIsExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false)
  const [typed, setTyped] = useState('')
  const [isRequesting, setIsRequesting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [requested, setRequested] = useState<DeletionRequested | null>(null)

  const messageOf = (error: unknown, fallback: string) => (error instanceof ApiError ? error.message : fallback)

  async function prepareExport() {
    setExportError('')
    setIsExporting(true)
    try {
      setData(await exportMyData())
    } catch (error) {
      setExportError(messageOf(error, t('privacy.exportFailed')))
    } finally {
      setIsExporting(false)
    }
  }

  async function requestDeletion() {
    setDeleteError('')
    setIsRequesting(true)
    try {
      setRequested(await requestAccountDeletion())
      setIsConfirmingDelete(false)
      setTyped('')
    } catch (error) {
      setDeleteError(messageOf(error, t('privacy.deleteFailed')))
    } finally {
      setIsRequesting(false)
    }
  }

  return (
    <section className="hosting-card privacy-card" aria-labelledby="privacy-title">
      <div className="privacy-body">
        <p className="explore-eyebrow">{t('privacy.eyebrow')}</p>
        <h2 id="privacy-title">{t('privacy.title')}</h2>
        <p className="explore-intro">{t('privacy.intro')}</p>

        <div className="privacy-block">
          <h3>{t('privacy.exportTitle')}</h3>
          <p>{t('privacy.exportBody')}</p>
          {data ? (
            <>
              <ul className="privacy-summary" aria-label={t('privacy.summaryAria')}>
                {summarise(data).map(({ key, count }) => (
                  <li key={key}>
                    <strong>{count}</strong> {t(`privacy.kinds.${key}`)}
                  </li>
                ))}
              </ul>
              <div className="privacy-actions">
                <button className="host-button" type="button" onClick={() => downloadReadable(data, t('privacy.readableTitle'))}>
                  {t('privacy.downloadReadable')}
                </button>
                <button className="host-button secondary-button" type="button" onClick={() => downloadJson(data)}>
                  {t('privacy.downloadJson')}
                </button>
              </div>
              <p className="privacy-note">{t('privacy.exportEmailed')}</p>
            </>
          ) : (
            <div className="privacy-actions">
              <button className="host-button secondary-button" type="button" disabled={isExporting} onClick={() => void prepareExport()}>
                {isExporting ? t('privacy.preparing') : t('privacy.prepareExport')}
              </button>
            </div>
          )}
          {exportError && (
            <p className="error-message" role="alert">
              {exportError}
            </p>
          )}
        </div>

        <div className="privacy-block privacy-danger">
          <h3>{t('privacy.deleteTitle')}</h3>
          {requested ? (
            <p className="success-message" role="status">
              {t('privacy.deleteSent', { email: requested.sentTo, minutes: requested.expiresInMinutes })}
            </p>
          ) : (
            <>
              <p>{t('privacy.deleteBody')}</p>
              <ul className="privacy-consequences">
                <li>{t('privacy.consequenceProfile')}</li>
                <li>{t('privacy.consequenceMessages')}</li>
                <li>{t('privacy.consequenceBookings')}</li>
                <li>{t('privacy.consequenceListings')}</li>
                <li>{t('privacy.consequenceReviews')}</li>
              </ul>
              {isConfirmingDelete ? (
                <form
                  className="privacy-confirm"
                  onSubmit={(event) => {
                    event.preventDefault()
                    if (typed.trim().toUpperCase() === CONFIRM_WORD) void requestDeletion()
                  }}
                >
                  <label htmlFor="privacy-confirm-word">{t('privacy.typeToConfirm', { word: CONFIRM_WORD })}</label>
                  <input
                    id="privacy-confirm-word"
                    value={typed}
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    onChange={(event) => setTyped(event.target.value)}
                  />
                  <div className="privacy-actions">
                    <button
                      className="ghost-button danger"
                      type="submit"
                      disabled={isRequesting || typed.trim().toUpperCase() !== CONFIRM_WORD}
                    >
                      {isRequesting ? t('privacy.sending') : t('privacy.emailMeLink')}
                    </button>
                    <button
                      className="ghost-button"
                      type="button"
                      onClick={() => {
                        setIsConfirmingDelete(false)
                        setTyped('')
                        setDeleteError('')
                      }}
                    >
                      {t('common.cancel')}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="privacy-actions">
                  <button className="ghost-button danger" type="button" onClick={() => setIsConfirmingDelete(true)}>
                    {t('privacy.deleteAccount')}
                  </button>
                </div>
              )}
              {deleteError && (
                <p className="error-message" role="alert">
                  {deleteError}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  )
}

export default PrivacyDataCard
