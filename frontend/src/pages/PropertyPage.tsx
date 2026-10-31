import { useState } from 'react'
import { logout, type AuthUser } from '../services/authService'
import { ApiError } from '../api/client'
import { createBooking } from '../services/bookingService'
import '../App.css'

type Property = {
  id: string | number
  title: string
  category: string
  location: string
  price: string
  image: string
  ownerUsername: string
  description?: string
}

type PropertyPageProps = {
  property: Property
  user: AuthUser | null
  onBack: () => void
  onLogout: () => void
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

  return (
    <div className="explore-page">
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
            <img src={property.image} alt={property.title} />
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
                  if (!startDate || !endDate || endDate <= startDate) {
                    setError('Choose a start date and an end date after it.')
                    return
                  }
                  setIsBooking(true)
                  try {
                    await createBooking({ propertyId: property.id, date: startDate })
                    setNotice(`Booking created for ${property.title} from ${startDate} to ${endDate}.`)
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
                <label>Start date<input type="date" min={today} value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
                <label>End date<input type="date" min={startDate || today} value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label>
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
