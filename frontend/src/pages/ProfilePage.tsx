import { useMemo, useState, type FormEvent } from 'react'
import AppShell, { type ShellSection } from '../components/AppShell'
import { ApiError } from '../api/client'
import { useLiveResource } from '../hooks/useLiveResource'
import { useI18n } from '../i18n'
import { changePassword, updateProfile, type AuthUser } from '../services/authService'
import { bookingStatusLabel, bookingStatusTone, listBookings } from '../services/bookingService'
import { listProperties } from '../services/propertyService'
import { showToast } from '../services/toastService'
import { formatDate } from '../utils/property'
import { canHost, getDisplayName, getInitials } from '../utils/user'
import PrivacyDataCard from '../components/PrivacyDataCard'
import '../App.css'
import Icon from '../components/Icon'

type ProfilePageProps = {
  user: AuthUser | null
  savedCount: number
  onUserUpdated: (user: AuthUser) => void
  onNavigate: (section: ShellSection) => void
  onLogout: () => void
}

function ProfilePage({ user, savedCount, onUserUpdated, onNavigate, onLogout }: ProfilePageProps) {
  const { t } = useI18n()
  const bookingsResource = useLiveResource(listBookings, { liveEvents: ['booking.'] })
  const propertiesResource = useLiveResource(() => listProperties())
  const displayName = getDisplayName(user)

  const [isEditingName, setIsEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const [nameError, setNameError] = useState('')
  const [isSavingName, setIsSavingName] = useState(false)

  const [isChangingPassword, setIsChangingPassword] = useState(false)
  const [passwordError, setPasswordError] = useState('')
  const [isSavingPassword, setIsSavingPassword] = useState(false)

  const bookings = useMemo(() => bookingsResource.data ?? [], [bookingsResource.data])
  const propertiesById = useMemo(
    () =>
      new Map((propertiesResource.data ?? []).map((property) => [String(property.id), property])),
    [propertiesResource.data],
  )
  const activeBookings = bookings.filter((booking) => booking.status !== 'CANCELLED')
  const cancelledBookings = bookings.filter((booking) => booking.status === 'CANCELLED')
  const recentBookings = [...bookings]
    .sort((a, b) =>
      String(b.checkIn ?? b.createdAt ?? '').localeCompare(String(a.checkIn ?? a.createdAt ?? '')),
    )
    .slice(0, 3)

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextName = nameDraft.trim()
    if (nextName.length < 3) {
      setNameError(t('profile.nameTooShort'))
      return
    }
    if (nextName === displayName) {
      setIsEditingName(false)
      return
    }

    setNameError('')
    setIsSavingName(true)
    try {
      const updated = await updateProfile({ displayName: nextName })
      onUserUpdated(updated)
      setIsEditingName(false)
      showToast(t('profile.nameUpdated'), 'success')
    } catch (requestError) {
      setNameError(
        requestError instanceof ApiError ? requestError.message : t('profile.nameUpdateFailed'),
      )
    } finally {
      setIsSavingName(false)
    }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const currentPassword = String(formData.get('currentPassword'))
    const newPassword = String(formData.get('newPassword'))

    if (newPassword !== String(formData.get('confirmPassword'))) {
      setPasswordError(t('profile.passwordMismatch'))
      return
    }
    if (newPassword === currentPassword) {
      setPasswordError(t('profile.passwordSame'))
      return
    }

    setPasswordError('')
    setIsSavingPassword(true)
    try {
      await changePassword({ email: user?.email, currentPassword, newPassword })
      form.reset()
      setIsChangingPassword(false)
      showToast(t('profile.passwordChanged'), 'success')
    } catch (requestError) {
      setPasswordError(
        requestError instanceof ApiError && requestError.status === 401
          ? t('profile.currentPasswordWrong')
          : requestError instanceof ApiError
            ? requestError.message
            : t('profile.passwordChangeFailed'),
      )
    } finally {
      setIsSavingPassword(false)
    }
  }

  return (
    <AppShell
      active="profile"
      user={user}
      savedCount={savedCount}
      onNavigate={onNavigate}
      onLogout={onLogout}
    >
      <section className="profile-content">
        <div className="profile-heading">
          <div>
            <p className="explore-eyebrow">{t('profile.eyebrow')}</p>
            <h1>{t('profile.title')}</h1>
            <p className="explore-intro">{t('profile.intro')}</p>
          </div>
        </div>

        <section className="profile-card" aria-labelledby="profile-details-title">
          <div className="profile-summary">
            <span className="profile-large-avatar">{getInitials(user)}</span>
            <div className="profile-summary-copy">
              {isEditingName ? (
                <form className="inline-edit-form" onSubmit={saveName}>
                  <label className="sr-only" htmlFor="profile-name">
                    {t('profile.displayName')}
                  </label>
                  <input
                    id="profile-name"
                    value={nameDraft}
                    onChange={(event) => setNameDraft(event.target.value)}
                    minLength={3}
                    maxLength={80}
                    autoFocus
                    required
                  />
                  <button className="save-profile-button" type="submit" disabled={isSavingName}>
                    {isSavingName ? t('common.saving') : t('common.save')}
                  </button>
                  <button
                    className="ghost-button"
                    type="button"
                    onClick={() => {
                      setIsEditingName(false)
                      setNameError('')
                    }}
                  >
                    {t('common.cancel')}
                  </button>
                </form>
              ) : (
                <div className="profile-name-row">
                  <h2 id="profile-details-title">{displayName}</h2>
                  <button
                    className="inline-button"
                    type="button"
                    onClick={() => {
                      setNameDraft(displayName)
                      setIsEditingName(true)
                    }}
                  >
                    {t('profile.editName')}
                  </button>
                </div>
              )}
              {nameError && (
                <p className="error-message" role="alert">
                  {nameError}
                </p>
              )}
              <p>{user?.role === 'OWNER' ? t('profile.host') : t('profile.guest')}</p>
            </div>
          </div>

          <div className="profile-details">
            <div>
              <span>{t('auth.email')}</span>
              <strong>{user?.email ?? t('profile.notAvailable')}</strong>
              <span>{t('profile.accountType')}</span>
              <strong>{user?.role === 'OWNER' ? t('profile.host') : t('profile.guest')}</strong>
              <span>{t('profile.savedStays')}</span>
              <strong>
                <button className="inline-button" type="button" onClick={() => onNavigate('saved')}>
                  {t('profile.savedCount', { count: savedCount })}
                </button>
              </strong>
            </div>
            <div className="profile-contact-note">
              <span className="profile-contact-icon" aria-hidden="true">
                <Icon name="chat" size={16} />
              </span>
              <div>
                <strong>{t('profile.talkTitle')}</strong>
                <p>{t('profile.talkBody')}</p>
                <button className="ghost-button" type="button" onClick={() => onNavigate('messages')}>
                  {t('profile.openMessages')}
                </button>
              </div>
            </div>
          </div>
        </section>

        <section className="hosting-card security-card" aria-labelledby="security-title">
          <div>
            <p className="explore-eyebrow">{t('profile.security')}</p>
            <h2 id="security-title">{t('profile.password')}</h2>
            <p className="explore-intro">{t('profile.securityIntro')}</p>
            {isChangingPassword && (
              <form className="password-form" onSubmit={savePassword}>
                <label>
                  {t('profile.currentPassword')}
                  <input
                    name="currentPassword"
                    type="password"
                    autoComplete="current-password"
                    required
                  />
                </label>
                <label>
                  {t('auth.newPassword')}
                  <input
                    name="newPassword"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={72}
                    placeholder={t('auth.passwordHint')}
                    required
                  />
                </label>
                <label>
                  {t('auth.confirmNewPassword')}
                  <input
                    name="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={72}
                    required
                  />
                </label>
                {passwordError && (
                  <p className="error-message" role="alert">
                    {passwordError}
                  </p>
                )}
                <div className="password-form-actions">
                  <button className="save-profile-button" type="submit" disabled={isSavingPassword}>
                    {isSavingPassword ? t('common.saving') : t('auth.saveNewPassword')}
                  </button>
                  <button
                    className="ghost-button"
                    type="button"
                    onClick={() => {
                      setIsChangingPassword(false)
                      setPasswordError('')
                    }}
                  >
                    {t('common.cancel')}
                  </button>
                </div>
              </form>
            )}
          </div>
          {!isChangingPassword && (
            <button
              className="host-button secondary-button"
              type="button"
              onClick={() => setIsChangingPassword(true)}
            >
              {t('profile.changePassword')}
            </button>
          )}
        </section>

        <PrivacyDataCard />

        {canHost(user) && (
          <section className="hosting-card" aria-labelledby="hosting-title">
            <div>
              <p className="explore-eyebrow">{t('profile.hosting')}</p>
              <h2 id="hosting-title">
                {user?.role === 'OWNER' ? t('profile.manageListings') : t('profile.sharePlace')}
              </h2>
              <p className="explore-intro">{t('profile.hostingIntro')}</p>
            </div>
            <button className="host-button" type="button" onClick={() => onNavigate('host')}>
              {user?.role === 'OWNER' ? t('profile.openHost') : t('profile.startHosting')}
            </button>
          </section>
        )}

        <section className="history-card" aria-labelledby="recent-activity-title">
          <div className="history-heading">
            <div>
              <p className="explore-eyebrow">{t('profile.activity')}</p>
              <h2 id="recent-activity-title">{t('profile.recentBookings')}</h2>
            </div>
            <div className="history-summary" aria-label={t('profile.summaryAria')}>
              <strong className="rental-count">
                {t('profile.activeCount', { count: activeBookings.length })}
              </strong>
              <strong className="cancelled-count">
                {t('profile.cancelledCount', { count: cancelledBookings.length })}
              </strong>
            </div>
          </div>

          {bookingsResource.isLoading ? (
            <div className="history-list" aria-busy="true">
              <span className="skeleton-line" />
              <span className="skeleton-line medium" />
            </div>
          ) : bookingsResource.error ? (
            <p className="history-empty">{t('profile.bookingsLoadFailed')}</p>
          ) : recentBookings.length === 0 ? (
            <p className="history-empty">{t('profile.noBookingsYet')}</p>
          ) : (
            <div className="history-list">
              {recentBookings.map((booking) => (
                <article className="history-item" key={booking.id}>
                  <div>
                    <strong>
                      {propertiesById.get(String(booking.propertyId))?.title ??
                        (propertiesResource.isLoading
                          ? t('common.loadingStay')
                          : t('common.stayUnpublished'))}
                    </strong>
                    <span>
                      {formatDate(booking.checkIn)} {t('common.rangeArrow')} {formatDate(booking.checkOut)}
                    </span>
                  </div>
                  <span
                    className={
                      bookingStatusTone(booking.status) === 'cancelled'
                        ? 'history-status cancelled'
                        : 'history-status'
                    }
                  >
                    {bookingStatusLabel(booking.status)}
                  </span>
                </article>
              ))}
            </div>
          )}

          <button
            className="ghost-button history-link"
            type="button"
            onClick={() => onNavigate('bookings')}
          >
            {t('profile.viewAll')}
          </button>
        </section>

        <button className="logout-button profile-logout" type="button" onClick={onLogout}>
          <Icon name="logout" size={17} /> {t('nav.logout')}
        </button>
      </section>
    </AppShell>
  )
}

export default ProfilePage
