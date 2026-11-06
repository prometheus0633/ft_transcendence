import { useEffect, useState } from 'react'
import { ApiError } from '../api/client'
import NotificationBell from '../components/NotificationBell'
import { logout, type AuthUser } from '../services/authService'
import { listBookings, type Booking } from '../services/bookingService'
import {
  addPropertyAvailability,
  listOwnedProperties,
  publishProperty,
  unpublishProperty,
  type Property,
} from '../services/propertyService'
import '../App.css'

type PropertyHostProfileProps = {
  user: AuthUser | null
  onBack: () => void
  onAddProperty: () => void
  onLogout: () => void
}

type AvailabilityRange = { startDate: string; endDate: string }

function getAvailability(property: Property): AvailabilityRange[] {
  return (property.availability ?? []).flatMap((entry) => {
    if (typeof entry === 'object' && entry !== null) {
      const value = entry as {
        startDate?: unknown
        endDate?: unknown
        availableFrom?: unknown
        availableTo?: unknown
      }
      const startDate = value.startDate ?? value.availableFrom
      const endDate = value.endDate ?? value.availableTo
      if (typeof startDate === 'string' && typeof endDate === 'string') {
        return [{ startDate, endDate }]
      }
    }
    return []
  })
}

function formatDate(value: string) {
  const date = new Date(`${value}T12:00:00`)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

function PropertyHostProfile({ user, onBack, onAddProperty, onLogout }: PropertyHostProfileProps) {
  const [properties, setProperties] = useState<Property[]>([])
  const [bookings, setBookings] = useState<Booking[]>([])
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | number | null>(null)
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const displayName = user?.displayName ?? user?.username ?? user?.email ?? 'Your profile'
  const initials = displayName.split(/\s+/).filter(Boolean).slice(0, 2)
    .map((part) => part[0].toUpperCase()).join('')

  useEffect(() => {
    let isMounted = true
    Promise.all([listOwnedProperties(), listBookings()])
      .then(([propertyList, bookingList]) => {
        if (!isMounted) return
        setProperties(propertyList)
        setBookings(bookingList)
        setSelectedPropertyId(propertyList[0]?.id ?? null)
      })
      .catch((requestError) => {
        if (isMounted) {
          setError(requestError instanceof ApiError ? requestError.message : 'Unable to load host data.')
        }
      })
      .finally(() => {
        if (isMounted) setIsLoading(false)
      })
    return () => { isMounted = false }
  }, [user?.id])

  const selectedProperty = properties.find((property) => property.id === selectedPropertyId)
  const selectedRanges = selectedProperty ? getAvailability(selectedProperty) : []
  const propertyBookings = bookings.filter((booking) => selectedProperty &&
    String(booking.propertyId) === String(selectedProperty.id))

  async function saveAvailability() {
    setMessage('')
    setError('')
    if (!selectedProperty || !startDate || !endDate || endDate < startDate) {
      setError('Choose a valid availability date range.')
      return
    }

    setIsSaving(true)
    try {
      const updatedProperty = await addPropertyAvailability(
        selectedProperty.id,
        startDate,
        endDate,
      )
      setProperties((current) => current.map((property) =>
        property.id === selectedProperty.id
          ? { ...property, ...updatedProperty }
          : property,
      ))
      setStartDate('')
      setEndDate('')
      setMessage('Property availability updated.')
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Unable to update availability.')
    } finally {
      setIsSaving(false)
    }
  }

  async function togglePublication(property: Property) {
    setError('')
    setMessage('')
    setIsSaving(true)
    try {
      const updatedProperty = property.status === 'PUBLISHED'
        ? await unpublishProperty(property.id)
        : await publishProperty(property.id)
      setProperties((current) => current.map((item) =>
        item.id === property.id ? { ...item, ...updatedProperty } : item,
      ))
      setMessage(updatedProperty.status === 'PUBLISHED'
        ? 'Property published and visible to clients.'
        : 'Property unpublished and hidden from clients.')
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Unable to update publication.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="explore-page">
      <NotificationBell />
      <aside className="explore-sidebar">
        <button className="explore-logo host-logo-button" type="button" onClick={onBack}>
          <span className="explore-logo-mark">✦</span><span>Rent Right</span>
        </button>
        <nav className="explore-nav" aria-label="Host navigation">
          <button className="nav-item active nav-button" type="button"><span>⌂</span> Host profile</button>
          <button className="nav-item nav-button" type="button" onClick={onBack}><span>⌕</span> Explore rentals</button>
        </nav>
        <div className="sidebar-bottom">
          <button className="profile-button" type="button" onClick={onBack}>
            <span className="avatar">{initials}</span>
            <span><strong>{displayName}</strong><small>Back to profile</small></span>
          </button>
          <button className="logout-button" type="button" onClick={async () => {
            try { await logout() } finally { onLogout() }
          }}><span aria-hidden="true">↪</span> Log out</button>
        </div>
      </aside>

      <main className="explore-main profile-main">
        <section className="profile-content host-content">
          <div className="profile-heading">
            <div>
              <p className="explore-eyebrow">HOST PROFILE</p>
              <h1>Manage your properties</h1>
              <p className="explore-intro">Review client reservations and publish available dates.</p>
            </div>
            <button className="host-button" type="button" onClick={onAddProperty}>Add property</button>
          </div>
          {isLoading && <p className="explore-intro">Loading host data…</p>}
          {!isLoading && properties.length === 0 && (
            <div className="history-card">
              <h2>No properties yet</h2>
              <p className="explore-intro">Add your first property to start hosting.</p>
              <button className="save-profile-button" type="button" onClick={onAddProperty}>Add a property</button>
            </div>
          )}
          {properties.length > 0 && selectedProperty && (
            <>
              <section className="history-card host-management-card" aria-labelledby="host-properties-title">
                <div className="history-heading"><h2 id="host-properties-title">Your properties</h2><span>{properties.length}</span></div>
                <div className="host-property-list">
                  {properties.map((property) => (
                    <button
                      className={property.id === selectedPropertyId ? 'host-property-item active' : 'host-property-item'}
                      type="button" key={property.id} onClick={() => setSelectedPropertyId(property.id)}
                    >
                      <strong>{property.title}</strong>
                      <small>{property.address} · {property.status ?? 'DRAFT'}</small>
                    </button>
                  ))}
                </div>
                <button
                  className="save-profile-button"
                  type="button"
                  onClick={() => togglePublication(selectedProperty)}
                  disabled={isSaving}
                >
                  {selectedProperty.status === 'PUBLISHED' ? 'Unpublish property' : 'Publish property'}
                </button>
              </section>
              <div className="host-management-grid">
                <section className="history-card" aria-labelledby="reservations-title">
                  <div className="history-heading"><h2 id="reservations-title">Client reservations</h2><span>{propertyBookings.length}</span></div>
                  {propertyBookings.length === 0 ? <p className="explore-intro">No reservations for this property yet.</p> : (
                    <div className="host-reservation-list">
                      {propertyBookings.map((booking) => (
                        <article className="host-reservation-item" key={booking.id}>
                          <strong>{booking.title ?? booking.propertyTitle ?? 'Client reservation'}</strong>
                          <span>{booking.date ?? booking.bookingDate ?? 'Date unavailable'}</span>
                          <small>Status: {booking.status}</small>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
                <section className="history-card" aria-labelledby="availability-title">
                  <h2 id="availability-title">Manage availability</h2>
                  <p className="explore-intro">Add date ranges when guests can book this property.</p>
                  <div className="availability-management-form">
                    <label>From<input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
                    <label>To<input type="date" min={startDate} value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label>
                    <button className="save-profile-button" type="button" onClick={saveAvailability} disabled={isSaving}>
                      {isSaving ? 'Saving…' : 'Add available dates'}
                    </button>
                  </div>
                  {selectedRanges.length > 0 && (
                    <ul className="availability-range-list">
                      {selectedRanges.map((range) => <li key={`${range.startDate}-${range.endDate}`}>{formatDate(range.startDate)} – {formatDate(range.endDate)}</li>)}
                    </ul>
                  )}
                </section>
              </div>
            </>
          )}
          {message && <p className="profile-message" role="status">{message}</p>}
          {error && <p className="error-message" role="alert">{error}</p>}
        </section>
      </main>
    </div>
  )
}

export default PropertyHostProfile