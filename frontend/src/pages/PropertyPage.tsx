import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import AppShell, { type ShellSection } from '../components/AppShell'
import PropertyImage from '../components/PropertyImage'
import { ApiError } from '../api/client'
import { useAutoRefresh, useLiveEvents } from '../hooks/useLiveResource'
import { useI18n } from '../i18n'
import { createBooking } from '../services/bookingService'
import { getProfiles } from '../services/chatService'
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
import Icon from '../components/Icon'
import PropertyReviews from '../components/PropertyReviews'
import { Stars } from '../components/Rating'
import { formatRating, toRating } from '../utils/rating'

const PropertyLocation = lazy(() => import('../components/PropertyLocation'))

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
  const { t } = useI18n()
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
      setLoadError(isGone ? t('property.unpublished') : t('property.loadFailed'))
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

  // Availability changes when someone else books: the server pushes
  // availability.changed for this stay, and the interval is a fallback.
  const refreshCalendar = () => {
    if (!isBooking && !isLoading) void reload(!hasChosenDatesRef.current && !notice)
  }
  useAutoRefresh(refreshCalendar, 30_000)
  useLiveEvents(
    ['availability.changed', 'property.'],
    refreshCalendar,
    (event) => String(event.data.propertyId ?? '') === String(propertyId),
  )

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
      setError(t('property.chooseDates'))
      return
    }
    if (checkIn < today) {
      setError(t('property.pastCheckIn'))
      return
    }
    if (availability.length === 0) {
      setError(t('property.noOpenDates'))
      return
    }
    if (!datesAreOpen) {
      setError(t('property.outsideDates'))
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
      const summary = t('property.summary', {
        title: property.title,
        from: formatDate(checkIn),
        to: formatDate(checkOut),
      })
      showToast(t('property.requestSentToast'), 'success')
      setNotice(t('property.requestSentNotice', { summary }))
      // Re-read the listing so the calendar shows the dates just booked.
      hasChosenDatesRef.current = false
      void reload(true)
    } catch (requestError) {
      setError(
        requestError instanceof ApiError ? requestError.message : t('property.bookingFailed'),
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
          {t('property.back')}
        </button>

        {isLoading ? (
          <div className="property-skeleton" aria-busy="true" aria-label={t('property.loadingAria')}>
            <div className="property-hero skeleton-block" />
            <span className="skeleton-line medium" />
            <span className="skeleton-line" />
            <span className="skeleton-line short" />
          </div>
        ) : loadError || !property ? (
          <div className="empty-state property-loading">
            <h3>{t('property.unavailableTitle')}</h3>
            <p>{loadError || t('property.notFound')}</p>
            <button
              className="host-button empty-state-action"
              type="button"
              onClick={() => onNavigate('explore')}
            >
              {t('property.browseOther')}
            </button>
          </div>
        ) : (
          <>
            <div
              className="property-hero"
              tabIndex={images.length > 1 ? 0 : undefined}
              role={images.length > 1 ? 'group' : undefined}
              aria-label={images.length > 1 ? t('property.galleryAria') : undefined}
              onKeyDown={(event) => {
                if (images.length < 2) return
                if (event.key === 'ArrowLeft') showImage(imageIndex - 1)
                if (event.key === 'ArrowRight') showImage(imageIndex + 1)
              }}
            >
              <PropertyImage
                key={imageIndex}
                src={images[imageIndex]}
                alt={
                  images.length > 0
                    ? t('property.photoAlt', { title: property.title, number: imageIndex + 1 })
                    : property.title
                }
              />
              {images.length > 1 && (
                <>
                  <button
                    className="property-photo-arrow property-photo-previous"
                    type="button"
                    aria-label={t('property.previousPhoto')}
                    onClick={() => showImage(imageIndex - 1)}
                  >
                    <Icon name="chevronLeft" size={20} />
                  </button>
                  <button
                    className="property-photo-arrow property-photo-next"
                    type="button"
                    aria-label={t('property.nextPhoto')}
                    onClick={() => showImage(imageIndex + 1)}
                  >
                    <Icon name="chevronRight" size={20} />
                  </button>
                  <span className="property-photo-counter" aria-live="polite">
                    {imageIndex + 1} / {images.length}
                  </span>
                </>
              )}
            </div>

            {images.length > 1 && (
              <div className="property-thumbnails" aria-label={t('property.photosAria')}>
                {images.map((image, index) => (
                  <button
                    className={
                      index === imageIndex ? 'property-thumbnail active' : 'property-thumbnail'
                    }
                    type="button"
                    key={`${image.slice(-24)}-${index}`}
                    aria-label={t('property.showPhoto', { number: index + 1 })}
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
                <p className="explore-eyebrow">{property.propertyType ?? t('card.entireStay')}</p>
                <h1>{property.title}</h1>
                <div className="property-subline">
                  <p className="property-location"><Icon name="pin" size={16} /> {property.address}</p>
                  {(() => {
                    const score = toRating(property.ratingAverage)
                    const reviewCount = Number(property.reviewCount ?? 0)
                    return score !== null && reviewCount > 0 ? (
                      <a className="property-rating-link" href="#reviews">
                        <Stars value={score} size={14} />
                        <strong>{formatRating(score)}</strong>
                        <span>{t('reviews.count', { count: reviewCount })}</span>
                      </a>
                    ) : null
                  })()}
                </div>
                {(hostName || isOwnListing) && (
                  <p className="property-owner">
                    {isOwnListing
                      ? t('property.youHost')
                      : t('property.hostedBy', { name: hostName })}
                  </p>
                )}
                <p className="property-description">
                  {property.description || t('property.noDescription')}
                </p>
                <div className="property-features">
                  <span><Icon name="users" size={16} /> {t('card.upTo', { count: maxGuests })}</span>
                  <span><Icon name="home" size={16} /> {property.propertyType ?? t('card.entireStay')}</span>
                  <span><Icon name="key" size={16} /> {t('property.instant')}</span>
                </div>

                <section className="property-availability" aria-labelledby="stay-availability-title">
                  <h2 id="stay-availability-title">{t('property.availableDates')}</h2>
                  {availability.length === 0 ? (
                    <p className="explore-intro">
                      {isOwnListing ? t('property.ownNoDates') : t('property.guestNoDates')}
                    </p>
                  ) : (
                    <ul className="availability-range-list">
                      {availability.map((range) => (
                        <li key={`${range.startDate}-${range.endDate}`}>
                          <button
                            className="availability-range-button"
                            type="button"
                            disabled={isOwnListing}
                            title={t('property.useDates')}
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

                <Suspense fallback={<div className="property-location-map" aria-busy="true" />}>
                  <PropertyLocation property={property} />
                </Suspense>

                <PropertyReviews
                  propertyId={String(property.id)}
                  userId={user?.id !== undefined ? String(user.id) : null}
                  isOwnListing={isOwnListing}
                />
              </div>

              <aside className="property-booking-card">
                <strong>{formatMoney(price, property.currency)}</strong>
                <span>{t('property.perNight')}</span>

                {isOwnListing ? (
                  <div className="own-listing-note">
                    <p>{t('property.ownListingNote')}</p>
                    <button
                      className="book-button property-rent-button"
                      type="button"
                      onClick={() => onNavigate('host')}
                    >
                      {t('property.manageHost')}
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="property-date-fields">
                      <label>
                        {t('explore.checkIn')}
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
                        {t('explore.checkOut')}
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
                      {t('property.guestsLabel')}
                      <select
                        value={guestCount}
                        onChange={(event) => setGuests(Number(event.target.value))}
                      >
                        {Array.from({ length: maxGuests }, (_, index) => index + 1).map((count) => (
                          <option value={count} key={count}>
                            {t('common.guests', { count })}
                          </option>
                        ))}
                      </select>
                    </label>

                    {nights > 0 && availability.length > 0 && (
                      <p
                        className={datesAreOpen ? 'date-status open' : 'date-status closed'}
                        role="status"
                      >
                        {datesAreOpen && <Icon name="check" size={15} />}
                        {datesAreOpen ? t('property.datesAvailable') : t('property.datesClosed')}
                      </p>
                    )}

                    {nights > 0 && (
                      <p className="booking-total" key={`${nights}-${price}`}>
                        {t('property.total', {
                          price: formatMoney(price, property.currency),
                          count: t('common.nights', { count: nights }),
                          total: formatMoney(total, property.currency),
                        })}
                      </p>
                    )}

                    <button
                      className="book-button property-rent-button"
                      type="button"
                      disabled={isBooking || availability.length === 0}
                      onClick={book}
                    >
                      {isBooking
                        ? t('property.booking')
                        : availability.length === 0
                          ? t('property.noDates')
                          : t('property.book')}
                    </button>
                    <button
                      className={isSaved ? 'save-stay-button saved' : 'save-stay-button'}
                      type="button"
                      aria-pressed={isSaved}
                      onClick={() => onToggleSaved(property.id)}
                    >
                      <Icon name="heart" size={16} fill={isSaved ? 'currentColor' : 'none'} />
                      {isSaved ? t('property.savedLabel') : t('property.saveStay')}
                    </button>
                    {ownerId && (
                      <button
                        className="ghost-button message-host-button"
                        type="button"
                        onClick={() => onMessageHost(ownerId, String(property.id))}
                      >
                        <Icon name="chat" size={16} /> {t('common.messageHost')}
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
                      {t('property.viewMyBookings')}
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
