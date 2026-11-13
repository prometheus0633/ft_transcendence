import { useMemo } from 'react'
import AppShell, { type ShellSection } from '../components/AppShell'
import PropertyCard, { PropertyCardSkeleton } from '../components/PropertyCard'
import { useLiveResource } from '../hooks/useLiveResource'
import { useI18n } from '../i18n'
import { listProperties } from '../services/propertyService'
import type { AuthUser } from '../services/authService'
import '../App.css'
import Icon from '../components/Icon'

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
  const { t } = useI18n()
  const { data, error, isLoading, reload } = useLiveResource(() => listProperties(), {
    fallbackError: t('saved.loadFailed'),
    liveEvents: ['property.approved', 'property.rejected', 'property.unpublished'],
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
            <p className="explore-eyebrow">{t('saved.eyebrow')}</p>
            <h1>{t('saved.title')}</h1>
            <p className="explore-intro">{t('saved.intro')}</p>
          </div>
          <button className="host-button" type="button" onClick={() => onNavigate('explore')}>
            {t('common.browseStays')}
          </button>
        </div>

        {unavailableCount > 0 && (
          <p className="explore-intro saved-note">
            {t('saved.unavailable', { count: unavailableCount })}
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
            <h3>{t('saved.loadFailedTitle')}</h3>
            <p>{error}</p>
            <button
              className="host-button empty-state-action"
              type="button"
              onClick={() => void reload()}
            >
              {t('common.tryAgain')}
            </button>
          </div>
        ) : savedProperties.length === 0 ? (
          <div className="empty-state saved-empty">
            <span aria-hidden="true"><Icon name="heart" size={26} /></span>
            <h3>{t('saved.emptyTitle')}</h3>
            <p>{t('saved.emptyBody')}</p>
            <button
              className="host-button empty-state-action"
              type="button"
              onClick={() => onNavigate('explore')}
            >
              {t('saved.exploreStays')}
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
