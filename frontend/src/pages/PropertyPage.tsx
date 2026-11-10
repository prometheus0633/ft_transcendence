import { useEffect, useRef, useState } from 'react'
import AppShell, { type ShellSection } from '../components/AppShell'
import PropertyImage from '../components/PropertyImage'
import { ApiError } from '../api/client'
import { useAutoRefresh } from '../hooks/useLiveResource'
import { createBooking } from '../services/bookingService'
import { getProfiles } from '../services/chatService'
import { addNotification } from '../services/notificationService'
import { getProperty, type Property } from '../services/propertyService'
import type { AuthUser } from '../services/authService'
import { showToast } from '../services/toastService'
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
  onBack: () => void
  onNavigate: (section: ShellSection) => void
  onLogout: () => void
}

function PropertyPage({
  propertyId,
  user,
  savedIds,
  onToggleSaved,
  onMessageHost,
  onBack,
  onNavigate,
  onLogout,
}: PropertyPageProps) {
  const [property, setProperty] = useState<Property | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [hostName, setHostName] = useState('')
  const [selectedImage, setSelectedImage] = useState(0)
  const [checkIn, setCheckIn] = useState('')
  const [checkOut, setCheckOut] = useState('')
  const [guests, setGuests] = useState(1)
  const [isBooking, setIsBooking] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const isMountedRef = useRef(false)
  const hasChosenDatesRef = useRef(false)
  const today = todayInputValue()

  // `preselectDates` starts the form inside the first open window so guests do
  // not begin with dates the service would reject. Background refreshes leave
  // whatever the guest has picked alone.
  function applyStay(stay: Property, preselectDates: boolean) {
    setProperty(stay)
    setLoadError('')
    setIsLoading(false)
    if (!preselectDates) return

    const now = todayInputValue()
    const firstRange = getPropertyAvailability(stay).find((range) => range.endDate > now)
    if (firstRange) {
      const start = firstRange.startDate > now ? firstRange.startDate : now
      setCheckIn(start)
      setCheckOut(addDaysInput(start, 1))
    } else {
      setCheckIn('')
      setCheckOut('')
    }
  }

  function applyFailure(requestError: unknown, isFirstLoad: boolean) {
    const isGone = requestError instanceof ApiError && requestError.status === 404
    // A background refresh that fails keeps the stay on screen, unless the
    // host unpublished it in the meantime.
    if (isFirstLoad || isGone) {
      setProperty(null)
      setLoadError(
        isGone ? 'This stay is no longer published.' : 'Unable to load this stay right now.',
      )
    }
    setIsLoading(false)
  }

  function reload(preselectDates: boolean) {
    return getProperty(propertyId)
      .then((stay) => {
        if (isMountedRef.current) applyStay(stay, preselectDates)
      })
      .catch((requestError) => {
        if (isMountedRef.current) applyFailure(requestError, false)
      })
  }

  const applyStayRef = useRef(applyStay)
  const applyFailureRef = useRef(applyFailure)
  useEffect(() => {
    applyStayRef.current = applyStay
    applyFailureRef.current = applyFailure
  })

  useEffect(() => {
    isMountedRef.current = true
    getProperty(propertyId)
      .then((stay) => {
        if (isMountedRef.current) applyStayRef.current(stay, true)
      })
      .catch((requestError) => {
        if (isMountedRef.current) applyFailureRef.current(requestError, true)
      })
    return () => {
      isMountedRef.current = false
    }
  }, [propertyId])

  // Availability changes when someone else books; keep the calendar current.
  useAutoRefresh(() => {
    if (!isBooking && !isLoading) void reload(!hasChosenDatesRef.current && !notice)
  }, 30_000)

  const images = getPropertyImages(property)
  const imageIndex = images.length > 0 ? Math.min(selectedImage, images.length - 1) : 0
  const availability = getPropertyAvailability(property).filter((range) => range.endDate > today)
  const price = property ? getPricePerNight(property) : 0
  const nights = nightsBetween(checkIn, checkOut)
  const total = price * nights
  const isSaved = property ? savedIds.includes(String(property.id)) : false
  const maxGuests = Math.max(1, property?.maxGuests ?? 1)
  const guestCount = Math.min(guests, maxGuests)
  const ownerId = property?.ownerId ? String(property.ownerId) : ''
  const isOwnListing = Boolean(ownerId) && ownerId === String(user?.id ?? '')
  const datesAreOpen = nights > 0 && coversRange(availability, checkIn, checkOut)

  useEffect(() => {
    if (!ownerId || isOwnListing) return
    let isActive = true

    getProfiles([ownerId])
      .then(([profile]) => {
        if (isActive) setHostName(profile?.displayName?.trim() ?? '')
      })
      .catch(() => undefined)

    return () => {
      isActive = false
    }
  }, [ownerId, isOwnListing])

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
    if (checkIn < today) {
      setError('Check-in cannot be in the past.')
      return
    }
    if (availability.length === 0) {
      setError('This host has not opened any dates for booking yet.')
      return
    }
    if (!datesAreOpen) {
      setError('Those dates are outside the dates this host has opened for booking.')
      return
    }

    setIsBooking(true)
    try {
      await createBooking({
        propertyId: property.id,
        checkIn,
        checkOut,
        guestCount,
        currency: 'MAD',
      })
      const summary = `${property.title}, ${formatDate(checkIn)} – ${formatDate(checkOut)}`
      addNotification(`Booking confirmed: ${summary}.`)
      showToast('Booking confirmed!', 'success')
      setNotice(`Booking confirmed for ${summary}.`)
      // Re-read the listing so the calendar shows the dates just booked.
      hasChosenDatesRef.current = false
      void reload(true)
    } catch (requestError) {
      setError(
        requestError instanceof ApiError
          ? requestError.message
          : 'Unable to create this booking. Please try again.',
      )
      // The dates may have just been taken; refresh what is still open.
      void reload(false)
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
        <button className="property-back-button" type="button" onClick={onBack}>
          ← Back
        </button>

        {isLoading ? (
          <div className="property-skeleton" aria-busy="true" aria-label="Loading stay">
            <div className="property-hero skeleton-block" />
            <span className="skeleton-line medium" />
            <span className="skeleton-line" />
            <span className="skeleton-line short" />
          </div>
        ) : loadError || !property ? (
          <div className="empty-state property-loading">
            <h3>Stay unavailable</h3>
            <p>{loadError || 'This stay could not be found.'}</p>
            <button
              className="host-button empty-state-action"
              type="button"
              onClick={() => onNavigate('explore')}
            >
              Browse other stays
            </button>
          </div>
        ) : (
          <>
            <div
              className="property-hero"
              tabIndex={images.length > 1 ? 0 : undefined}
              role={images.length > 1 ? 'group' : undefined}
              aria-label={images.length > 1 ? 'Property photos, use arrow keys to browse' : undefined}
              onKeyDown={(event) => {
                if (images.length < 2) return
                if (event.key === 'ArrowLeft') showImage(imageIndex - 1)
                if (event.key === 'ArrowRight') showImage(imageIndex + 1)
              }}
            >
              <PropertyImage
                key={imageIndex}
                src={images[imageIndex]}
                alt={images.length > 0 ? `${property.title} photo ${imageIndex + 1}` : property.title}
              />
              {images.length > 1 && (
                <>
                  <button
                    className="property-photo-arrow property-photo-previous"
                    type="button"
                    aria-label="Show previous property photo"
                    onClick={() => showImage(imageIndex - 1)}
                  >
                    ‹
                  </button>
                  <button
                    className="property-photo-arrow property-photo-next"
                    type="button"
                    aria-label="Show next property photo"
                    onClick={() => showImage(imageIndex + 1)}
                  >
                    ›
                  </button>
                  <span className="property-photo-counter" aria-live="polite">
                    {imageIndex + 1} / {images.length}
                  </span>
                </>
              )}
            </div>

            {images.length > 1 && (
              <div className="property-thumbnails" aria-label="Property photos">
                {images.map((image, index) => (
                  <button
                    className={
                      index === imageIndex ? 'property-thumbnail active' : 'property-thumbnail'
                    }
                    type="button"
                    key={`${image.slice(-24)}-${index}`}
                    aria-label={`Show photo ${index + 1}`}
                    aria-current={index === imageIndex ? 'true' : undefined}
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
                {(hostName || isOwnListing) && (
                  <p className="property-owner">
                    {isOwnListing ? 'You host this stay' : `Hosted by ${hostName}`}
                  </p>
                )}
                <p className="property-description">
                  {property.description || 'This host has not added a description yet.'}
                </p>
                <div className="property-features">
                  <span>
                    ★ Up to {maxGuests} {maxGuests === 1 ? 'guest' : 'guests'}
                  </span>
                  <span>⌂ {property.propertyType ?? 'Entire stay'}</span>
                  <span>✓ Instant confirmation</span>
                </div>

                <section className="property-availability" aria-labelledby="stay-availability-title">
                  <h2 id="stay-availability-title">Available dates</h2>
                  {availability.length === 0 ? (
                    <p className="explore-intro">
                      {isOwnListing
                        ? 'No dates are open. Add a range from your host dashboard.'
                        : 'This host has no open dates right now. Message them to ask about availability.'}
                    </p>
                  ) : (
                    <ul className="availability-range-list">
                      {availability.map((range) => (
                        <li key={`${range.startDate}-${range.endDate}`}>
                          <button
                            className="availability-range-button"
                            type="button"
                            disabled={isOwnListing}
                            title="Use these dates"
                            onClick={() => {
                              const start = range.startDate > today ? range.startDate : today
                              hasChosenDatesRef.current = true
                              setCheckIn(start)
                              setCheckOut(addDaysInput(start, 1))
                              setError('')
                            }}
                          >
                            {formatDate(range.startDate)} – {formatDate(range.endDate)}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              <aside className="property-booking-card">
                <strong>{formatMoney(price, property.currency)}</strong>
                <span>per night</span>

                {isOwnListing ? (
                  <div className="own-listing-note">
                    <p>
                      This is your listing, so it cannot be booked from your account. Guests see
                      this page exactly as it appears here.
                    </p>
                    <button
                      className="book-button property-rent-button"
                      type="button"
                      onClick={() => onNavigate('host')}
                    >
                      Manage in host dashboard
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="property-date-fields">
                      <label>
                        Check in
                        <input
                          type="date"
                          min={today}
                          value={checkIn}
                          onChange={(event) => {
                            hasChosenDatesRef.current = true
                            setCheckIn(event.target.value)
                            setError('')
                            if (event.target.value && (!checkOut || checkOut <= event.target.value)) {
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
                          onChange={(event) => {
                            hasChosenDatesRef.current = true
                            setCheckOut(event.target.value)
                            setError('')
                          }}
                        />
                      </label>
                    </div>

                    <label className="property-guest-field">
                      Guests
                      <select
                        value={guestCount}
                        onChange={(event) => setGuests(Number(event.target.value))}
                      >
                        {Array.from({ length: maxGuests }, (_, index) => index + 1).map((count) => (
                          <option value={count} key={count}>
                            {count} {count === 1 ? 'guest' : 'guests'}
                          </option>
                        ))}
                      </select>
                    </label>

                    {nights > 0 && availability.length > 0 && (
                      <p
                        className={datesAreOpen ? 'date-status open' : 'date-status closed'}
                        role="status"
                      >
                        {datesAreOpen
                          ? '✓ These dates are available'
                          : '✕ These dates are not open — pick a range from the list'}
                      </p>
                    )}

                    {nights > 0 && (
                      <p className="booking-total" key={`${nights}-${price}`}>
                        {formatMoney(price, property.currency)} × {nights}{' '}
                        {nights === 1 ? 'night' : 'nights'} ={' '}
                        <strong>{formatMoney(total, property.currency)}</strong>
                      </p>
                    )}

                    <button
                      className="book-button property-rent-button"
                      type="button"
                      disabled={isBooking || availability.length === 0}
                      onClick={book}
                    >
                      {isBooking
                        ? 'Booking…'
                        : availability.length === 0
                          ? 'No dates available'
                          : 'Book this stay'}
                    </button>
                    <button
                      className={isSaved ? 'save-stay-button saved' : 'save-stay-button'}
                      type="button"
                      aria-pressed={isSaved}
                      onClick={() => onToggleSaved(property.id)}
                    >
                      {isSaved ? '♥ Saved' : '♡ Save this stay'}
                    </button>
                    {ownerId && (
                      <button
                        className="ghost-button message-host-button"
                        type="button"
                        onClick={() => onMessageHost(ownerId, String(property.id))}
                      >
                        ✉ Message host
                      </button>
                    )}
                  </>
                )}

                {notice && (
                  <div className="property-notice" role="status">
                    <span>{notice}</span>
                    <button
                      className="inline-button"
                      type="button"
                      onClick={() => onNavigate('bookings')}
                    >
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
