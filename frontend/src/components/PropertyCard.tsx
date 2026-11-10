import type { CSSProperties } from 'react'
import type { Property } from '../services/propertyService'
import PropertyImage from './PropertyImage'
import {
  formatMoney,
  getPricePerNight,
  getPropertyAvailability,
  getPropertyImages,
  todayInputValue,
} from '../utils/property'

type PropertyCardProps = {
  property: Property
  saved: boolean
  /** Position in the grid; staggers the entrance animation. */
  index?: number
  onOpen: () => void
  onToggleSave: () => void
}

function PropertyCard({ property, saved, index = 0, onOpen, onToggleSave }: PropertyCardProps) {
  const images = getPropertyImages(property)
  const price = formatMoney(getPricePerNight(property), property.currency)
  const guests = property.maxGuests
  const today = todayInputValue()
  const isOpenNow = getPropertyAvailability(property).some(
    (range) => range.startDate <= today && range.endDate > today,
  )

  return (
    <article
      className="experience-card"
      style={{ '--card-index': Math.min(index, 11) } as CSSProperties}
    >
      <div className="experience-art">
        <button
          className="property-image-button"
          type="button"
          onClick={onOpen}
          aria-label={`View details for ${property.title}`}
        >
          <PropertyImage src={images[0] ?? ''} alt={property.title} />
        </button>
        {isOpenNow && <span className="card-badge">Available now</span>}
        {images.length > 1 && (
          <span className="card-photo-count" aria-label={`${images.length} photos`}>
            ▣ {images.length}
          </span>
        )}
        <button
          className={saved ? 'save-button saved' : 'save-button'}
          type="button"
          aria-label={saved ? `Remove ${property.title} from saved` : `Save ${property.title}`}
          aria-pressed={saved}
          onClick={onToggleSave}
        >
          {/* Re-keying replays the pop animation each time the state flips. */}
          <span className="save-button-heart" key={saved ? 'saved' : 'unsaved'}>
            {saved ? '♥' : '♡'}
          </span>
        </button>
      </div>
      <div className="experience-details">
        <p className="card-category">{property.propertyType ?? 'Entire stay'}</p>
        <h3>{property.title}</h3>
        <div className="card-meta">
          <span>⌖ {property.address}</span>
          <span>
            ★ Up to {guests} {guests === 1 ? 'guest' : 'guests'}
          </span>
        </div>
        <div className="card-footer">
          <strong>
            {price} <small>/ night</small>
          </strong>
          <button className="book-button" type="button" onClick={onOpen}>
            View stay
          </button>
        </div>
      </div>
    </article>
  )
}

/** Placeholder shown while the catalog loads, so the layout does not jump. */
export function PropertyCardSkeleton() {
  return (
    <div className="experience-card skeleton-card" aria-hidden="true">
      <div className="experience-art skeleton-block" />
      <div className="experience-details">
        <span className="skeleton-line short" />
        <span className="skeleton-line" />
        <span className="skeleton-line medium" />
        <span className="skeleton-line short" />
      </div>
    </div>
  )
}

export default PropertyCard
