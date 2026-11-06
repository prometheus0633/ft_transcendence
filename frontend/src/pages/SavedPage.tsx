import { useEffect, useMemo, useState } from 'react'
import AppShell, { type ShellSection } from '../components/AppShell'
import PropertyCard from '../components/PropertyCard'
import { listProperties, type Property } from '../services/propertyService'
import type { AuthUser } from '../services/authService'
import '../App.css'

type SavedPageProps = {
  user: AuthUser | null
  savedIds: string[]
  onToggleSaved: (propertyId: string | number) => void
  onOpenProperty: (propertyId: string) => void
  onNavigate: (section: ShellSection) => void
  onLogout: () => void
}

function SavedPage({
  user,
  savedIds,
  onToggleSaved,
  onOpenProperty,
  onNavigate,
  onLogout,
}: SavedPageProps) {
  const [properties, setProperties] = useState<Property[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let isMounted = true

    listProperties()
      .then((list) => {
        if (isMounted) setProperties(list)
      })
      .catch(() => {
        if (isMounted) setError('Unable to load your saved stays right now.')
      })
      .finally(() => {
        if (isMounted) setIsLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [])

  const savedProperties = useMemo(
    () => properties.filter((property) => savedIds.includes(String(property.id))),
    [properties, savedIds],
  )

  return (
    <AppShell
      active="saved"
      user={user}
      savedCount={savedIds.length}
      onNavigate={onNavigate}
      onLogout={onLogout}
    >
      <section className="profile-content saved-content">
        <div className="profile-heading">
          <div>
            <p className="explore-eyebrow">YOUR SHORTLIST</p>
            <h1>Saved stays</h1>
            <p className="explore-intro">The apartments you liked, kept together in one place.</p>
          </div>
          <button className="host-button" type="button" onClick={() => onNavigate('explore')}>
            Browse stays
          </button>
        </div>

        {isLoading ? (
          <p className="history-empty">Loading saved stays…</p>
        ) : error ? (
          <p className="error-message bookings-error" role="alert">
            {error}
          </p>
        ) : savedProperties.length === 0 ? (
          <div className="empty-state saved-empty">
            <span aria-hidden="true">♡</span>
            <h3>Nothing saved yet</h3>
            <p>Tap the heart on any stay to keep it here for later.</p>
            <button
              className="host-button empty-state-action"
              type="button"
              onClick={() => onNavigate('explore')}
            >
              Explore stays
            </button>
          </div>
        ) : (
          <div className="experience-grid saved-grid">
            {savedProperties.map((property) => (
              <PropertyCard
                key={property.id}
                property={property}
                saved
                onOpen={() => onOpenProperty(String(property.id))}
                onToggleSave={() => onToggleSaved(property.id)}
              />
            ))}
          </div>
        )}
      </section>
    </AppShell>
  )
}

export default SavedPage
