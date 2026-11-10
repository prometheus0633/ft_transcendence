import { useMemo, useState, type FormEvent } from 'react'
import AppShell, { type ShellSection } from '../components/AppShell'
import { ApiError } from '../api/client'
import { useLiveResource } from '../hooks/useLiveResource'
import { changePassword, updateProfile, type AuthUser } from '../services/authService'
import { bookingStatusLabel, bookingStatusTone, listBookings } from '../services/bookingService'
import { listProperties } from '../services/propertyService'
import { showToast } from '../services/toastService'
import { formatDate } from '../utils/property'
import { getDisplayName, getInitials } from '../utils/user'
import '../App.css'

type ProfilePageProps = {
  user: AuthUser | null
  savedCount: number
  onUserUpdated: (user: AuthUser) => void
  onNavigate: (section: ShellSection) => void
  onLogout: () => void
}

function ProfilePage({ user, savedCount, onUserUpdated, onNavigate, onLogout }: ProfilePageProps) {
  // The account page still works without booking history.
  const bookingsResource = useLiveResource(listBookings)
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
      setNameError('Your name needs at least 3 characters.')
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
      showToast('Your name has been updated.', 'success')
    } catch (requestError) {
      setNameError(
        requestError instanceof ApiError ? requestError.message : 'Unable to update your name.',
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
      setPasswordError('The new passwords do not match.')
      return
    }
    if (newPassword === currentPassword) {
      setPasswordError('Choose a password different from your current one.')
      return
    }

    setPasswordError('')
    setIsSavingPassword(true)
    try {
      await changePassword({ email: user?.email, currentPassword, newPassword })
      form.reset()
      setIsChangingPassword(false)
      showToast('Your password has been changed.', 'success')
    } catch (requestError) {
      setPasswordError(
        requestError instanceof ApiError && requestError.status === 401
          ? 'Your current password is not correct.'
          : requestError instanceof ApiError
            ? requestError.message
            : 'Unable to change your password.',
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
            <p className="explore-eyebrow">YOUR ACCOUNT</p>
            <h1>Profile</h1>
            <p className="explore-intro">Your account details, hosting and recent activity.</p>
          </div>
        </div>

        <section className="profile-card" aria-labelledby="profile-details-title">
          <div className="profile-summary">
            <span className="profile-large-avatar">{getInitials(user)}</span>
            <div className="profile-summary-copy">
              {isEditingName ? (
                <form className="inline-edit-form" onSubmit={saveName}>
                  <label className="sr-only" htmlFor="profile-name">
                    Display name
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
                    {isSavingName ? 'Saving…' : 'Save'}
                  </button>
                  <button
                    className="ghost-button"
                    type="button"
                    onClick={() => {
                      setIsEditingName(false)
                      setNameError('')
                    }}
                  >
                    Cancel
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
                    Edit name
                  </button>
                </div>
              )}
              {nameError && (
                <p className="error-message" role="alert">
                  {nameError}
                </p>
              )}
              <p>{user?.role === 'OWNER' ? 'Host' : 'Guest'}</p>
            </div>
          </div>

          <div className="profile-details">
            <div>
              <span>Email address</span>
              <strong>{user?.email ?? 'Not available'}</strong>
              <span>Account type</span>
              <strong>{user?.role === 'OWNER' ? 'Host' : 'Guest'}</strong>
              <span>Saved stays</span>
              <strong>
                <button className="inline-button" type="button" onClick={() => onNavigate('saved')}>
                  {savedCount} saved
                </button>
              </strong>
            </div>
            <div className="profile-contact-note">
              <span className="profile-contact-icon" aria-hidden="true">
                ✉
              </span>
              <div>
                <strong>Talk to hosts and guests here</strong>
                <p>
                  Every conversation happens in the app — open Messages to ask about a stay or
                  answer a guest. No phone number needed.
                </p>
                <button className="ghost-button" type="button" onClick={() => onNavigate('messages')}>
                  Open messages →
                </button>
              </div>
            </div>
          </div>
        </section>

        <section className="hosting-card security-card" aria-labelledby="security-title">
          <div>
            <p className="explore-eyebrow">SECURITY</p>
            <h2 id="security-title">Password</h2>
            <p className="explore-intro">
              Changing your password signs out your other devices.
            </p>
            {isChangingPassword && (
              <form className="password-form" onSubmit={savePassword}>
                <label>
                  Current password
                  <input
                    name="currentPassword"
                    type="password"
                    autoComplete="current-password"
                    required
                  />
                </label>
                <label>
                  New password
                  <input
                    name="newPassword"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={72}
                    placeholder="At least 8 characters"
                    required
                  />
                </label>
                <label>
                  Confirm new password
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
                    {isSavingPassword ? 'Saving…' : 'Save new password'}
                  </button>
                  <button
                    className="ghost-button"
                    type="button"
                    onClick={() => {
                      setIsChangingPassword(false)
                      setPasswordError('')
                    }}
                  >
                    Cancel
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
              Change password
            </button>
          )}
        </section>

        <section className="hosting-card" aria-labelledby="hosting-title">
          <div>
            <p className="explore-eyebrow">HOSTING</p>
            <h2 id="hosting-title">
              {user?.role === 'OWNER' ? 'Manage your listings' : 'Share your place'}
            </h2>
            <p className="explore-intro">
              Publish an apartment, add photos and open the dates guests can book — no extra
              verification step.
            </p>
          </div>
          <button className="host-button" type="button" onClick={() => onNavigate('host')}>
            {user?.role === 'OWNER' ? 'Open host dashboard' : 'Start hosting'}
          </button>
        </section>

        <section className="history-card" aria-labelledby="recent-activity-title">
          <div className="history-heading">
            <div>
              <p className="explore-eyebrow">YOUR ACTIVITY</p>
              <h2 id="recent-activity-title">Recent bookings</h2>
            </div>
            <div className="history-summary" aria-label="Booking summary">
              <strong className="rental-count">{activeBookings.length} active</strong>
              <strong className="cancelled-count">{cancelledBookings.length} cancelled</strong>
            </div>
          </div>

          {bookingsResource.isLoading ? (
            <div className="history-list" aria-busy="true">
              <span className="skeleton-line" />
              <span className="skeleton-line medium" />
            </div>
          ) : bookingsResource.error ? (
            <p className="history-empty">Your bookings could not be loaded right now.</p>
          ) : recentBookings.length === 0 ? (
            <p className="history-empty">No bookings yet. Your stays will appear here.</p>
          ) : (
            <div className="history-list">
              {recentBookings.map((booking) => (
                <article className="history-item" key={booking.id}>
                  <div>
                    <strong>
                      {propertiesById.get(String(booking.propertyId))?.title ??
                        (propertiesResource.isLoading ? 'Loading stay…' : 'Stay no longer published')}
                    </strong>
                    <span>
                      {formatDate(booking.checkIn)} → {formatDate(booking.checkOut)}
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
            View all bookings →
          </button>
        </section>

        <button className="logout-button profile-logout" type="button" onClick={onLogout}>
          <span aria-hidden="true">↪</span> Log out
        </button>
      </section>
    </AppShell>
  )
}

export default ProfilePage
