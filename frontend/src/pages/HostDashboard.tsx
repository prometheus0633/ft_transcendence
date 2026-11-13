import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import AppShell, { type ShellSection } from '../components/AppShell'
import PropertyImage from '../components/PropertyImage'
import { ApiError } from '../api/client'
import { useLiveResource } from '../hooks/useLiveResource'
import { translate, useI18n, type Translate } from '../i18n'
import {
  acceptBooking,
  bookingStatusLabel,
  bookingStatusTone,
  declineBooking,
  isAwaitingHost,
  listHostBookings,
  type Booking,
} from '../services/bookingService'
import type { AuthUser } from '../services/authService'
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
import Icon from '../components/Icon'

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
function validateDetails(details: DetailsForm, t: Translate) {
  if (!details.title.trim() || !details.address.trim()) {
    return t('host.titleAddressRequired')
  }
  if (!BENGUERIR_PATTERN.test(details.address)) {
    return t('host.benguerirOnly')
  }
  if (!details.description.trim()) {
    return t('host.descriptionRequired')
  }
  if (!Number.isFinite(details.pricePerNight) || details.pricePerNight <= 0) {
    return t('host.priceRequired')
  }
  if (!Number.isInteger(details.maxGuests) || details.maxGuests < 1) {
    return t('host.guestsRequired')
  }
  return ''
}

/** Status pill tone and label for a listing, including the admin review states. */
function listingStatus(status: string | undefined) {
  switch (status) {
    case 'PUBLISHED':
      return { tone: 'published', labelKey: 'host.published' }
    case 'PENDING_REVIEW':
      return { tone: 'pending', labelKey: 'host.inReview' }
    case 'REJECTED':
      return { tone: 'cancelled', labelKey: 'host.rejected' }
    default:
      return { tone: 'draft', labelKey: 'host.draft' }
  }
}

function HostDashboard({
  user,
  savedCount,
  onOpenProperty,
  onMessageGuest,
  onNavigate,
  onLogout,
}: HostDashboardProps) {
  const { t } = useI18n()
  const propertiesResource = useLiveResource(listOwnedProperties, {
    intervalMs: 60_000,
    liveEvents: ['property.'],
    fallbackError: t('host.loadFailed'),
  })
  // Pushed over the WebSocket the moment a guest books or cancels; the
  // interval is only a fallback while the socket is down.
  const reservationsResource = useLiveResource(listHostBookings, {
    intervalMs: 30_000,
    liveEvents: ['booking.'],
  })

  const [view, setView] = useState<HostView>('properties')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const [isConfirmingRemoval, setIsConfirmingRemoval] = useState(false)
  // Reservation requests waiting for an accept/decline decision.
  const [decidingId, setDecidingId] = useState<string | null>(null)
  const [decisionError, setDecisionError] = useState('')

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
  const isSelectedInReview = selectedProperty?.status === 'PENDING_REVIEW'
  const selectedStatus = listingStatus(selectedProperty?.status)

  const reservationRows = useMemo(() => {
    const isOver = (status: string) =>
      status === 'CANCELLED' || status === 'EXPIRED' || status === 'DECLINED'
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
              ?.title ?? translate('host.yourListing')
          const text = translate('host.newReservation', {
            title,
            from: formatDate(booking.checkIn),
            to: formatDate(booking.checkOut),
          })
          showToast(text, 'success')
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

  async function decideReservation(booking: Booking, decision: 'accept' | 'decline') {
    setDecisionError('')
    setDecidingId(String(booking.id))
    try {
      const updated =
        decision === 'accept'
          ? await acceptBooking(booking.id)
          : await declineBooking(booking.id)
      reservationsResource.mutate((current) =>
        current.map((item) =>
          String(item.id) === String(booking.id) ? { ...item, ...updated } : item,
        ),
      )
      const title =
        properties.find((property) => String(property.id) === String(booking.propertyId))
          ?.title ?? translate('host.yourListing')
      const text =
        decision === 'accept'
          ? translate('host.acceptedToast', { title })
          : translate('host.declinedToast', { title })
      showToast(text, 'success')
    } catch (requestError) {
      setDecisionError(messageOf(requestError, t('host.decisionFailed')))
      void reservationsResource.reload()
    } finally {
      setDecidingId(null)
    }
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
      setPhotoError(t('host.tooManyPhotos', { count: MAX_PHOTOS }))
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
        photoReadError instanceof Error ? photoReadError.message : t('host.photoReadFailed'),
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
      validateDetails(form, t) ||
      (photos.length === 0 ? t('host.addPhotoRequired') : '') ||
      (!newFrom || !newTo || newTo <= newFrom ? t('host.choosePeriod') : '')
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
          publishFailure = messageOf(publishError, t('host.publishFailed'))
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
        setError(
          t('host.savedAsDraft', { title: finalProperty.title, reason: publishFailure }),
        )
      } else {
        showToast(
          finalProperty.status === 'PENDING_REVIEW'
            ? t('host.submittedToast', { title: finalProperty.title })
            : publishOnSave
              ? t('host.publishedToast', { title: finalProperty.title })
              : t('host.draftToast', { title: finalProperty.title }),
          'success',
        )
      }
    } catch (requestError) {
      setError(messageOf(requestError, t('host.saveFailed')))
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
        property.status === 'PUBLISHED' || property.status === 'PENDING_REVIEW'
          ? await unpublishProperty(property.id)
          : await publishProperty(property.id)
      replaceProperty(updated)
      showToast(
        updated.status === 'PUBLISHED'
          ? t('host.liveToast', { title: updated.title })
          : updated.status === 'PENDING_REVIEW'
            ? t('host.submittedToast', { title: updated.title })
            : t('host.hiddenToast', { title: updated.title }),
        'success',
      )
    }, t('host.publicationFailed'))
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
      showToast(t('host.removedToast', { title: property.title }), 'success')
    }, t('host.removeFailed'))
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

    const problem = validateDetails(editForm, t)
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
      showToast(t('host.detailsSaved'), 'success')
    }, t('host.detailsSaveFailed'))
  }

  async function addPhotosToListing(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0 || !selectedProperty) return

    if (selectedPhotos.length + files.length > MAX_PHOTOS) {
      setError(t('host.listingPhotoLimit', { count: MAX_PHOTOS }))
      return
    }

    await runAction(async () => {
      let latest: Property | null = null
      for (const file of files) {
        latest = await addPropertyImage(selectedProperty.id, await fileToPropertyPhoto(file))
      }
      if (latest) replaceProperty(latest)
      showToast(t('host.photosAdded', { count: files.length }), 'success')
    }, t('host.addPhotosFailed'))
  }

  function removePhoto(imageId: string) {
    if (!selectedProperty) return
    return runAction(async () => {
      replaceProperty(await removePropertyImage(selectedProperty.id, imageId))
      showToast(t('host.photoRemoved'), 'success')
    }, t('host.removePhotoFailed'))
  }

  function saveAvailability() {
    if (!selectedProperty) return
    if (!rangeFrom || !rangeTo || rangeTo <= rangeFrom) {
      setError(t('host.rangeError'))
      return
    }

    return runAction(async () => {
      replaceProperty(await addPropertyAvailability(selectedProperty.id, rangeFrom, rangeTo))
      setRangeFrom('')
      setRangeTo('')
      showToast(t('host.availabilityUpdated'), 'success')
    }, t('host.availabilityFailed'))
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
            <p className="explore-eyebrow">{t('host.eyebrow')}</p>
            <h1>{view === 'new' ? t('host.newTitle') : t('host.propertiesTitle')}</h1>
            <p className="explore-intro">
              {view === 'new' ? t('host.newIntro') : t('host.propertiesIntro')}
            </p>
          </div>
          {view === 'new' ? (
            <button
              className="host-button secondary-button"
              type="button"
              onClick={() => openView('properties')}
            >
              {t('host.backToProperties')}
            </button>
          ) : (
            <button className="host-button" type="button" onClick={() => openView('new')}>
              {t('host.addProperty')}
            </button>
          )}
        </div>

        {view === 'properties' && !isLoading && properties.length > 0 && (
          <div className="stat-row host-stat-row">
            <div className="stat-card">
              <strong>{properties.length}</strong>
              <span>{t('host.listings', { count: properties.length })}</span>
            </div>
            <div className="stat-card">
              <strong>{publishedCount}</strong>
              <span>{t('host.published')}</span>
            </div>
            <div className="stat-card">
              <strong>{reservationRows.upcoming.length}</strong>
              <span>{t('host.upcomingReservations')}</span>
            </div>
            <div className="stat-card">
              <strong>{formatMoney(reservationRows.revenue)}</strong>
              <span>{t('host.bookedRevenue')}</span>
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
                {t('host.propertyTitle')}
                <input
                  value={form.title}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                  maxLength={200}
                  placeholder={t('host.titlePlaceholder')}
                />
              </label>
              <label>
                {t('host.address')}
                <input
                  value={form.address}
                  onChange={(event) => setForm({ ...form, address: event.target.value })}
                  maxLength={200}
                  placeholder={t('host.addressPlaceholder')}
                />
              </label>
              <label>
                {t('host.pricePerNight')}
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
                {t('host.maxGuests')}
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

            <label>                        {t('host.description')}

              <textarea
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
                placeholder={t('host.descriptionPlaceholder')}
                maxLength={10000}
                rows={5}
              />
            </label>

            <div className="photo-upload">
              <label htmlFor="property-photos">              {t('host.propertyPhotos')}</label>
              <span className="photo-help">
                {t('host.photoHelp', {
                  max: MAX_PHOTOS,
                  count: photos.length,
                })}
              </span>
              <input
                id="property-photos"
                type="file"
                accept="image/*"
                multiple
                onChange={handlePhotos}
                disabled={isReadingPhotos || photos.length >= MAX_PHOTOS}
              />
              {isReadingPhotos && <span className="photo-selection">{t('host.preparingPhotos')}</span>}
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
                {t('host.availableFrom')}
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
                {t('host.availableUntil')}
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
              {t('host.publishImmediately')}
            </label>

            <button
              className="save-profile-button property-submit"
              type="submit"
              disabled={isSaving || isReadingPhotos}
            >
              {isSaving
                ? t('host.savingProperty')
                : publishOnSave
                  ? t('host.saveAndPublish')
                  : t('host.saveDraft')}
            </button>
          </form>
        ) : isLoading ? (
          <div className="host-layout" aria-busy="true" aria-label={t('host.loadingAria')}>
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
            <h3>{t('host.loadFailedTitle')}</h3>
            <p>{propertiesResource.error}</p>
            <button
              className="host-button empty-state-action"
              type="button"
              onClick={() => void propertiesResource.reload()}
            >
              {t('common.tryAgain')}
            </button>
          </div>
        ) : properties.length === 0 ? (
          <div className="empty-state saved-empty">
            <span aria-hidden="true"><Icon name="arch" size={26} /></span>
            <h3>{t('host.noPropertiesTitle')}</h3>
            <p>{t('host.noPropertiesBody')}</p>
            <button
              className="host-button empty-state-action"
              type="button"
              onClick={() => openView('new')}
            >
              {t('host.addFirstProperty')}
            </button>
          </div>
        ) : (
          <>
            <div className="host-layout">
              <div className="host-property-list" aria-label={t('host.propertiesAria')}>
                {properties.map((property) => {
                  const isSelected = String(property.id) === selectedKey
                  const status = listingStatus(property.status)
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
                        <span className={`status-pill ${status.tone}`}>{t(status.labelKey)}</span>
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
                          <img
                            src={photo.url}
                            alt={t('property.photoAlt', {
                              title: selectedProperty.title,
                              number: index + 1,
                            })}
                          />
                          {index === 0 && <figcaption>{t('host.cover')}</figcaption>}
                          {photo.id && !(isSelectedPublished && selectedPhotos.length === 1) && (
                            <button
                              className="photo-preview-remove"
                              type="button"
                              aria-label={t('host.removePhotoNumber', { number: index + 1 })}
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
                        <p>{t('host.noPhotos')}</p>
                      </div>
                    )}
                  </div>
                  {selectedPhotos.length < MAX_PHOTOS && (
                    <label className={isBusy ? 'ghost-button add-photo-button disabled' : 'ghost-button add-photo-button'}>
                      {t('host.addPhotos', { count: selectedPhotos.length, max: MAX_PHOTOS })}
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
                          {t('host.propertyTitle')}
                          <input
                            value={editForm.title}
                            maxLength={200}
                            onChange={(event) =>
                              setEditForm({ ...editForm, title: event.target.value })
                            }
                          />
                        </label>
                        <label>
                          {t('host.address')}
                          <input
                            value={editForm.address}
                            maxLength={200}
                            onChange={(event) =>
                              setEditForm({ ...editForm, address: event.target.value })
                            }
                          />
                        </label>
                        <label>
                          {t('host.pricePerNight')}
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
                          {t('host.maxGuests')}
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
                        {t('host.description')}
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
                          {isBusy ? t('common.saving') : t('host.saveDetails')}
                        </button>
                        <button
                          className="ghost-button"
                          type="button"
                          onClick={() => {
                            setIsEditing(false)
                            setError('')
                          }}
                        >
                          {t('common.cancel')}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="host-property-header">
                        <div>
                          <h2>{selectedProperty.title}</h2>
                          <p><Icon name="pin" size={15} /> {selectedProperty.address}</p>
                        </div>
                        <span className={`status-pill ${selectedStatus.tone}`}>
                          {t(selectedStatus.labelKey)}
                        </span>
                      </div>

                      {selectedProperty.status === 'REJECTED' && (
                        <div className="moderation-note declined" role="status">
                          <strong>{t('host.rejectedTitle')}</strong>
                          <p>{String(selectedProperty.moderationNote ?? '') || t('host.rejectedNoReason')}</p>
                          <small>{t('host.rejectedHint')}</small>
                        </div>
                      )}
                      {isSelectedInReview && (
                        <div className="moderation-note pending" role="status">
                          <strong>{t('host.inReviewTitle')}</strong>
                          <p>{t('host.inReviewBody')}</p>
                        </div>
                      )}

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
                          {t('card.perNight')}
                        </span>
                        <span>
                          <strong>{selectedProperty.maxGuests}</strong>{' '}
                          {t('common.guestWord', { count: selectedProperty.maxGuests })}
                        </span>
                        <span>
                          <strong>{selectedPhotos.length}</strong>{' '}
                          {t('common.photoWord', { count: selectedPhotos.length })}
                        </span>
                      </div>

                      <div className="host-property-actions">
                        <button
                          className="host-button"
                          type="button"
                          disabled={isBusy}
                          onClick={() => togglePublication(selectedProperty)}
                        >
                          {isSelectedPublished
                            ? t('host.unpublish')
                            : isSelectedInReview
                              ? t('host.withdraw')
                              : selectedProperty.status === 'REJECTED'
                                ? t('host.resubmit')
                                : t('host.publishNow')}
                        </button>
                        <button
                          className="ghost-button"
                          type="button"
                          disabled={isBusy}
                          onClick={() => startEditing(selectedProperty)}
                        >
                          {t('host.editDetails')}
                        </button>
                        {isSelectedPublished && (
                          <button
                            className="ghost-button"
                            type="button"
                            onClick={() => onOpenProperty(String(selectedProperty.id))}
                          >
                            {t('host.viewAsGuest')}
                          </button>
                        )}
                        {isConfirmingRemoval ? (
                          <span
                            className="confirm-inline"
                            role="group"
                            aria-label={t('host.confirmRemovalAria')}
                          >
                            {t('host.removeConfirm')}
                            <button
                              className="ghost-button danger"
                              type="button"
                              disabled={isBusy}
                              onClick={() => removeProperty(selectedProperty)}
                            >
                              {t('host.yesRemove')}
                            </button>
                            <button
                              className="ghost-button"
                              type="button"
                              onClick={() => setIsConfirmingRemoval(false)}
                            >
                              {t('host.keepIt')}
                            </button>
                          </span>
                        ) : (
                          <button
                            className="ghost-button danger"
                            type="button"
                            disabled={isBusy}
                            onClick={() => setIsConfirmingRemoval(true)}
                          >
                            {t('host.removeListing')}
                          </button>
                        )}
                      </div>
                    </>
                  )}

                  <section className="host-availability" aria-labelledby="host-availability-title">
                    <h3 id="host-availability-title">{t('host.openDates')}</h3>
                    {selectedRanges.length === 0 ? (
                      <p className="explore-intro">{t('host.noOpenDates')}</p>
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
                        {t('host.from')}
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
                        {t('host.to')}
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
                        {t('host.addDates')}
                      </button>
                    </div>
                  </section>
                </div>
              )}
            </div>

            <section className="host-reservations" aria-labelledby="host-reservations-title">
              <div className="host-reservations-heading">
                <div>
                  <h3 id="host-reservations-title">{t('host.reservations')}</h3>
                  <p className="explore-intro">{t('host.reservationsIntro')}</p>
                </div>
                <span className="reservation-count">
                  <span className="live-dot" aria-hidden="true" />
                  {t('host.upcomingCount', { count: reservationRows.upcoming.length })}
                </span>
              </div>

              {decisionError && (
                <p className="error-message host-reservation-error" role="alert">
                  {decisionError}
                </p>
              )}

              {reservationsResource.isLoading ? (
                <p className="history-empty">{t('host.loadingReservations')}</p>
              ) : reservationsResource.error ? (
                <p className="history-empty">
                  {t('host.reservationsLoadFailed')}{' '}
                  <button
                    className="inline-button"
                    type="button"
                    onClick={() => void reservationsResource.reload()}
                  >
                    {t('common.tryAgain')}
                  </button>
                </p>
              ) : reservations.length === 0 ? (
                <p className="history-empty">{t('host.noReservations')}</p>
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
                            alt={property?.title ?? t('host.listing')}
                          />
                        </span>
                        <div className="host-reservation-body">
                          <div className="host-reservation-top">
                            <strong>{property?.title ?? t('host.removedListing')}</strong>
                            <span
                              className={`status-pill ${tone === 'confirmed' ? 'published' : tone}`}
                            >
                              {isPast ? t('bookings.completed') : bookingStatusLabel(booking.status)}
                            </span>
                          </div>
                          <div className="host-reservation-meta">
                            <span>
                              {formatDate(booking.checkIn)} {t('common.rangeArrow')} {formatDate(booking.checkOut)}
                            </span>
                            <span>
                              {t('common.nights', { count: nights })} · {guests}{' '}
                              {t('common.guestWord', { count: guests })}
                            </span>
                            <span>
                              {formatMoney(Number(booking.totalAmount ?? 0), booking.currency)}
                            </span>
                          </div>
                          {isAwaitingHost(booking.status) && !isPast && (
                            <div className="host-decision-row">
                              <button
                                className="host-button host-decision-button"
                                type="button"
                                disabled={decidingId === String(booking.id)}
                                onClick={() => void decideReservation(booking, 'accept')}
                              >
                                {t('host.acceptRequest')}
                              </button>
                              <button
                                className="ghost-button danger host-decision-button"
                                type="button"
                                disabled={decidingId === String(booking.id)}
                                onClick={() => void decideReservation(booking, 'decline')}
                              >
                                {t('host.declineRequest')}
                              </button>
                            </div>
                          )}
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
                              <Icon name="chat" size={15} /> {t('common.messageGuest')}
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
