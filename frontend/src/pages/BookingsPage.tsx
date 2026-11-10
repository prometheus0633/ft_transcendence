import { useMemo, useState } from 'react'
import AppShell, { type ShellSection } from '../components/AppShell'
import PropertyImage from '../components/PropertyImage'
import { ApiError } from '../api/client'
import { useLiveResource } from '../hooks/useLiveResource'
import {
  bookingStatusLabel,
  bookingStatusTone,
  cancelBooking,
  listBookings,
  type Booking,
} from '../services/bookingService'
import { listProperties } from '../services/propertyService'
import type { AuthUser } from '../services/authService'
import { addNotification } from '../services/notificationService'
import { showToast } from '../services/toastService'
import { formatDate, formatMoney, getPropertyCover, todayInputValue } from '../utils/property'
import '../App.css'

type BookingsPageProps = {
  user: AuthUser | null
  savedCount: number
  onOpenProperty: (propertyId: string) => void
  onMessageHost: (ownerId: string, propertyId: string) => void
  onNavigate: (section: ShellSection) => void
  onLogout: () => void
}

type BookingTab = 'all' | 'upcoming' | 'past' | 'cancelled'

const tabLabels: Record<BookingTab, string> = {
  all: 'All',
  upcoming: 'Upcoming',
  past: 'Past',
  cancelled: 'Cancelled',
}

function tabOf(booking: Booking, today: string): Exclude<BookingTab, 'all'> {
  if (booking.status === 'CANCELLED' || booking.status === 'EXPIRED') return 'cancelled'
  return (booking.checkOut ?? '') >= today ? 'upcoming' : 'past'
}

function BookingsPage({
  user,
  savedCount,
  onOpenProperty,
  onMessageHost,
  onNavigate,
  onLogout,
}: BookingsPageProps) {
  const bookingsResource = useLiveResource(listBookings, {
    intervalMs: 60_000,
    fallbackError: 'Unable to load your bookings right now.',
  })
  // Titles and photos are a nicety; the list still works if the catalog fails.
  const propertiesResource = useLiveResource(() => listProperties())
  const [tab, setTab] = useState<BookingTab>('all')
  const [error, setError] = useState('')
  const [cancellingId, setCancellingId] = useState<string | null>(null)
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  const today = todayInputValue()

  const bookings = useMemo(() => bookingsResource.data ?? [], [bookingsResource.data])

  const propertiesById = useMemo(
    () =>
      new Map((propertiesResource.data ?? []).map((property) => [String(property.id), property])),
    [propertiesResource.data],
  )

  const sortedBookings = useMemo(
    () =>
      [...bookings].sort((a, b) =>
        String(b.checkIn ?? b.createdAt ?? '').localeCompare(String(a.checkIn ?? a.createdAt ?? '')),
      ),
    [bookings],
  )

  const counts = useMemo(() => {
    const result: Record<BookingTab, number> = {
      all: sortedBookings.length,
      upcoming: 0,
      past: 0,
      cancelled: 0,
    }
    sortedBookings.forEach((booking) => {
      result[tabOf(booking, today)] += 1
    })
    return result
  }, [sortedBookings, today])

  const visibleBookings =
    tab === 'all' ? sortedBookings : sortedBookings.filter((booking) => tabOf(booking, today) === tab)

  const totalSpent = sortedBookings
    .filter((booking) => tabOf(booking, today) !== 'cancelled')
    .reduce((sum, booking) => sum + Number(booking.totalAmount ?? 0), 0)

  async function cancel(booking: Booking) {
    setError('')
    setConfirmingId(null)
    setCancellingId(String(booking.id))
    try {
      const updated = await cancelBooking(booking.id)
      bookingsResource.mutate((current) =>
        current.map((item) => (item.id === booking.id ? { ...item, ...updated } : item)),
      )
      const title = propertiesById.get(String(booking.propertyId))?.title
      addNotification(title ? `Booking cancelled: ${title}.` : 'Booking cancelled.')
      showToast('Your booking has been cancelled.', 'success')
    } catch (requestError) {
      setError(
        requestError instanceof ApiError
          ? requestError.message
          : 'Unable to cancel this booking.',
      )
      void bookingsResource.reload()
    } finally {
      setCancellingId(null)
    }
  }

  const displayedError = error || bookingsResource.error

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
            <strong>{counts.upcoming}</strong>
            <span>Upcoming</span>
          </div>
          <div className="stat-card">
            <strong>{counts.past}</strong>
            <span>Completed stays</span>
          </div>
          <div className="stat-card">
            <strong>{formatMoney(totalSpent)}</strong>
            <span>Total booked</span>
          </div>
        </div>

        {displayedError && (
          <p className="error-message bookings-error" role="alert">
            {displayedError}{' '}
            {bookingsResource.error && (
              <button
                className="inline-button"
                type="button"
                onClick={() => void bookingsResource.reload()}
              >
                Try again
              </button>
            )}
          </p>
        )}

        {bookingsResource.isLoading ? (
          <div className="booking-list" aria-busy="true" aria-label="Loading bookings">
            {[0, 1, 2].map((item) => (
              <div className="booking-item skeleton-card" key={item} aria-hidden="true">
                <div className="booking-thumb skeleton-block" />
                <div className="booking-details">
                  <span className="skeleton-line medium" />
                  <span className="skeleton-line" />
                  <span className="skeleton-line short" />
                </div>
              </div>
            ))}
          </div>
        ) : bookingsResource.error ? null : sortedBookings.length === 0 ? (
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
          <>
            <div className="tab-row" role="tablist" aria-label="Filter bookings">
              {(Object.keys(tabLabels) as BookingTab[]).map((key) => (
                <button
                  className={tab === key ? 'category active' : 'category'}
                  type="button"
                  role="tab"
                  key={key}
                  aria-selected={tab === key}
                  onClick={() => setTab(key)}
                >
                  {tabLabels[key]} <span className="tab-count">{counts[key]}</span>
                </button>
              ))}
            </div>

            {visibleBookings.length === 0 ? (
              <p className="history-empty">
                No {tabLabels[tab].toLowerCase()} bookings.
              </p>
            ) : (
              <div className="booking-list" key={tab}>
                {visibleBookings.map((booking) => {
                  const property = propertiesById.get(String(booking.propertyId))
                  const bookingId = String(booking.id)
                  const group = tabOf(booking, today)
                  const canCancel = group === 'upcoming' && (booking.checkIn ?? '') >= today
                  const nights = booking.nights ?? 0
                  const guestCount = booking.guestCount ?? 1
                  const isOwnListing =
                    property?.ownerId !== undefined && String(property.ownerId) === String(user?.id)
                  const label =
                    group === 'past' && booking.status === 'CONFIRMED'
                      ? 'Completed'
                      : bookingStatusLabel(booking.status)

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
                            <h2>
                              {property?.title ??
                                (propertiesResource.isLoading
                                  ? 'Loading stay…'
                                  : 'Stay no longer published')}
                            </h2>
                            <p>{property?.address ?? 'Address unavailable'}</p>
                          </div>
                          <span className={`status-pill ${bookingStatusTone(booking.status)}`}>
                            {label}
                          </span>
                        </div>
                        <div className="booking-meta">
                          <span>
                            {formatDate(booking.checkIn)} → {formatDate(booking.checkOut)}
                          </span>
                          <span>
                            {nights} {nights === 1 ? 'night' : 'nights'} · {guestCount}{' '}
                            {guestCount === 1 ? 'guest' : 'guests'}
                          </span>
                          <span>{formatMoney(Number(booking.totalAmount ?? 0), booking.currency)}</span>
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
                          {property?.ownerId && !isOwnListing && (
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
                          {canCancel &&
                            (confirmingId === bookingId ? (
                              <span className="confirm-inline" role="group" aria-label="Confirm cancellation">
                                Cancel this booking?
                                <button
                                  className="ghost-button danger"
                                  type="button"
                                  onClick={() => cancel(booking)}
                                >
                                  Yes, cancel
                                </button>
                                <button
                                  className="ghost-button"
                                  type="button"
                                  onClick={() => setConfirmingId(null)}
                                >
                                  Keep it
                                </button>
                              </span>
                            ) : (
                              <button
                                className="ghost-button danger"
                                type="button"
                                disabled={cancellingId === bookingId}
                                onClick={() => setConfirmingId(bookingId)}
                              >
                                {cancellingId === bookingId ? 'Cancelling…' : 'Cancel booking'}
                              </button>
                            ))}
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </>
        )}
      </section>
    </AppShell>
  )
}

export default BookingsPage
