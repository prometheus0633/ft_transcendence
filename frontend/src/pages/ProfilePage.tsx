import { useEffect, useMemo, useState } from 'react'
import AppShell, { type ShellSection } from '../components/AppShell'
import type { AuthUser } from '../services/authService'
import { listBookings, type Booking } from '../services/bookingService'
import { listProperties, type Property } from '../services/propertyService'
import { formatDate } from '../utils/property'
import { getDisplayName, getInitials } from '../utils/user'
import '../App.css'

type ProfilePageProps = {
  user: AuthUser | null
  savedCount: number
  onNavigate: (section: ShellSection) => void
  onLogout: () => void
}

function ProfilePage({ user, savedCount, onNavigate, onLogout }: ProfilePageProps) {
  const [bookings, setBookings] = useState<Booking[]>([])
  const [properties, setProperties] = useState<Property[]>([])
  const [isLoadingHistory, setIsLoadingHistory] = useState(true)
  const displayName = getDisplayName(user)

  useEffect(() => {
    let isMounted = true

    Promise.all([listBookings(), listProperties()])
      .then(([history, propertyList]) => {
        if (!isMounted) return
        setBookings(history)
        setProperties(propertyList)
      })
      .catch(() => {
        // The account page still works without booking history.
      })
      .finally(() => {
        if (isMounted) setIsLoadingHistory(false)
      })

    return () => {
      isMounted = false
    }
  }, [])

  const propertiesById = useMemo(
    () => new Map(properties.map((property) => [String(property.id), property])),
    [properties],
  )
  const activeBookings = bookings.filter((booking) => booking.status !== 'CANCELLED')
  const cancelledBookings = bookings.filter((booking) => booking.status === 'CANCELLED')
  const recentBookings = [...bookings]
    .sort((a, b) =>
      String(b.checkIn ?? b.createdAt ?? '').localeCompare(String(a.checkIn ?? a.createdAt ?? '')),
    )
    .slice(0, 3)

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
            <div>
              <h2 id="profile-details-title">{displayName}</h2>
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
              <strong>{savedCount}</strong>
            </div>
            <div className="profile-contact-note">
              <span className="profile-contact-icon" aria-hidden="true">
                ✉
              </span>
              <div>
                <strong>Talk to hosts and guests here</strong>
                <p>
                  Every conversation happens in the app — open Messages to ask about a stay or
                  answer a guest. No phone number needed.</p>
                <button
                  className="ghost-button"
                  type="button"
                  onClick={() => onNavigate('messages')}
                >
                  Open messages →
                </button>
              </div>
            </div>
          </div>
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

          {isLoadingHistory ? (
            <p className="history-empty">Loading your bookings…</p>
          ) : recentBookings.length === 0 ? (
            <p className="history-empty">No bookings yet. Your stays will appear here.</p>
          ) : (
            <div className="history-list">
              {recentBookings.map((booking) => (
                <article className="history-item" key={booking.id}>
                  <div>
                    <strong>
                      {propertiesById.get(String(booking.propertyId))?.title ??
                        `Stay ${String(booking.propertyId ?? '').slice(0, 8)}`}
                    </strong>
                    <span>
                      {formatDate(booking.checkIn)} → {formatDate(booking.checkOut)}
                    </span>
                  </div>
                  <span
                    className={
                      booking.status === 'CANCELLED' ? 'history-status cancelled' : 'history-status'
                    }
                  >
                    {booking.status === 'CONFIRMED'
                      ? 'Confirmed'
                      : booking.status === 'CANCELLED'
                        ? 'Cancelled'
                        : booking.status}
                  </span>
                </article>
              ))}
            </div>
          )}

          <button className="ghost-button history-link" type="button" onClick={() => onNavigate('bookings')}>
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
