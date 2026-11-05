import { useState } from 'react'
import { logout, type AuthUser } from '../services/authService'
import { ApiError } from '../api/client'
import { createBooking } from '../services/bookingService'
import NotificationBell from '../components/NotificationBell'
import { addNotification } from '../services/notificationService'
import '../App.css'

type Property = {
  id: string | number
  title: string
  category: string
  location: string
  price: string
  image: string
  images: string[]
  ownerUsername: string
  description?: string
}

type PropertyPageProps = {
  property: Property
  user: AuthUser | null
  onBack: () => void
  onLogout: () => void
}

const MINIMUM_STAY_DAYS = 3

function addDays(dateValue: string, days: number) {
  const date = new Date(`${dateValue}T00:00:00`)
  date.setDate(date.getDate() + days)
  return date.toISOString().split('T')[0]
}

function PropertyPage({ property, user, onBack, onLogout }: PropertyPageProps) {
  const [notice, setNotice] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [isBooking, setIsBooking] = useState(false)
  const [error, setError] = useState('')
  const displayName = user?.displayName ?? user?.username ?? user?.email ?? 'Your profile'
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')
  const today = new Date().toISOString().split('T')[0]
  const minimumEndDate = startDate ? addDays(startDate, MINIMUM_STAY_DAYS) : today
  const [selectedImageIndex, setSelectedImageIndex] = useState(0)
  const images = property.images.length > 0 ? property.images : [property.image]
  const selectedImage = images[selectedImageIndex] ?? images[0]

  function showPreviousImage() {
    setSelectedImageIndex((current) => (current - 1 + images.length) % images.length)
  }

  function showNextImage() {
    setSelectedImageIndex((current) => (current + 1) % images.length)
  }

  return (
    <div className="explore-page">
      <NotificationBell />
      <aside className="explore-sidebar">
        <button className="explore-logo host-logo-button" type="button" onClick={onBack}>
          <span className="explore-logo-mark">✦</span>
          <span>Rent Right</span>
        </button>
        <nav className="explore-nav" aria-label="Main navigation">
          <button className="nav-item nav-button" type="button" onClick={onBack}>
            <span>⌕</span> Explore
          </button>
          <a className="nav-item" href="#bookings">
            <span>▣</span> My bookings
          </a>
          <a className="nav-item" href="#saved">
            <span>♡</span> Saved
          </a>
        </nav>
        <div className="sidebar-bottom">
          <button className="profile-button" type="button" onClick={onBack}>
            <span className="avatar">{initials}</span>
            <span>
              <strong>{displayName}</strong>
              <small>Back to explore</small>
            </span>
          </button>
          <button className="logout-button" type="button" onClick={async () => {
            try {
              await logout()
            } finally {
              onLogout()
            }
          }}>
            <span aria-hidden="true">↪</span> Log out
          </button>
        </div>
      </aside>

      <main className="explore-main profile-main">
        <section className="property-page-content">
          <button className="property-back-button" type="button" onClick={onBack}>
            ← Back to apartments
          </button>
          <div className="property-hero">
            <img src={selectedImage} alt={`${property.title} photo ${selectedImageIndex + 1}`} />
            {images.length > 1 && (
              <>
                <button
                  className="property-photo-arrow property-photo-previous"
                  type="button"
                  aria-label="Show previous property photo"
                  onClick={showPreviousImage}
                >
                  ‹
                </button>
                <button
                  className="property-photo-arrow property-photo-next"
                  type="button"
                  aria-label="Show next property photo"
                  onClick={showNextImage}
                >
                  ›
                </button>
                <span className="property-photo-counter" aria-live="polite">
                  {selectedImageIndex + 1} / {images.length}
                </span>
              </>
            )}
          </div>
          <div className="property-page-grid">
            <div>
              <p className="explore-eyebrow">{property.category}</p>
              <h1>{property.title}</h1>
              <p className="property-location">⌖ {property.location}</p>
              <p className="property-owner">Hosted by <strong>@{property.ownerUsername}</strong></p>
              <p className="property-description">{property.description ?? 'A comfortable apartment prepared for a relaxing stay.'}</p>
              <div className="property-features">
                <span>★ Entire apartment</span>
                <span>⌂ Comfortable stay</span>
                <span>✓ Guest-ready</span>
              </div>
            </div>
            <aside className="property-booking-card">
              <strong>{property.price}</strong>
              <span>per night</span>
              <button
                className="book-button property-rent-button"
                type="button"
                disabled={isBooking}
                onClick={async () => {
                  setError('')
                  setNotice('')
                  if (!startDate || !endDate || endDate < minimumEndDate) {
                    setError(`Choose a stay of at least ${MINIMUM_STAY_DAYS} days.`)
                    return
                  }
                  setIsBooking(true)
                  try {
                    const nights = Math.round(
                      (new Date(`${endDate}T00:00:00`).getTime() -
                        new Date(`${startDate}T00:00:00`).getTime()) /
                        (1000 * 60 * 60 * 24),
                    )
                    await createBooking({
                      propertyId: property.id,
                      checkIn: startDate,
                      checkOut: endDate,
                      guestCount: 1,
                      totalAmount: Number(property.price.replace(/[^0-9.]/g, '')) * nights,
                      currency: 'USD',
                    })
                    addNotification(`Booking accepted for ${property.title}.`)
                    setNotice(`Booking accepted for ${property.title} from ${startDate} to ${endDate}.`)
                  } catch (requestError) {
                    setError(requestError instanceof ApiError ? requestError.message : 'Unable to create this booking.')
                  } finally {
                    setIsBooking(false)
                  }
                }}
              >
                {isBooking ? 'Booking…' : 'Rent now'}
              </button>
              <div className="property-date-fields">
                <label>
                  Start date
                  <input
                    type="date"
                    min={today}
                    value={startDate}
                    onChange={(event) => {
                      const value = event.target.value
                      setStartDate(value)
                      if (endDate && endDate < addDays(value, MINIMUM_STAY_DAYS)) {
                        setEndDate('')
                      }
                    }}
                  />
                </label>
                <label>
                  End date
                  <input
                    type="date"
                    min={minimumEndDate}
                    value={endDate}
                    onChange={(event) => setEndDate(event.target.value)}
                  />
                </label>
              </div>
              <button
                className="card-icon-button property-chat-button"
                type="button"
                onClick={() => setNotice(`Chat for ${property.title} will open here.`)}
              >
                ◌ Chat with host
              </button>
              {notice && <p className="property-notice" role="status">{notice}</p>}
              {error && <p className="error-message" role="alert">{error}</p>}
            </aside>
          </div>
        </section>
      </main>
    </div>
  )
}

export default PropertyPage
