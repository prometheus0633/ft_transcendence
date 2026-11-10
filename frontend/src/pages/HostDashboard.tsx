import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import AppShell, { type ShellSection } from '../components/AppShell'
import PropertyImage from '../components/PropertyImage'
import { ApiError } from '../api/client'
import { useLiveResource } from '../hooks/useLiveResource'
import {
  bookingStatusLabel,
  bookingStatusTone,
  listHostBookings,
} from '../services/bookingService'
import type { AuthUser } from '../services/authService'
import { addNotification } from '../services/notificationService'
import {
  addPropertyAvailability,
  addPropertyImage,
  createProperty,
  deleteProperty,
  listOwnedProperties,
  publishProperty,
  removePropertyImage,
  unpublishProperty,
  updateProperty,
  type CreatePropertyInput,
  type Property,
} from '../services/propertyService'
import { showToast } from '../services/toastService'
import { fileToPropertyPhoto } from '../utils/image'
import {
  addDaysInput,
  formatDate,
  formatMoney,
  getPricePerNight,
  getPropertyAvailability,
  getPropertyCover,
  getPropertyPhotos,
  todayInputValue,
} from '../utils/property'
import '../App.css'

type HostDashboardProps = {
  user: AuthUser | null
  savedCount: number
  onOpenProperty: (propertyId: string) => void
  onMessageGuest: (guestId: string, propertyId: string) => void
  onNavigate: (section: ShellSection) => void
  onLogout: () => void
}

type HostView = 'properties' | 'new'
type PhotoDraft = { id: string; name: string; dataUrl: string }
type DetailsForm = Pick<
  CreatePropertyInput,
  'title' | 'description' | 'address' | 'pricePerNight' | 'maxGuests'
>

const MAX_PHOTOS = 5
const BENGUERIR_PATTERN = /benguer+r?ir/i

const emptyDetails: DetailsForm = {
  title: '',
  description: '',
  address: '',
  pricePerNight: 0,
  maxGuests: 1,
}

function newDraftId() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`
}

function messageOf(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback
}

/** Shared checks for the create and edit forms; returns the first problem. */
function validateDetails(details: DetailsForm) {
  if (!details.title.trim() || !details.address.trim()) {
    return 'Add a title and an address for the property.'
  }
  if (!BENGUERIR_PATTERN.test(details.address)) {
    return 'Properties are currently limited to Benguerir — include it in the address.'
  }
  if (!details.description.trim()) {
    return 'Add a short description so guests know what to expect.'
  }
  if (!Number.isFinite(details.pricePerNight) || details.pricePerNight <= 0) {
    return 'Enter a nightly price greater than zero.'
  }
  if (!Number.isInteger(details.maxGuests) || details.maxGuests < 1) {
    return 'Enter the maximum number of guests, at least one.'
  }
  return ''
}

function HostDashboard({
  user,
  savedCount,
  onOpenProperty,
  onMessageGuest,
  onNavigate,
  onLogout,
}: HostDashboardProps) {
  const propertiesResource = useLiveResource(listOwnedProperties, {
    intervalMs: 60_000,
    fallbackError: 'Unable to load your properties right now.',
  })
  // Reservations refresh often so a new booking shows up while the host is here.
  const reservationsResource = useLiveResource(listHostBookings, { intervalMs: 30_000 })

  const [view, setView] = useState<HostView>('properties')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const [isConfirmingRemoval, setIsConfirmingRemoval] = useState(false)

  // Manage panel.
  const [isEditing, setIsEditing] = useState(false)
  const [editForm, setEditForm] = useState<DetailsForm>(emptyDetails)
  const [rangeFrom, setRangeFrom] = useState('')
  const [rangeTo, setRangeTo] = useState('')

  // "Add a property" form. Its dates are separate from the manage panel so a
  // half-typed range never leaks from one into the other.
  const [form, setForm] = useState<DetailsForm>(emptyDetails)
  const [photos, setPhotos] = useState<PhotoDraft[]>([])
  const [photoError, setPhotoError] = useState('')
  const [isReadingPhotos, setIsReadingPhotos] = useState(false)
  const [newFrom, setNewFrom] = useState('')
  const [newTo, setNewTo] = useState('')
  const [publishOnSave, setPublishOnSave] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const today = todayInputValue()

  const properties = useMemo(() => propertiesResource.data ?? [], [propertiesResource.data])
  const reservations = useMemo(() => reservationsResource.data ?? [], [reservationsResource.data])

  const selectedProperty =
    properties.find((property) => String(property.id) === selectedId) ?? properties[0] ?? null
  const selectedKey = selectedProperty ? String(selectedProperty.id) : null
  const selectedPhotos = selectedProperty ? getPropertyPhotos(selectedProperty) : []
  const selectedRanges = selectedProperty
    ? getPropertyAvailability(selectedProperty).filter((range) => range.endDate > today)
    : []
  const isSelectedPublished = selectedProperty?.status === 'PUBLISHED'

  const reservationRows = useMemo(() => {
    const isOver = (status: string) => status === 'CANCELLED' || status === 'EXPIRED'
    const upcoming = reservations
      .filter((booking) => !isOver(booking.status) && (booking.checkOut ?? '') >= today)
      .sort((a, b) => String(a.checkIn ?? '').localeCompare(String(b.checkIn ?? '')))
    const past = reservations
      .filter((booking) => isOver(booking.status) || (booking.checkOut ?? '') < today)
      .sort((a, b) => String(b.checkIn ?? '').localeCompare(String(a.checkIn ?? '')))
    const revenue = reservations
      .filter((booking) => !isOver(booking.status))
      .reduce((sum, booking) => sum + Number(booking.totalAmount ?? 0), 0)
    return { upcoming, all: [...upcoming, ...past], revenue }
  }, [reservations, today])

  const publishedCount = properties.filter((property) => property.status === 'PUBLISHED').length

  // Announce reservations that arrive while the dashboard is open.
  const knownReservationIds = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (reservationsResource.data === null) return
    const ids = new Set(reservationsResource.data.map((booking) => String(booking.id)))
    const known = knownReservationIds.current
    if (known) {
      reservationsResource.data
        .filter((booking) => booking.status !== 'CANCELLED' && !known.has(String(booking.id)))
        .forEach((booking) => {
          const title =
            properties.find((property) => String(property.id) === String(booking.propertyId))
              ?.title ?? 'your listing'
          const text = `New reservation for ${title}: ${formatDate(booking.checkIn)} → ${formatDate(booking.checkOut)}.`
          showToast(text, 'success')
          addNotification(text)
        })
    }
    knownReservationIds.current = ids
  }, [reservationsResource.data, properties])

  function replaceProperty(updated: Property) {
    propertiesResource.mutate((current) =>
      current.map((item) =>
        String(item.id) === String(updated.id) ? { ...item, ...updated } : item,
      ),
    )
  }

  function selectProperty(id: string) {
    setSelectedId(id)
    setIsEditing(false)
    setIsConfirmingRemoval(false)
    setRangeFrom('')
    setRangeTo('')
    setError('')
  }

  function openView(next: HostView) {
    setView(next)
    setError('')
    window.scrollTo({ top: 0 })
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

  function resetForm() {
    setForm(emptyDetails)
    setPhotos([])
    setPhotoError('')
    setNewFrom('')
    setNewTo('')
    setPublishOnSave(true)
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    const problem =
      validateDetails(form) ||
      (photos.length === 0 ? 'Add at least one photo — guests need to see the place.' : '') ||
      (!newFrom || !newTo || newTo <= newFrom
        ? 'Choose an availability period: the end date must be after the start date.'
        : '')
    if (problem) {
      setError(problem)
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
        availability: [{ availableFrom: newFrom, availableTo: newTo }],
      })

      // The listing exists from here on. If publishing fails it stays a draft
      // rather than the whole save being reported as lost.
      let finalProperty = created
      let publishFailure = ''
      if (publishOnSave) {
        try {
          finalProperty = await publishProperty(created.id)
        } catch (publishError) {
          publishFailure = messageOf(publishError, 'It could not be published yet.')
        }
      }

      propertiesResource.mutate((current) => [
        finalProperty,
        ...current.filter((item) => String(item.id) !== String(finalProperty.id)),
      ])
      selectProperty(String(finalProperty.id))
      resetForm()
      setView('properties')
      window.scrollTo({ top: 0 })
      if (publishFailure) {
        setError(`${finalProperty.title} was saved as a draft. ${publishFailure}`)
      } else {
        showToast(
          publishOnSave
            ? `${finalProperty.title} is published and visible in Explore.`
            : `${finalProperty.title} is saved as a draft.`,
          'success',
        )
      }
    } catch (requestError) {
      setError(messageOf(requestError, 'Unable to save this property. Please try again.'))
    } finally {
      setIsSaving(false)
    }
  }

  async function runAction(action: () => Promise<void>, fallback: string) {
    setError('')
    setIsBusy(true)
    try {
      await action()
    } catch (requestError) {
      setError(messageOf(requestError, fallback))
    } finally {
      setIsBusy(false)
    }
  }

  function togglePublication(property: Property) {
    return runAction(async () => {
      const updated =
        property.status === 'PUBLISHED'
          ? await unpublishProperty(property.id)
          : await publishProperty(property.id)
      replaceProperty(updated)
      showToast(
        updated.status === 'PUBLISHED'
          ? `${updated.title} is live in Explore.`
          : `${updated.title} is hidden from guests.`,
        'success',
      )
    }, 'Unable to change the publication status.')
  }

  function removeProperty(property: Property) {
    setIsConfirmingRemoval(false)
    return runAction(async () => {
      await deleteProperty(property.id)
      propertiesResource.mutate((current) =>
        current.filter((item) => String(item.id) !== String(property.id)),
      )
      reservationsResource.mutate((current) =>
        current.filter((booking) => String(booking.propertyId) !== String(property.id)),
      )
      setSelectedId(null)
      setIsEditing(false)
      showToast(`${property.title} was removed from your listings.`, 'success')
    }, 'Unable to remove this property.')
  }

  function startEditing(property: Property) {
    setEditForm({
      title: property.title,
      description: property.description ?? '',
      address: property.address,
      pricePerNight: getPricePerNight(property),
      maxGuests: property.maxGuests,
    })
    setIsEditing(true)
    setError('')
  }

  function saveDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedProperty) return

    const problem = validateDetails(editForm)
    if (problem) {
      setError(problem)
      return
    }

    return runAction(async () => {
      const updated = await updateProperty(selectedProperty.id, {
        title: editForm.title.trim(),
        description: editForm.description.trim(),
        address: editForm.address.trim(),
        pricePerNight: Number(editForm.pricePerNight),
        maxGuests: Number(editForm.maxGuests),
      })
      replaceProperty(updated)
      setIsEditing(false)
      showToast('Listing details saved.', 'success')
    }, 'Unable to save these details.')
  }

  async function addPhotosToListing(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0 || !selectedProperty) return

    if (selectedPhotos.length + files.length > MAX_PHOTOS) {
      setError(`A listing can have up to ${MAX_PHOTOS} photos.`)
      return
    }

    await runAction(async () => {
      let latest: Property | null = null
      for (const file of files) {
        latest = await addPropertyImage(selectedProperty.id, await fileToPropertyPhoto(file))
      }
      if (latest) replaceProperty(latest)
      showToast(files.length === 1 ? 'Photo added.' : `${files.length} photos added.`, 'success')
    }, 'Unable to add those photos.')
  }

  function removePhoto(imageId: string) {
    if (!selectedProperty) return
    return runAction(async () => {
      replaceProperty(await removePropertyImage(selectedProperty.id, imageId))
      showToast('Photo removed.', 'success')
    }, 'Unable to remove this photo.')
  }

  function saveAvailability() {
    if (!selectedProperty) return
    if (!rangeFrom || !rangeTo || rangeTo <= rangeFrom) {
      setError('Choose an availability range with an end date after the start date.')
      return
    }

    return runAction(async () => {
      replaceProperty(await addPropertyAvailability(selectedProperty.id, rangeFrom, rangeTo))
      setRangeFrom('')
      setRangeTo('')
      showToast('Availability updated.', 'success')
    }, 'Unable to update availability.')
  }

  const isLoading = propertiesResource.isLoading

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
            <button
              className="host-button secondary-button"
              type="button"
              onClick={() => openView('properties')}
            >
              Back to properties
            </button>
          ) : (
            <button className="host-button" type="button" onClick={() => openView('new')}>
              Add property
            </button>
          )}
        </div>

        {view === 'properties' && !isLoading && properties.length > 0 && (
          <div className="stat-row host-stat-row">
            <div className="stat-card">
              <strong>{properties.length}</strong>
              <span>{properties.length === 1 ? 'Listing' : 'Listings'}</span>
            </div>
            <div className="stat-card">
              <strong>{publishedCount}</strong>
              <span>Published</span>
            </div>
            <div className="stat-card">
              <strong>{reservationRows.upcoming.length}</strong>
              <span>Upcoming reservations</span>
            </div>
            <div className="stat-card">
              <strong>{formatMoney(reservationRows.revenue)}</strong>
              <span>Booked revenue</span>
            </div>
          </div>
        )}

        {error && (
          <p className="error-message host-error" role="alert">
            {error}
          </p>
        )}

        {view === 'new' ? (
          <form className="property-form" onSubmit={handleCreate} noValidate>
            <div className="property-form-grid">
              <label>
                Property title
                <input
                  value={form.title}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                  maxLength={200}
                  placeholder="Sunny apartment with a terrace"
                />
              </label>
              <label>
                Address in Benguerir
                <input
                  value={form.address}
                  onChange={(event) => setForm({ ...form, address: event.target.value })}
                  maxLength={200}
                  placeholder="12 Avenue Mohammed VI, Benguerir"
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
                    inputMode="decimal"
                    value={form.pricePerNight || ''}
                    onChange={(event) =>
                      setForm({ ...form, pricePerNight: Number(event.target.value) })
                    }
                  />
                </div>
              </label>
              <label>
                Maximum guests
                <input
                  type="number"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  value={form.maxGuests || ''}
                  onChange={(event) => setForm({ ...form, maxGuests: Number(event.target.value) })}
                />
              </label>
            </div>

            <label>
              Description
              <textarea
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
                placeholder="Describe the rooms, the view and anything guests should know."
                maxLength={10000}
                rows={5}
              />
            </label>

            <div className="photo-upload">
              <label htmlFor="property-photos">Property photos</label>
              <span className="photo-help">
                Add 1 to {MAX_PHOTOS} photos ({photos.length}/{MAX_PHOTOS}). They are resized and
                compressed automatically before upload, so phone photos work too.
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
              {photoError && (
                <p className="error-message" role="alert">
                  {photoError}
                </p>
              )}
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
                        onClick={() =>
                          setPhotos((current) => current.filter((item) => item.id !== photo.id))
                        }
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
                  value={newFrom}
                  min={today}
                  onChange={(event) => {
                    setNewFrom(event.target.value)
                    if (newTo && newTo <= event.target.value) setNewTo('')
                  }}
                />
              </label>
              <label>
                Available until
                <input
                  type="date"
                  value={newTo}
                  min={newFrom ? addDaysInput(newFrom, 1) : addDaysInput(today, 1)}
                  onChange={(event) => setNewTo(event.target.value)}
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

            <button
              className="save-profile-button property-submit"
              type="submit"
              disabled={isSaving || isReadingPhotos}
            >
              {isSaving ? 'Saving property…' : publishOnSave ? 'Save and publish' : 'Save draft'}
            </button>
          </form>
        ) : isLoading ? (
          <div className="host-layout" aria-busy="true" aria-label="Loading your properties">
            <div className="host-property-list">
              <span className="skeleton-line tall" />
              <span className="skeleton-line tall" />
            </div>
            <div className="host-property-panel">
              <div className="skeleton-block host-skeleton-hero" />
              <span className="skeleton-line medium" />
              <span className="skeleton-line" />
            </div>
          </div>
        ) : propertiesResource.error ? (
          <div className="empty-state saved-empty">
            <span aria-hidden="true">!</span>
            <h3>Your properties could not be loaded</h3>
            <p>{propertiesResource.error}</p>
            <button
              className="host-button empty-state-action"
              type="button"
              onClick={() => void propertiesResource.reload()}
            >
              Try again
            </button>
          </div>
        ) : properties.length === 0 ? (
          <div className="empty-state saved-empty">
            <span aria-hidden="true">⌂</span>
            <h3>No properties yet</h3>
            <p>Add your first stay and it can be live in Explore within a minute.</p>
            <button
              className="host-button empty-state-action"
              type="button"
              onClick={() => openView('new')}
            >
              Add your first property
            </button>
          </div>
        ) : (
          <>
            <div className="host-layout">
              <div className="host-property-list" aria-label="Your properties">
                {properties.map((property) => {
                  const isSelected = String(property.id) === selectedKey
                  const isPublished = property.status === 'PUBLISHED'
                  return (
                    <button
                      className={isSelected ? 'host-property-item active' : 'host-property-item'}
                      type="button"
                      key={property.id}
                      aria-pressed={isSelected}
                      onClick={() => selectProperty(String(property.id))}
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

              {selectedProperty && (
                <div className="host-property-panel" key={selectedKey}>
                  <div className="host-property-gallery">
                    {selectedPhotos.length > 0 ? (
                      selectedPhotos.map((photo, index) => (
                        <figure key={photo.id ?? `${photo.url.slice(-24)}-${index}`}>
                          <img src={photo.url} alt={`${selectedProperty.title} photo ${index + 1}`} />
                          {index === 0 && <figcaption>Cover</figcaption>}
                          {photo.id && !(isSelectedPublished && selectedPhotos.length === 1) && (
                            <button
                              className="photo-preview-remove"
                              type="button"
                              aria-label={`Remove photo ${index + 1}`}
                              disabled={isBusy}
                              onClick={() => removePhoto(photo.id as string)}
                            >
                              ×
                            </button>
                          )}
                        </figure>
                      ))
                    ) : (
                      <div className="host-property-gallery-empty">
                        <PropertyImage alt={selectedProperty.title} />
                        <p>This listing has no photos yet. Add one before publishing.</p>
                      </div>
                    )}
                  </div>
                  {selectedPhotos.length < MAX_PHOTOS && (
                    <label className={isBusy ? 'ghost-button add-photo-button disabled' : 'ghost-button add-photo-button'}>
                      + Add photos ({selectedPhotos.length}/{MAX_PHOTOS})
                      <input
                        className="sr-only"
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={isBusy}
                        onChange={addPhotosToListing}
                      />
                    </label>
                  )}

                  {isEditing ? (
                    <form className="property-form host-edit-form" onSubmit={saveDetails} noValidate>
                      <div className="property-form-grid">
                        <label>
                          Property title
                          <input
                            value={editForm.title}
                            maxLength={200}
                            onChange={(event) =>
                              setEditForm({ ...editForm, title: event.target.value })
                            }
                          />
                        </label>
                        <label>
                          Address in Benguerir
                          <input
                            value={editForm.address}
                            maxLength={200}
                            onChange={(event) =>
                              setEditForm({ ...editForm, address: event.target.value })
                            }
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
                              inputMode="decimal"
                              value={editForm.pricePerNight || ''}
                              onChange={(event) =>
                                setEditForm({
                                  ...editForm,
                                  pricePerNight: Number(event.target.value),
                                })
                              }
                            />
                          </div>
                        </label>
                        <label>
                          Maximum guests
                          <input
                            type="number"
                            min="1"
                            step="1"
                            inputMode="numeric"
                            value={editForm.maxGuests || ''}
                            onChange={(event) =>
                              setEditForm({ ...editForm, maxGuests: Number(event.target.value) })
                            }
                          />
                        </label>
                      </div>
                      <label>
                        Description
                        <textarea
                          value={editForm.description}
                          maxLength={10000}
                          rows={4}
                          onChange={(event) =>
                            setEditForm({ ...editForm, description: event.target.value })
                          }
                        />
                      </label>
                      <div className="host-property-actions">
                        <button className="save-profile-button" type="submit" disabled={isBusy}>
                          {isBusy ? 'Saving…' : 'Save details'}
                        </button>
                        <button
                          className="ghost-button"
                          type="button"
                          onClick={() => {
                            setIsEditing(false)
                            setError('')
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="host-property-header">
                        <div>
                          <h2>{selectedProperty.title}</h2>
                          <p>⌖ {selectedProperty.address}</p>
                        </div>
                        <span
                          className={
                            isSelectedPublished ? 'status-pill published' : 'status-pill draft'
                          }
                        >
                          {isSelectedPublished ? 'Published' : 'Draft'}
                        </span>
                      </div>

                      {selectedProperty.description && (
                        <p className="host-property-description">{selectedProperty.description}</p>
                      )}

                      <div className="host-property-facts">
                        <span>
                          <strong>
                            {formatMoney(
                              getPricePerNight(selectedProperty),
                              selectedProperty.currency,
                            )}
                          </strong>
                          / night
                        </span>
                        <span>
                          <strong>{selectedProperty.maxGuests}</strong>{' '}
                          {selectedProperty.maxGuests === 1 ? 'guest' : 'guests'}
                        </span>
                        <span>
                          <strong>{selectedPhotos.length}</strong>{' '}
                          {selectedPhotos.length === 1 ? 'photo' : 'photos'}
                        </span>
                      </div>

                      <div className="host-property-actions">
                        <button
                          className="host-button"
                          type="button"
                          disabled={isBusy}
                          onClick={() => togglePublication(selectedProperty)}
                        >
                          {isSelectedPublished ? 'Unpublish' : 'Publish now'}
                        </button>
                        <button
                          className="ghost-button"
                          type="button"
                          disabled={isBusy}
                          onClick={() => startEditing(selectedProperty)}
                        >
                          Edit details
                        </button>
                        {isSelectedPublished && (
                          <button
                            className="ghost-button"
                            type="button"
                            onClick={() => onOpenProperty(String(selectedProperty.id))}
                          >
                            View as guest
                          </button>
                        )}
                        {isConfirmingRemoval ? (
                          <span className="confirm-inline" role="group" aria-label="Confirm removal">
                            Remove this listing? Existing bookings are kept.
                            <button
                              className="ghost-button danger"
                              type="button"
                              disabled={isBusy}
                              onClick={() => removeProperty(selectedProperty)}
                            >
                              Yes, remove
                            </button>
                            <button
                              className="ghost-button"
                              type="button"
                              onClick={() => setIsConfirmingRemoval(false)}
                            >
                              Keep it
                            </button>
                          </span>
                        ) : (
                          <button
                            className="ghost-button danger"
                            type="button"
                            disabled={isBusy}
                            onClick={() => setIsConfirmingRemoval(true)}
                          >
                            Remove listing
                          </button>
                        )}
                      </div>
                    </>
                  )}

                  <section className="host-availability" aria-labelledby="host-availability-title">
                    <h3 id="host-availability-title">Open dates</h3>
                    {selectedRanges.length === 0 ? (
                      <p className="explore-intro">
                        No dates are open. Guests cannot book until you add a range.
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
                          value={rangeFrom}
                          min={today}
                          onChange={(event) => {
                            setRangeFrom(event.target.value)
                            if (rangeTo && rangeTo <= event.target.value) setRangeTo('')
                          }}
                        />
                      </label>
                      <label>
                        To
                        <input
                          type="date"
                          value={rangeTo}
                          min={rangeFrom ? addDaysInput(rangeFrom, 1) : addDaysInput(today, 1)}
                          onChange={(event) => setRangeTo(event.target.value)}
                        />
                      </label>
                      <button
                        className="save-profile-button"
                        type="button"
                        onClick={saveAvailability}
                        disabled={isBusy || !rangeFrom || !rangeTo}
                      >
                        Add available dates
                      </button>
                    </div>
                  </section>
                </div>
              )}
            </div>

            <section className="host-reservations" aria-labelledby="host-reservations-title">
              <div className="host-reservations-heading">
                <div>
                  <h3 id="host-reservations-title">Reservations</h3>
                  <p className="explore-intro">
                    Every stay guests booked across your listings — upcoming first. This list
                    updates on its own.
                  </p>
                </div>
                <span className="reservation-count">
                  <span className="live-dot" aria-hidden="true" />
                  {reservationRows.upcoming.length} upcoming
                </span>
              </div>

              {reservationsResource.isLoading ? (
                <p className="history-empty">Loading reservations…</p>
              ) : reservationsResource.error ? (
                <p className="history-empty">
                  Reservations could not be loaded.{' '}
                  <button
                    className="inline-button"
                    type="button"
                    onClick={() => void reservationsResource.reload()}
                  >
                    Try again
                  </button>
                </p>
              ) : reservations.length === 0 ? (
                <p className="history-empty">
                  No reservations yet. When a guest books one of your listings it shows up here.
                </p>
              ) : (
                <ul className="host-reservation-list">
                  {reservationRows.all.map((booking) => {
                    const property = properties.find(
                      (item) => String(item.id) === String(booking.propertyId),
                    )
                    const tone = bookingStatusTone(booking.status)
                    const isCancelled = tone === 'cancelled'
                    const isPast = !isCancelled && (booking.checkOut ?? '') < today
                    const nights = booking.nights ?? 0
                    const guests = booking.guestCount ?? 1
                    const isOwnBooking = String(booking.guestId ?? '') === String(user?.id ?? '')

                    return (
                      <li
                        className={
                          isCancelled || isPast ? 'host-reservation cancelled' : 'host-reservation'
                        }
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
                              className={`status-pill ${tone === 'confirmed' ? 'published' : tone}`}
                            >
                              {isPast ? 'Completed' : bookingStatusLabel(booking.status)}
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
                              {formatMoney(Number(booking.totalAmount ?? 0), booking.currency)}
                            </span>
                          </div>
                          {!isCancelled && booking.guestId && !isOwnBooking && (
                            <button
                              className="ghost-button host-reservation-message"
                              type="button"
                              onClick={() =>
                                onMessageGuest(
                                  String(booking.guestId),
                                  String(booking.propertyId ?? ''),
                                )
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
