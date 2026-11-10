import type { Property } from '../services/propertyService'

type BenguerirMapProps = {
  properties: Property[]
  onOpenProperty?: (propertyId: string) => void
}

const BENGUERIR_LATITUDE = 32.2514
const BENGUERIR_LONGITUDE = -7.9536
const BENGUERIR_MAP_URL =
  'https://www.openstreetmap.org/export/embed.html?bbox=-7.99%2C32.22%2C-7.91%2C32.28&layer=mapnik&marker=32.2514%2C-7.9536'

function BenguerirMap({ properties, onOpenProperty }: BenguerirMapProps) {
  return (
    <section className="location-map-section" aria-labelledby="location-map-title">
      <div className="section-heading">
        <div>
          <p className="explore-eyebrow">STAYS IN BENGUERIR</p>
          <h2 id="location-map-title">Find your stay on the map</h2>
        </div>
        <a
          className="map-open-link"
          href={`https://www.openstreetmap.org/?mlat=${BENGUERIR_LATITUDE}&mlon=${BENGUERIR_LONGITUDE}#map=13/${BENGUERIR_LATITUDE}/${BENGUERIR_LONGITUDE}`}
          target="_blank"
          rel="noreferrer"
        >
          Open larger map ↗
        </a>
      </div>
      <div className="location-map-layout">
        <iframe
          className="location-map"
          title="Map of apartments in Benguerir"
          src={BENGUERIR_MAP_URL}
          loading="lazy"
        />
        <div className="location-map-list">
          <strong>{properties.length} {properties.length === 1 ? 'apartment' : 'apartments'}</strong>
          {properties.length === 0 ? (
            <p>No apartments match the current filters.</p>
          ) : (
            <ul>
              {properties.map((property) => (
                <li key={property.id}>
                  {onOpenProperty ? (
                    <button
                      className="map-list-button"
                      type="button"
                      onClick={() => onOpenProperty(String(property.id))}
                    >
                      <span>{property.title}</span>
                      <small>{property.address}</small>
                    </button>
                  ) : (
                    <>
                      <span>{property.title}</span>
                      <small>{property.address}</small>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  )
}

export default BenguerirMap
