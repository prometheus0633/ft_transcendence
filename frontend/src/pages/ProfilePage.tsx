import { useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import { logout, updateProfile, type AuthUser } from '../services/authService'
import { listBookings, type Booking } from '../services/bookingService'
import NotificationBell from '../components/NotificationBell'
import '../App.css'

type ProfilePageProps = {
  user: AuthUser | null
  onBack: () => void
  onHostDashboard: () => void
  onUserUpdated: (user: AuthUser) => void
  onLogout: () => void
}

const MOROCCO_PHONE_PREFIX = '+212'

function getLocalPhoneNumber(phoneNumber?: string) {
  const digits = phoneNumber?.replace(/\D/g, '') ?? ''
  return digits.startsWith('212') ? digits.slice(3, 12) : digits.slice(-9)
}

function formatHistoryDate(value?: string) {
  if (!value) {
    return 'Date unavailable'
  }

  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

function isCancelledBooking(booking: Booking) {
  return booking.status.toLowerCase() === 'cancelled'
}

function ProfilePage({ user, onBack, onHostDashboard, onUserUpdated, onLogout }: ProfilePageProps) {
  const [localPhoneNumber, setLocalPhoneNumber] = useState(
    getLocalPhoneNumber(user?.phoneNumber),
  )
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [bookings, setBookings] = useState<Booking[]>([])
  const [isLoadingHistory, setIsLoadingHistory] = useState(true)
  const [historyError, setHistoryError] = useState('')
  const [isHost, setIsHost] = useState(user?.role === 'OWNER')
  const displayName = user?.displayName ?? user?.username ?? 'Your profile'
  const cancelledCount = bookings.filter(isCancelledBooking).length
  const rentalCount = bookings.length - cancelledCount
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')

  useEffect(() => {
    let isMounted = true

    listBookings()
      .then((history) => {
        if (isMounted) {
          setBookings(history)
        }
      })
      .catch(() => {
        if (isMounted) {
          setHistoryError('Unable to load your rental history.')
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoadingHistory(false)
        }
      })

    return () => {
      isMounted = false
    }
  }, [])

  async function savePhoneNumber(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')

    if (localPhoneNumber.length !== 9) {
      setError('Enter a valid phone number with exactly 9 digits.')
      return
    }

    setIsSaving(true)

    try {
      const updatedUser = await updateProfile({
        phoneNumber: `${MOROCCO_PHONE_PREFIX}${localPhoneNumber}`,
      })
      onUserUpdated(updatedUser)
      setLocalPhoneNumber(getLocalPhoneNumber(updatedUser.phoneNumber))
      setMessage('Phone number saved.')
    } catch (requestError) {
      setError(
        requestError instanceof ApiError
          ? requestError.message
          : 'Unable to save your phone number. Please try again.',
      )
    } finally {
      setIsSaving(false)
    }
  }

  function openHostProfile() {
    if (isHost) {
      onHostDashboard()
      return
    }
    if (localPhoneNumber.length !== 9) {
      setError('Add and save a phone number before becoming a host.')
      return
    }
    setIsHost(true)
    onHostDashboard()
  }

  return (
    <div className="explore-page">
      <NotificationBell />
      <aside className="explore-sidebar">
        <a className="explore-logo" href="#explore" onClick={onBack} aria-label="Rent Right home">
          <span className="explore-logo-mark">✦</span>
          <span>Rent Right</span>
        </a>
        <nav className="explore-nav" aria-label="Main navigation">
          <a className="nav-item" href="#explore" onClick={onBack}><span>⌕</span> Explore</a>
          <a className="nav-item" href="#bookings"><span>▣</span> My bookings</a>
          <a className="nav-item" href="#saved"><span>♡</span> Saved</a>
        </nav>
        <div className="sidebar-bottom">
          <button className="profile-button" type="button" onClick={onBack}>
            <span className="avatar">{initials}</span>
            <span>
              <strong>{displayName}</strong>
              <small>View profile</small>
            </span>
          </button>
          <button
            className="logout-button"
            type="button"
            onClick={async () => {
              try {
                await logout()
              } finally {
                onLogout()
              }
            }}
          >
            <span aria-hidden="true">↪</span> Log out
          </button>
        </div>
      </aside>

      <main className="explore-main profile-main">
        <section className="profile-content">
          <div className="profile-heading">
            <div>
              <p className="explore-eyebrow">YOUR ACCOUNT</p>
              <h1>Profile</h1>
              <p className="explore-intro">Manage your personal information and hosting setup.</p>
            </div>
            <button
              className="host-button"
              type="button"
              onClick={openHostProfile}
            >
              {isHost ? 'Manage hosting' : 'Become a host'}
            </button>
          </div>

          <section className="profile-card" aria-labelledby="profile-details-title">
            <div className="profile-summary">
              <span className="profile-large-avatar">{initials}</span>
              <div>
                <h2 id="profile-details-title">{displayName}</h2>
                <p>{user?.role === 'OWNER' || isHost ? 'Host' : 'Client'}</p>
              </div>
            </div>

            <div className="profile-details">
              <div>
                <span>Email address</span>
                <strong>{user?.email ?? 'Not available'}</strong>
              </div>
              <form className="phone-form" onSubmit={savePhoneNumber} noValidate>
                <label htmlFor="phone-number">Phone number</label>
                <div className="phone-input">
                  <span aria-hidden="true">{MOROCCO_PHONE_PREFIX}</span>
                  <input
                    id="phone-number"
                    type="tel"
                    value={localPhoneNumber}
                    onChange={(event) => {
                      setLocalPhoneNumber(event.target.value.replace(/\D/g, '').slice(0, 9))
                      setError('')
                      setMessage('')
                    }}
                    placeholder="600000000"
                    inputMode="numeric"
                    pattern="[0-9]{9}"
                    maxLength={9}
                    autoComplete="tel-national"
                    aria-label="Phone number, 9 digits"
                    required
                  />
                </div>
                <button className="save-profile-button" type="submit" disabled={isSaving}>
                  {isSaving ? 'Saving…' : 'Save phone number'}
                </button>
              </form>
            </div>
            {message && <p className="profile-message" role="status">{message}</p>}
            {error && <p className="error-message" role="alert">{error}</p>}
          </section>

          <section className="history-card" aria-labelledby="rental-history-title">
            <div className="history-heading">
              <div>
                <p className="explore-eyebrow">YOUR ACTIVITY</p>
                <h2 id="rental-history-title">Rental history</h2>
              </div>
                <div className="history-summary" aria-label="Rental summary">
                  <strong className="rental-count">{rentalCount} rentals</strong>
                  <strong className="cancelled-count">{cancelledCount} cancelled</strong>
                </div>
            </div>

            {isLoadingHistory ? (
              <p className="history-empty">Loading your rental history…</p>
            ) : historyError ? (
              <p className="error-message" role="alert">{historyError}</p>
            ) : bookings.length === 0 ? (
              <p className="history-empty">Your rentals and cancellations will appear here.</p>
            ) : (
              <div className="history-list">
                {bookings.map((booking) => {
                  const cancelled = isCancelledBooking(booking)
                  const bookingDate = booking.checkIn ?? booking.createdAt
                  const title = booking.propertyTitle ?? booking.title ??
                    `Property ${String(booking.propertyId ?? '').slice(0, 8)}`

                  return (
                    <article className="history-item" key={booking.id}>
                      <div>
                        <strong>{title}</strong>
                        <span>
                          {formatHistoryDate(bookingDate)}
                          {booking.checkOut ? ` – ${formatHistoryDate(booking.checkOut)}` : ''}
                        </span>
                      </div>
                      <span className={cancelled ? 'history-status cancelled' : 'history-status'}>
                        {cancelled
                          ? `Cancelled${booking.cancelledAt ? ` on ${formatHistoryDate(booking.cancelledAt)}` : ''}`
                          : booking.status === 'CONFIRMED' ? 'Accepted' : booking.status}
                      </span>
                    </article>
                  )
                })}
              </div>
            )}
          </section>
        </section>
      </main>
    </div>
  )
}

export default ProfilePage
