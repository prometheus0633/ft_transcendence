import { useState, type ChangeEvent, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import { logout, type AuthUser } from '../services/authService'
import { createProperty, type CreatePropertyInput } from '../services/propertyService'
import '../App.css'

type HostDashboardProps = {
  user: AuthUser | null
  onBack: () => void
  onLogout: () => void
}

const emptyForm: CreatePropertyInput = {
  title: '',
  description: '',
  address: '',
  pricePerNight: 0,
  maxGuests: 1,
  images: [],
}

function HostDashboard({ user, onBack, onLogout }: HostDashboardProps) {
  const [form, setForm] = useState<CreatePropertyInput>(emptyForm)
  const [photoFiles, setPhotoFiles] = useState<File[]>([])
  const [photoInputKey, setPhotoInputKey] = useState(0)
  const [isSaving, setIsSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const displayName = user?.displayName ?? user?.username ?? user?.email ?? 'Your profile'
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')

  function updateField<K extends keyof CreatePropertyInput>(
    field: K,
    value: CreatePropertyInput[K],
  ) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    setPhotoFiles(files)
    setError('')
  }

  function fileToDataUrl(file: File) {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(new Error(`Unable to read ${file.name}`))
      reader.readAsDataURL(file)
    })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')
    if (!form.description.trim()) {
      setError('Add a description for the property.')
      return
    }
    if (!form.title.trim() || !form.address.trim()) {
      setError('Complete the property title and address.')
      return
    }
    if (photoFiles.length === 0) {
      setError('Add at least one property photo.')
      return
    }
    if (!Number.isFinite(form.pricePerNight) || form.pricePerNight <= 0) {
      setError('Enter a price greater than zero.')
      return
    }
    if (!Number.isInteger(form.maxGuests) || form.maxGuests < 1) {
      setError('Enter at least one maximum guest.')
      return
    }

    setIsSaving(true)

    try {
      const images = await Promise.all(photoFiles.map(fileToDataUrl))
      await createProperty({
        title: form.title.trim(),
        description: form.description.trim(),
        address: form.address.trim(),
        pricePerNight: Number(form.pricePerNight),
        maxGuests: Number(form.maxGuests),
        images,
      })
      setForm(emptyForm)
      setPhotoFiles([])
      setPhotoInputKey((current) => current + 1)
      setMessage('Property saved as a draft. You can publish it from your host tools.')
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

  return (
    <div className="explore-page">
      <aside className="explore-sidebar">
        <button className="explore-logo host-logo-button" type="button" onClick={onBack}>
          <span className="explore-logo-mark">✦</span>
          <span>Rent Right</span>
        </button>
        <nav className="explore-nav" aria-label="Host navigation">
          <button className="nav-item active nav-button" type="button">
            <span>⌂</span> Host dashboard
          </button>
          <button className="nav-item nav-button" type="button" onClick={onBack}>
            <span>⌕</span> Explore rentals
          </button>
        </nav>
        <div className="sidebar-bottom">
          <button className="profile-button" type="button" onClick={onBack}>
            <span className="avatar">{initials}</span>
            <span>
              <strong>{displayName}</strong>
              <small>Back to profile</small>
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
        <section className="profile-content host-content">
          <div className="profile-heading">
            <div>
              <p className="explore-eyebrow">HOST DASHBOARD</p>
              <h1>Add a property</h1>
              <p className="explore-intro">
                Tell guests about your apartment and start accepting rentals.
              </p>
            </div>
            <button className="host-button secondary-button" type="button" onClick={onBack}>
              Back to profile
            </button>
          </div>

          <form className="property-form" onSubmit={handleSubmit}>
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
                Address
                <input
                  value={form.address}
                  onChange={(event) => updateField('address', event.target.value)}
                  maxLength={100}
                  placeholder="12 Ocean Avenue, Agadir"
                  required
                />
              </label>
              <label>
                Price per night
                <div className="number-input">
                  <span>$</span>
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
                placeholder="Describe the apartment, its rooms, and the amenities guests can enjoy."
                rows={5}
                required
              />
            </label>
            <label className="photo-upload">
              Property photos
              <span className="photo-help">Add at least one clear photo. You can select multiple images.</span>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={handlePhotoChange}
                required={photoFiles.length === 0}
                key={photoInputKey}
              />
              {photoFiles.length > 0 && (
                <span className="photo-selection">
                  {photoFiles.length} {photoFiles.length === 1 ? 'photo' : 'photos'} selected
                </span>
              )}
            </label>
            {message && <p className="profile-message" role="status">{message}</p>}
            {error && <p className="error-message" role="alert">{error}</p>}
            <button className="save-profile-button property-submit" type="submit" disabled={isSaving}>
              {isSaving ? 'Saving property…' : 'Save property'}
            </button>
          </form>
        </section>
      </main>
    </div>
  )
}

export default HostDashboard
