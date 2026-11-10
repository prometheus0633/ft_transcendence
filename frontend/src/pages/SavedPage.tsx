import { useMemo } from 'react'
import AppShell, { type ShellSection } from '../components/AppShell'
import PropertyCard, { PropertyCardSkeleton } from '../components/PropertyCard'
import { useLiveResource } from '../hooks/useLiveResource'
import { listProperties } from '../services/propertyService'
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
  const { data, error, isLoading, reload } = useLiveResource(() => listProperties(), {
    fallbackError: 'Unable to load your saved stays right now.',
  })
  const properties = useMemo(() => data ?? [], [data])

  const savedProperties = useMemo(
    () => properties.filter((property) => savedIds.includes(String(property.id))),
    [properties, savedIds],
  )
  // Saved ids whose stay was unpublished or removed since it was saved.
  const unavailableCount = isLoading || error ? 0 : savedIds.length - savedProperties.length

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

        {unavailableCount > 0 && (
          <p className="explore-intro saved-note">
            {unavailableCount} saved {unavailableCount === 1 ? 'stay is' : 'stays are'} no longer
            published and {unavailableCount === 1 ? 'is' : 'are'} hidden.
          </p>
        )}

        {isLoading ? (
          <div className="experience-grid saved-grid" aria-busy="true">
            {Array.from({ length: Math.min(Math.max(savedIds.length, 1), 4) }, (_, index) => (
              <PropertyCardSkeleton key={index} />
            ))}
          </div>
        ) : error ? (
          <div className="empty-state saved-empty">
            <span aria-hidden="true">!</span>
            <h3>Saved stays could not be loaded</h3>
            <p>{error}</p>
            <button
              className="host-button empty-state-action"
              type="button"
              onClick={() => void reload()}
            >
              Try again
            </button>
          </div>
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
            {savedProperties.map((property, index) => (
              <PropertyCard
                key={property.id}
                property={property}
                index={index}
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
