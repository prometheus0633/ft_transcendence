import { useEffect, useMemo, useState } from 'react'
import AppShell, { type ShellSection } from '../components/AppShell'
import PropertyImage from '../components/PropertyImage'
import { ApiError } from '../api/client'
import { cancelBooking, listBookings, type Booking } from '../services/bookingService'
import { listProperties, type Property } from '../services/propertyService'
import type { AuthUser } from '../services/authService'
import { addNotification } from '../services/notificationService'
import {
  formatDate,
  formatMoney,
  getPropertyCover,
  todayInputValue,
} from '../utils/property'
import '../App.css'

type BookingsPageProps = {
  user: AuthUser | null
  savedCount: number
  onOpenProperty: (propertyId: string) => void
  onMessageHost: (ownerId: string, propertyId: string) => void
  onNavigate: (section: ShellSection) => void
  onLogout: () => void
}

const statusLabel: Record<string, string> = {
  PENDING: 'Pending',
  PENDING_PAYMENT: 'Pending payment',
  CONFIRMED: 'Confirmed',
  CANCELLED: 'Cancelled',
}

function BookingsPage({
  user,
  savedCount,
  onOpenProperty,
  onMessageHost,
  onNavigate,
  onLogout,
}: BookingsPageProps) {
  const [bookings, setBookings] = useState<Booking[]>([])
  const [properties, setProperties] = useState<Property[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [cancellingId, setCancellingId] = useState<string | null>(null)
  const today = todayInputValue()

  useEffect(() => {
    let isMounted = true

    Promise.all([listBookings(), listProperties()])
      .then(([bookingList, propertyList]) => {
        if (!isMounted) return
        setBookings(bookingList)
        setProperties(propertyList)
      })
      .catch((requestError) => {
        if (isMounted) {
          setError(
            requestError instanceof ApiError
              ? requestError.message
              : 'Unable to load your bookings right now.',
          )
        }
      })
      .finally(() => {
        if (isMounted) setIsLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [])

  const propertiesById = useMemo(
    () => new Map(properties.map((property) => [String(property.id), property])),
    [properties],
  )

  const sortedBookings = useMemo(
    () =>
      [...bookings].sort((a, b) =>
        String(b.checkIn ?? b.createdAt ?? '').localeCompare(String(a.checkIn ?? a.createdAt ?? '')),
      ),
    [bookings],
  )

  const upcoming = sortedBookings.filter(
    (booking) => booking.status !== 'CANCELLED' && (booking.checkOut ?? '') >= today,
  ).length
  const confirmed = sortedBookings.filter((booking) => booking.status === 'CONFIRMED').length
  const cancelled = sortedBookings.filter((booking) => booking.status === 'CANCELLED').length

  async function cancel(booking: Booking) {
    setError('')
    setNotice('')
    setCancellingId(String(booking.id))
    try {
      const updated = await cancelBooking(booking.id)
      setBookings((current) =>
        current.map((item) => (item.id === booking.id ? { ...item, ...updated } : item)),
      )
      addNotification('Booking cancelled.')
      setNotice('Your booking has been cancelled.')
    } catch (requestError) {
      setError(
        requestError instanceof ApiError
          ? requestError.message
          : 'Unable to cancel this booking.',
      )
    } finally {
      setCancellingId(null)
    }
  }

  return (
    <AppShell
      active="bookings"
      user={user}
      savedCount={savedCount}
      onNavigate={onNavigate}
      onLogout={onLogout}
    >
      <section className="profile-content">
        <div className="profile-heading">
          <div>
            <p className="explore-eyebrow">YOUR TRIPS</p>
            <h1>My bookings</h1>
            <p className="explore-intro">
              Every stay you have booked, with the dates and totals the host confirmed.
            </p>
          </div>
          <button className="host-button" type="button" onClick={() => onNavigate('explore')}>
            Find a stay
          </button>
        </div>

        <div className="stat-row">
          <div className="stat-card">
            <strong>{upcoming}</strong>
            <span>Upcoming</span>
          </div>
          <div className="stat-card">
            <strong>{confirmed}</strong>
            <span>Confirmed</span>
          </div>
          <div className="stat-card">
            <strong>{cancelled}</strong>
            <span>Cancelled</span>
          </div>
        </div>

        {notice && (
          <p className="profile-message" role="status">
            {notice}
          </p>
        )}
        {error && (
          <p className="error-message bookings-error" role="alert">
            {error}
          </p>
        )}

        {isLoading ? (
          <p className="history-empty">Loading your bookings…</p>
        ) : sortedBookings.length === 0 ? (
          <div className="empty-state">
            <span aria-hidden="true">▣</span>
            <h3>No bookings yet</h3>
            <p>When you book a stay it will show up here with its dates and total.</p>
            <button
              className="host-button empty-state-action"
              type="button"
              onClick={() => onNavigate('explore')}
            >
              Browse stays
            </button>
          </div>
        ) : (
          <div className="booking-list">
            {sortedBookings.map((booking) => {
              const property = propertiesById.get(String(booking.propertyId))
              const isCancelled = booking.status === 'CANCELLED'
              const canCancel = !isCancelled && (booking.checkIn ?? '') >= today
              const nights = booking.nights ?? 0
              const total = Number(booking.totalAmount ?? 0)

              return (
                <article className="booking-item" key={booking.id}>
                  <div className="booking-thumb">
                    <PropertyImage
                      src={property ? getPropertyCover(property) : ''}
                      alt={property?.title ?? 'Booked stay'}
                    />
                  </div>
                  <div className="booking-details">
                    <div className="booking-title-row">
                      <div>
                        <h2>{property?.title ?? 'Stay no longer published'}</h2>
                        <p>{property?.address ?? 'Address unavailable'}</p>
                      </div>
                      <span
                        className={`status-pill ${booking.status.toLowerCase()}`}
                      >
                        {statusLabel[booking.status] ?? booking.status}
                      </span>
                    </div>
                    <div className="booking-meta">
                      <span>
                        {formatDate(booking.checkIn)} → {formatDate(booking.checkOut)}
                      </span>
                      <span>
                        {nights} {nights === 1 ? 'night' : 'nights'} · {booking.guestCount ?? 1}{' '}
                        {(booking.guestCount ?? 1) === 1 ? 'guest' : 'guests'}
                      </span>
                      <span>{formatMoney(total, String(booking.currency ?? 'USD'))}</span>
                    </div>
                    <div className="booking-actions">
                      {property && (
                        <button
                          className="ghost-button"
                          type="button"
                          onClick={() => onOpenProperty(String(property.id))}
                        >
                          View stay
                        </button>
                      )}
                      {property?.ownerId && (
                        <button
                          className="ghost-button"
                          type="button"
                          onClick={() =>
                            onMessageHost(String(property.ownerId), String(property.id))
                          }
                        >
                          ✉ Message host
                        </button>
                      )}
                      {canCancel && (
                        <button
                          className="ghost-button danger"
                          type="button"
                          disabled={cancellingId === String(booking.id)}
                          onClick={() => cancel(booking)}
                        >
                          {cancellingId === String(booking.id) ? 'Cancelling…' : 'Cancel booking'}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>
    </AppShell>
  )
}

export default BookingsPage
