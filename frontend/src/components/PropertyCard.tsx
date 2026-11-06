import type { Property } from '../services/propertyService'
import PropertyImage from './PropertyImage'
import { formatMoney, getPricePerNight, getPropertyCover } from '../utils/property'

type PropertyCardProps = {
  property: Property
  saved: boolean
  onOpen: () => void
  onToggleSave: () => void
}

function PropertyCard({ property, saved, onOpen, onToggleSave }: PropertyCardProps) {
  const cover = getPropertyCover(property)
  const price = formatMoney(getPricePerNight(property), property.currency)
  const guests = property.maxGuests

  return (
    <article className="experience-card">
      <div className="experience-art">
        <button
          className="property-image-button"
          type="button"
          onClick={onOpen}
          aria-label={`View details for ${property.title}`}
        >
          <PropertyImage src={cover} alt={property.title} />
        </button>
        <button
          className={saved ? 'save-button saved' : 'save-button'}
          type="button"
          aria-label={saved ? `Remove ${property.title} from saved` : `Save ${property.title}`}
          aria-pressed={saved}
          onClick={onToggleSave}
        >
          {saved ? '♥' : '♡'}
        </button>
      </div>
      <div className="experience-details">
        <p className="card-category">{property.propertyType ?? 'Entire stay'}</p>
        <h3>{property.title}</h3>
        <div className="card-meta">
          <span>⌖ {property.address}</span>
          <span>★ Up to {guests} {guests === 1 ? 'guest' : 'guests'}</span>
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

export default PropertyCard
