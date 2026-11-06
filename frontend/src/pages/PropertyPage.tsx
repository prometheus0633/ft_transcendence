import { useCallback, useEffect, useState } from 'react'
import AppShell, { type ShellSection } from '../components/AppShell'
import PropertyImage from '../components/PropertyImage'
import { ApiError } from '../api/client'
import { createBooking } from '../services/bookingService'
import { addNotification } from '../services/notificationService'
import { getProperty, type Property } from '../services/propertyService'
import type { AuthUser } from '../services/authService'
import {
  addDaysInput,
  coversRange,
  formatDate,
  formatMoney,
  getPricePerNight,
  getPropertyAvailability,
  getPropertyImages,
  nightsBetween,
  todayInputValue,
} from '../utils/property'
import '../App.css'

type PropertyPageProps = {
  propertyId: string
  user: AuthUser | null
  savedIds: string[]
  onToggleSaved: (propertyId: string | number) => void
  onMessageHost: (ownerId: string, propertyId: string) => void
  onNavigate: (section: ShellSection) => void
  onLogout: () => void
}

function PropertyPage({
  propertyId,
  user,
  savedIds,
  onToggleSaved,
  onMessageHost,
  onNavigate,
  onLogout,
}: PropertyPageProps) {
  const [property, setProperty] = useState<Property | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [selectedImage, setSelectedImage] = useState(0)
  const [checkIn, setCheckIn] = useState('')
  const [checkOut, setCheckOut] = useState('')
  const [guests, setGuests] = useState(1)
  const [isBooking, setIsBooking] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const today = todayInputValue()

  const applyProperty = useCallback(
    (stayed: Property) => {
      setProperty(stayed)
      setSelectedImage(0)

      // Start the booking form inside the first open availability window so
      // guests do not pick dates the service will reject.
      const ranges = getPropertyAvailability(stayed)
      const firstRange = ranges.find((range) => range.endDate > today)
      if (firstRange) {
        const start = firstRange.startDate > today ? firstRange.startDate : today
        setCheckIn(start)
        setCheckOut(
          addDaysInput(start, 1) <= firstRange.endDate
            ? addDaysInput(start, 1)
            : firstRange.endDate,
        )
      }
    },
    [today],
  )

  useEffect(() => {
    let isMounted = true

    getProperty(propertyId)
      .then((stayed) => {
        if (!isMounted) return
        applyProperty(stayed)
      })
      .catch((requestError) => {
        if (isMounted) {
          setLoadError(
            requestError instanceof ApiError && requestError.status === 404
              ? 'This stay is no longer published.'
              : 'Unable to load this stay right now.',
          )
        }
      })
      .finally(() => {
        if (isMounted) setIsLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [propertyId, applyProperty])

  const images = getPropertyImages(property)
  const availability = getPropertyAvailability(property)
  const price = property ? getPricePerNight(property) : 0
  const nights = nightsBetween(checkIn, checkOut)
  const total = price * nights
  const isSaved = property ? savedIds.includes(String(property.id)) : false
  const maxGuests = property?.maxGuests ?? 1
  const ownerId = property?.ownerId ? String(property.ownerId) : ''
  const canMessageHost = Boolean(ownerId) && ownerId !== String(user?.id ?? '')

  function showImage(index: number) {
    if (images.length === 0) return
    setSelectedImage((index + images.length) % images.length)
  }

  async function book() {
    if (!property) return
    setError('')
    setNotice('')

    if (!checkIn || !checkOut || nights < 1) {
      setError('Choose a check-in and check-out date with at least one night.')
      return
    }
    if (property.maxGuests && guests > property.maxGuests) {
      setError(`This stay sleeps up to ${property.maxGuests} guests.`)
      return
    }
    if (availability.length === 0) {
      setError('This host has not opened any dates for booking yet.')
      return
    }
    if (!coversRange(availability, checkIn, checkOut)) {
      setError('Those dates are outside the dates this host has opened for booking.')
      return
    }

    setIsBooking(true)
    try {
      await createBooking({
        propertyId: property.id,
        checkIn,
        checkOut,
        guestCount: guests,
        currency: property.currency ?? 'USD',
      })
      addNotification(`Booking requested for ${property.title}.`)
      setNotice(
        `Booking confirmed for ${property.title}, ${formatDate(checkIn)} – ${formatDate(checkOut)}.`,
      )
      // Re-read the listing so the calendar shows the dates just booked.
      getProperty(propertyId)
        .then(applyProperty)
        .catch(() => undefined)
    } catch (requestError) {
      setError(
        requestError instanceof ApiError
          ? requestError.message
          : 'Unable to create this booking. Please try again.',
      )
    } finally {
      setIsBooking(false)
    }
  }

  return (
    <AppShell
      active="explore"
      user={user}
      savedCount={savedIds.length}
      onNavigate={onNavigate}
      onLogout={onLogout}
    >
      <section className="property-page-content">
        <button className="property-back-button" type="button" onClick={() => onNavigate('explore')}>
          ← Back to stays
        </button>

        {isLoading ? (
          <p className="explore-intro property-loading">Loading stay…</p>
        ) : loadError || !property ? (
          <div className="empty-state property-loading">
            <h3>Stay unavailable</h3>
            <p>{loadError || 'This stay could not be found.'}</p>
            <button className="host-button empty-state-action" type="button" onClick={() => onNavigate('explore')}>
              Browse other stays
            </button>
          </div>
        ) : (
          <>
            <div className="property-hero">
              <PropertyImage
                src={images[selectedImage]}
                alt={
                  images.length > 0
                    ? `${property.title} photo ${selectedImage + 1}`
                    : property.title
                }
              />
              {images.length > 1 && (
                <>
                  <button
                    className="property-photo-arrow property-photo-previous"
                    type="button"
                    aria-label="Show previous property photo"
                    onClick={() => showImage(selectedImage - 1)}
                  >
                    ‹
                  </button>
                  <button
                    className="property-photo-arrow property-photo-next"
                    type="button"
                    aria-label="Show next property photo"
                    onClick={() => showImage(selectedImage + 1)}
                  >
                    ›
                  </button>
                  <span className="property-photo-counter" aria-live="polite">
                    {selectedImage + 1} / {images.length}
                  </span>
                </>
              )}
            </div>

            {images.length > 1 && (
              <div className="property-thumbnails" aria-label="Property photos">
                {images.map((image, index) => (
                  <button
                    className={index === selectedImage ? 'property-thumbnail active' : 'property-thumbnail'}
                    type="button"
                    key={`${image.slice(0, 24)}-${index}`}
                    aria-label={`Show photo ${index + 1}`}
                    onClick={() => setSelectedImage(index)}
                  >
                    <img src={image} alt="" />
                  </button>
                ))}
              </div>
            )}

            <div className="property-page-grid">
              <div>
                <p className="explore-eyebrow">{property.propertyType ?? 'Entire stay'}</p>
                <h1>{property.title}</h1>
                <p className="property-location">⌖ {property.address}</p>
                <p className="property-description">
                  {property.description || 'This host has not added a description yet.'}
                </p>
                <div className="property-features">
                  <span>★ Up to {maxGuests} {maxGuests === 1 ? 'guest' : 'guests'}</span>
                  <span>⌂ {property.propertyType ?? 'Entire stay'}</span>
                  <span>✓ Instant confirmation</span>
                </div>

                <section className="property-availability" aria-labelledby="stay-availability-title">
                  <h2 id="stay-availability-title">Available dates</h2>
                  {availability.length === 0 ? (
                    <p className="explore-intro">
                      This host has not opened any dates yet. Contact them before booking.
                    </p>
                  ) : (
                    <ul className="availability-range-list">
                      {availability.map((range) => (
                        <li key={`${range.startDate}-${range.endDate}`}>
                          {formatDate(range.startDate)} – {formatDate(range.endDate)}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              <aside className="property-booking-card">
                <strong>{formatMoney(price, property.currency)}</strong>
                <span>per night</span>

                <div className="property-date-fields">
                  <label>
                    Check in
                    <input
                      type="date"
                      min={today}
                      value={checkIn}
                      onChange={(event) => {
                        setCheckIn(event.target.value)
                        if (checkOut && checkOut <= event.target.value) {
                          setCheckOut(addDaysInput(event.target.value, 1))
                        }
                      }}
                    />
                  </label>
                  <label>
                    Check out
                    <input
                      type="date"
                      min={checkIn ? addDaysInput(checkIn, 1) : addDaysInput(today, 1)}
                      value={checkOut}
                      onChange={(event) => setCheckOut(event.target.value)}
                    />
                  </label>
                </div>

                <label className="property-guest-field">
                  Guests
                  <select
                    value={guests}
                    onChange={(event) => setGuests(Number(event.target.value))}
                  >
                    {Array.from({ length: Math.max(1, maxGuests) }, (_, index) => index + 1).map(
                      (count) => (
                        <option value={count} key={count}>
                          {count} {count === 1 ? 'guest' : 'guests'}
                        </option>
                      ),
                    )}
                  </select>
                </label>

                {nights > 0 && (
                  <p className="booking-total">
                    {formatMoney(price, property.currency)} × {nights}{' '}
                    {nights === 1 ? 'night' : 'nights'} = <strong>{formatMoney(total, property.currency)}</strong>
                  </p>
                )}

                <button
                  className="book-button property-rent-button"
                  type="button"
                  disabled={isBooking || availability.length === 0}
                  onClick={book}
                >
                  {isBooking ? 'Booking…' : 'Book this stay'}
                </button>
                <button
                  className={isSaved ? 'save-stay-button saved' : 'save-stay-button'}
                  type="button"
                  aria-pressed={isSaved}
                  onClick={() => onToggleSaved(property.id)}
                >
                  {isSaved ? '♥ Saved' : '♡ Save this stay'}
                </button>
                {canMessageHost && (
                  <button
                    className="ghost-button message-host-button"
                    type="button"
                    onClick={() => onMessageHost(ownerId, String(property.id))}
                  >
                    ✉ Message host
                  </button>
                )}

                {notice && (
                  <div className="property-notice" role="status">
                    <span>{notice}</span>
                    <button className="inline-button" type="button" onClick={() => onNavigate('bookings')}>
                      View my bookings
                    </button>
                  </div>
                )}
                {error && (
                  <p className="error-message" role="alert">
                    {error}
                  </p>
                )}
              </aside>
            </div>
          </>
        )}
      </section>
    </AppShell>
  )
}

export default PropertyPage
