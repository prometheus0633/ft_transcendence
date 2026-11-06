import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react'
import AppShell, { type ShellSection } from '../components/AppShell'
import PropertyImage from '../components/PropertyImage'
import { ApiError } from '../api/client'
import { listHostBookings, type Booking } from '../services/bookingService'
import type { AuthUser } from '../services/authService'
import {
  addPropertyAvailability,
  createProperty,
  deleteProperty,
  listOwnedProperties,
  publishProperty,
  unpublishProperty,
  type CreatePropertyInput,
  type Property,
} from '../services/propertyService'
import { fileToPropertyPhoto } from '../utils/image'
import {
  addDaysInput,
  formatDate,
  formatMoney,
  getPricePerNight,
  getPropertyAvailability,
  getPropertyCover,
  getPropertyImages,
  todayInputValue,
} from '../utils/property'
import '../App.css'

type HostDashboardProps = {
  user: AuthUser | null
  savedCount: number
  onMessageGuest: (guestId: string, propertyId: string) => void
  onNavigate: (section: ShellSection) => void
  onLogout: () => void
}

type HostView = 'properties' | 'new'
type PhotoDraft = { id: string; name: string; dataUrl: string }

const MAX_PHOTOS = 5

const emptyForm: CreatePropertyInput = {
  title: '',
  description: '',
  address: '',
  pricePerNight: 0,
  maxGuests: 1,
  images: [],
  availability: [],
}

function newDraftId() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`
}

function HostDashboard({
  user,
  savedCount,
  onMessageGuest,
  onNavigate,
  onLogout,
}: HostDashboardProps) {
  const [view, setView] = useState<HostView>('properties')
  const [properties, setProperties] = useState<Property[]>([])
  const [reservations, setReservations] = useState<Booking[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [isBusy, setIsBusy] = useState(false)

  const [availableFrom, setAvailableFrom] = useState('')
  const [availableTo, setAvailableTo] = useState('')

  const [form, setForm] = useState<CreatePropertyInput>(emptyForm)
  const [photos, setPhotos] = useState<PhotoDraft[]>([])
  const [photoError, setPhotoError] = useState('')
  const [isReadingPhotos, setIsReadingPhotos] = useState(false)
  const [publishOnSave, setPublishOnSave] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const today = todayInputValue()

  useEffect(() => {
    let isMounted = true

    Promise.all([listOwnedProperties(), listHostBookings()])
      .then(([list, bookings]) => {
        if (!isMounted) return
        setProperties(list)
        setReservations(bookings)
        setSelectedId(list[0] ? String(list[0].id) : null)
      })
      .catch((requestError) => {
        if (isMounted) {
          setLoadError(
            requestError instanceof ApiError
              ? requestError.message
              : 'Unable to load your properties right now.',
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

  const selectedProperty = properties.find((property) => String(property.id) === selectedId)
  const selectedImages = selectedProperty ? getPropertyImages(selectedProperty) : []
  const selectedRanges = selectedProperty ? getPropertyAvailability(selectedProperty) : []

  const reservationRows = useMemo(() => {
    const active = reservations
      .filter((booking) => booking.status !== 'CANCELLED' && (booking.checkOut ?? '') >= today)
      .sort((a, b) => String(a.checkIn ?? '').localeCompare(String(b.checkIn ?? '')))
    const past = reservations
      .filter((booking) => booking.status === 'CANCELLED' || (booking.checkOut ?? '') < today)
      .sort((a, b) => String(b.checkIn ?? '').localeCompare(String(a.checkIn ?? '')))
    return { upcoming: active, all: [...active, ...past] }
  }, [reservations, today])

  function updateField<K extends keyof CreatePropertyInput>(
    field: K,
    value: CreatePropertyInput[K],
  ) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function handlePhotos(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return

    if (photos.length + files.length > MAX_PHOTOS) {
      setPhotoError(`You can add up to ${MAX_PHOTOS} photos per property.`)
      return
    }

    setPhotoError('')
    setIsReadingPhotos(true)
    try {
      const drafts = await Promise.all(
        files.map(async (file) => ({
          id: newDraftId(),
          name: file.name,
          dataUrl: await fileToPropertyPhoto(file),
        })),
      )
      setPhotos((current) => [...current, ...drafts].slice(0, MAX_PHOTOS))
    } catch (photoReadError) {
      setPhotoError(
        photoReadError instanceof Error ? photoReadError.message : 'Unable to read those photos.',
      )
    } finally {
      setIsReadingPhotos(false)
    }
  }

  function removePhoto(id: string) {
    setPhotos((current) => current.filter((photo) => photo.id !== id))
  }

  function resetForm() {
    setForm(emptyForm)
    setPhotos([])
    setPhotoError('')
    setAvailableFrom('')
    setAvailableTo('')
    setPublishOnSave(true)
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')

    if (!form.title.trim() || !form.address.trim()) {
      setError('Add a title and an address for the property.')
      return
    }
    if (!/benguer+r?ir/i.test(form.address)) {
      setError('Properties are currently limited to Benguerir.')
      return
    }
    if (!form.description.trim()) {
      setError('Add a short description so guests know what to expect.')
      return
    }
    if (photos.length === 0) {
      setError('Add at least one photo — guests need to see the place.')
      return
    }
    if (!Number.isFinite(form.pricePerNight) || form.pricePerNight <= 0) {
      setError('Enter a nightly price greater than zero.')
      return
    }
    if (!Number.isInteger(form.maxGuests) || form.maxGuests < 1) {
      setError('Enter the maximum number of guests, at least one.')
      return
    }
    if (!availableFrom || !availableTo || availableTo <= availableFrom) {
      setError('Choose an availability period: the end date must be after the start date.')
      return
    }

    setIsSaving(true)
    try {
      const created = await createProperty({
        title: form.title.trim(),
        description: form.description.trim(),
        address: form.address.trim(),
        pricePerNight: Number(form.pricePerNight),
        maxGuests: Number(form.maxGuests),
        images: photos.map((photo) => photo.dataUrl),
        availability: [{ availableFrom, availableTo }],
      })
      const finalProperty = publishOnSave ? await publishProperty(created.id) : created

      setProperties((current) => [
        finalProperty,
        ...current.filter((item) => String(item.id) !== String(finalProperty.id)),
      ])
      setSelectedId(String(finalProperty.id))
      resetForm()
      setView('properties')
      setMessage(
        publishOnSave
          ? `${finalProperty.title} is published and now visible in Explore.`
          : `${finalProperty.title} is saved as a draft. Publish it when you are ready.`,
      )
    } catch (requestError) {
      setError(
        requestError instanceof ApiError
          ? requestError.message
          : 'Unable to save this property. Please try again.',
      )
    } finally {
      setIsSaving(false)
    }
  }

  async function togglePublication(property: Property) {
    setError('')
    setMessage('')
    setIsBusy(true)
    try {
      const updated =
        property.status === 'PUBLISHED'
          ? await unpublishProperty(property.id)
          : await publishProperty(property.id)
      setProperties((current) =>
        current.map((item) =>
          String(item.id) === String(updated.id) ? { ...item, ...updated } : item,
        ),
      )
      setMessage(
        updated.status === 'PUBLISHED'
          ? `${updated.title} is live in Explore.`
          : `${updated.title} is hidden from guests.`,
      )
    } catch (requestError) {
      setError(
        requestError instanceof ApiError
          ? requestError.message
          : 'Unable to change the publication status.',
      )
    } finally {
      setIsBusy(false)
    }
  }

  async function removeProperty(property: Property) {
    const confirmed = window.confirm(
      `Remove “${property.title}”? Existing bookings are kept but the stay leaves Explore.`,
    )
    if (!confirmed) return

    setError('')
    setMessage('')
    setIsBusy(true)
    try {
      await deleteProperty(property.id)
      setProperties((current) => current.filter((item) => String(item.id) !== String(property.id)))
      setReservations((current) =>
        current.filter((booking) => String(booking.propertyId) !== String(property.id)),
      )
      setSelectedId((current) => (current === String(property.id) ? null : current))
      setMessage(`${property.title} was removed from your listings.`)
    } catch (requestError) {
      setError(
        requestError instanceof ApiError ? requestError.message : 'Unable to remove this property.',
      )
    } finally {
      setIsBusy(false)
    }
  }

  async function saveAvailability() {
    if (!selectedProperty) return
    setError('')
    setMessage('')

    if (!availableFrom || !availableTo || availableTo <= availableFrom) {
      setError('Choose an availability range with an end date after the start date.')
      return
    }

    setIsBusy(true)
    try {
      const updated = await addPropertyAvailability(selectedProperty.id, availableFrom, availableTo)
      setProperties((current) =>
        current.map((item) =>
          String(item.id) === String(updated.id) ? { ...item, ...updated } : item,
        ),
      )
      setAvailableFrom('')
      setAvailableTo('')
      setMessage('Availability updated.')
    } catch (requestError) {
      setError(
        requestError instanceof ApiError ? requestError.message : 'Unable to update availability.',
      )
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <AppShell
      active="host"
      user={user}
      savedCount={savedCount}
      onNavigate={onNavigate}
      onLogout={onLogout}
    >
      <section className="profile-content host-content">
        <div className="profile-heading">
          <div>
            <p className="explore-eyebrow">HOST DASHBOARD</p>
            <h1>{view === 'new' ? 'Add a property' : 'Your properties'}</h1>
            <p className="explore-intro">
              {view === 'new'
                ? 'Photos, nightly price and the dates guests can book — everything in one place.'
                : 'Manage what guests see, what they pay and when they can stay.'}
            </p>
          </div>
          {view === 'new' ? (
            <button className="host-button secondary-button" type="button" onClick={() => setView('properties')}>
              Back to properties
            </button>
          ) : (
            <button className="host-button" type="button" onClick={() => setView('new')}>
              Add property
            </button>
          )}
        </div>

        {message && <p className="profile-message" role="status">{message}</p>}
        {error && <p className="error-message host-error" role="alert">{error}</p>}

        {view === 'new' ? (
          <form className="property-form" onSubmit={handleCreate}>
            <div className="property-form-grid">
              <label>
                Property title
                <input
                  value={form.title}
                  onChange={(event) => updateField('title', event.target.value)}
                  maxLength={200}
                  placeholder="Sunny apartment with a terrace"
                  required
                />
              </label>
              <label>
                Address in Benguerir
                <input
                  value={form.address}
                  onChange={(event) => updateField('address', event.target.value)}
                  maxLength={200}
                  placeholder="12 Avenue Mohammed VI, Benguerir"
                  required
                />
              </label>
              <label>
                Price per night
                <div className="number-input">
                  <span>MAD</span>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={form.pricePerNight || ''}
                    onChange={(event) => updateField('pricePerNight', Number(event.target.value))}
                    required
                  />
                </div>
              </label>
              <label>
                Maximum guests
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={form.maxGuests || ''}
                  onChange={(event) => updateField('maxGuests', Number(event.target.value))}
                  required
                />
              </label>
            </div>

            <label>
              Description
              <textarea
                value={form.description}
                onChange={(event) => updateField('description', event.target.value)}
                placeholder="Describe the rooms, the view and anything guests should know."
                rows={5}
                required
              />
            </label>

            <div className="photo-upload">
              <label htmlFor="property-photos">Property photos</label>
              <span className="photo-help">
                Add 1 to {MAX_PHOTOS} photos. They are resized and compressed automatically before
                upload, so phone photos work too.
              </span>
              <input
                id="property-photos"
                type="file"
                accept="image/*"
                multiple
                onChange={handlePhotos}
                disabled={isReadingPhotos || photos.length >= MAX_PHOTOS}
              />
              {isReadingPhotos && <span className="photo-selection">Preparing photos…</span>}
              {photoError && <p className="error-message" role="alert">{photoError}</p>}
              {photos.length > 0 && (
                <div className="photo-previews">
                  {photos.map((photo, index) => (
                    <figure className="photo-preview" key={photo.id}>
                      <img src={photo.dataUrl} alt={photo.name} />
                      {index === 0 && <figcaption>Cover</figcaption>}
                      <button
                        className="photo-preview-remove"
                        type="button"
                        aria-label={`Remove ${photo.name}`}
                        onClick={() => removePhoto(photo.id)}
                      >
                        ×
                      </button>
                    </figure>
                  ))}
                </div>
              )}
            </div>

            <div className="property-form-grid">
              <label>
                Available from
                <input
                  type="date"
                  value={availableFrom}
                  min={today}
                  onChange={(event) => setAvailableFrom(event.target.value)}
                  required
                />
              </label>
              <label>
                Available until
                <input
                  type="date"
                  value={availableTo}
                  min={availableFrom || addDaysInput(today, 1)}
                  onChange={(event) => setAvailableTo(event.target.value)}
                  required
                />
              </label>
            </div>

            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={publishOnSave}
                onChange={(event) => setPublishOnSave(event.target.checked)}
              />
              Publish immediately so guests can find it in Explore
            </label>

            <button className="save-profile-button property-submit" type="submit" disabled={isSaving}>
              {isSaving ? 'Saving property…' : publishOnSave ? 'Save and publish' : 'Save draft'}
            </button>
          </form>
        ) : isLoading ? (
          <p className="history-empty">Loading your properties…</p>
        ) : loadError ? (
          <p className="error-message host-error" role="alert">{loadError}</p>
        ) : properties.length === 0 ? (
          <div className="empty-state saved-empty">
            <span aria-hidden="true">⌂</span>
            <h3>No properties yet</h3>
            <p>Add your first stay and it can be live in Explore within a minute.</p>
            <button className="host-button empty-state-action" type="button" onClick={() => setView('new')}>
              Add your first property
            </button>
          </div>
        ) : (
          <>
          <div className="host-layout">
            <div className="host-property-list" aria-label="Your properties">
              {properties.map((property) => {
                const isSelected = String(property.id) === selectedId
                const isPublished = property.status === 'PUBLISHED'
                return (
                  <button
                    className={isSelected ? 'host-property-item active' : 'host-property-item'}
                    type="button"
                    key={property.id}
                    aria-pressed={isSelected}
                    onClick={() => setSelectedId(String(property.id))}
                  >
                    <span className="host-property-thumb">
                      <PropertyImage src={getPropertyCover(property)} alt={property.title} />
                    </span>
                    <span className="host-property-copy">
                      <strong>{property.title}</strong>
                      <small>{property.address}</small>
                      <span className={isPublished ? 'status-pill published' : 'status-pill draft'}>
                        {isPublished ? 'Published' : 'Draft'}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>

            {selectedProperty ? (
              <div className="host-property-panel">
                <div className="host-property-gallery">
                  {selectedImages.length > 0 ? (
                    selectedImages.map((image, index) => (
                      <figure key={`${image.slice(0, 24)}-${index}`}>
                        <img src={image} alt={`${selectedProperty.title} photo ${index + 1}`} />
                      </figure>
                    ))
                  ) : (
                    <div className="host-property-gallery-empty">
                      <PropertyImage alt={selectedProperty.title} />
                      <p>This listing has no photos yet. Guests see a placeholder.</p>
                    </div>
                  )}
                </div>

                <div className="host-property-header">
                  <div>
                    <h2>{selectedProperty.title}</h2>
                    <p>⌖ {selectedProperty.address}</p>
                  </div>
                  <span
                    className={
                      selectedProperty.status === 'PUBLISHED'
                        ? 'status-pill published'
                        : 'status-pill draft'
                    }
                  >
                    {selectedProperty.status === 'PUBLISHED' ? 'Published' : 'Draft'}
                  </span>
                </div>

                <div className="host-property-facts">
                  <span>
                    <strong>{formatMoney(getPricePerNight(selectedProperty), selectedProperty.currency)}</strong>
                    / night
                  </span>
                  <span>
                    <strong>{selectedProperty.maxGuests}</strong> guests
                  </span>
                  <span>
                    <strong>{selectedImages.length}</strong>{' '}
                    {selectedImages.length === 1 ? 'photo' : 'photos'}
                  </span>
                </div>

                <div className="host-property-actions">
                  <button
                    className="host-button"
                    type="button"
                    disabled={isBusy}
                    onClick={() => togglePublication(selectedProperty)}
                  >
                    {selectedProperty.status === 'PUBLISHED' ? 'Unpublish' : 'Publish now'}
                  </button>
                  <button
                    className="ghost-button danger"
                    type="button"
                    disabled={isBusy}
                    onClick={() => removeProperty(selectedProperty)}
                  >
                    Remove listing
                  </button>
                </div>

                <section className="host-availability" aria-labelledby="host-availability-title">
                  <h3 id="host-availability-title">Available dates</h3>
                  {selectedRanges.length === 0 ? (
                    <p className="explore-intro">
                      No dates are open yet. Guests cannot book until you add a range.
                    </p>
                  ) : (
                    <ul className="availability-range-list">
                      {selectedRanges.map((range) => (
                        <li key={`${range.startDate}-${range.endDate}`}>
                          {formatDate(range.startDate)} – {formatDate(range.endDate)}
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="availability-management-form">
                    <label>
                      From
                      <input
                        type="date"
                        value={availableFrom}
                        min={today}
                        onChange={(event) => setAvailableFrom(event.target.value)}
                      />
                    </label>
                    <label>
                      To
                      <input
                        type="date"
                        value={availableTo}
                        min={availableFrom || addDaysInput(today, 1)}
                        onChange={(event) => setAvailableTo(event.target.value)}
                      />
                    </label>
                    <button
                      className="save-profile-button"
                      type="button"
                      onClick={saveAvailability}
                      disabled={isBusy}
                    >
                      {isBusy ? 'Saving…' : 'Add available dates'}
                    </button>
                  </div>
                </section>
              </div>
            ) : (
              <div className="host-property-panel host-property-panel-empty">
                <p>Select a property to manage its photos, dates and publication.</p>
              </div>
            )}
          </div>

          <section className="host-reservations" aria-labelledby="host-reservations-title">
            <div className="host-reservations-heading">
              <div>
                <h3 id="host-reservations-title">Incoming reservations</h3>
                <p className="explore-intro">
                  Every stay guests booked across your listings, earliest first.
                </p>
              </div>
              <span className="reservation-count">
                {reservationRows.upcoming.length} upcoming
              </span>
            </div>

            {reservations.length === 0 ? (
              <p className="history-empty">
                No reservations yet. When a guest books one of your listings it shows up here.
              </p>
            ) : (
              <ul className="host-reservation-list">
                {reservationRows.all.map((booking) => {
                  const property = properties.find(
                    (item) => String(item.id) === String(booking.propertyId),
                  )
                  const isCancelled = booking.status === 'CANCELLED'
                  const nights = booking.nights ?? 0
                  const guests = booking.guestCount ?? 1
                  const label =
                    booking.status === 'CANCELLED'
                      ? 'Cancelled'
                      : booking.status === 'PENDING_PAYMENT'
                        ? 'Pending payment'
                        : 'Confirmed'

                  return (
                    <li
                      className={isCancelled ? 'host-reservation cancelled' : 'host-reservation'}
                      key={booking.id}
                    >
                      <span className="host-reservation-thumb">
                        <PropertyImage
                          src={property ? getPropertyCover(property) : ''}
                          alt={property?.title ?? 'Listing'}
                        />
                      </span>
                      <div className="host-reservation-body">
                        <div className="host-reservation-top">
                          <strong>{property?.title ?? 'Removed listing'}</strong>
                          <span
                            className={
                              isCancelled ? 'status-pill cancelled' : 'status-pill published'
                            }
                          >
                            {label}
                          </span>
                        </div>
                        <div className="host-reservation-meta">
                          <span>
                            {formatDate(booking.checkIn)} → {formatDate(booking.checkOut)}
                          </span>
                          <span>
                            {nights} {nights === 1 ? 'night' : 'nights'} · {guests}{' '}
                            {guests === 1 ? 'guest' : 'guests'}
                          </span>
                          <span>
                            {formatMoney(
                              Number(booking.totalAmount ?? 0),
                              'MAD',
                            )}
                          </span>
                        </div>
                        {!isCancelled && booking.guestId && (
                          <button
                            className="ghost-button host-reservation-message"
                            type="button"
                            onClick={() =>
                              onMessageGuest(String(booking.guestId), String(booking.propertyId ?? ''))
                            }
                          >
                            ✉ Message guest
                          </button>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
          </>
        )}
      </section>
    </AppShell>
  )
}

export default HostDashboard
