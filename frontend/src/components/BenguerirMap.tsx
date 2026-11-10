import { useI18n } from '../i18n'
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
  const { t } = useI18n()
  return (
    <section className="location-map-section" aria-labelledby="location-map-title">
      <div className="section-heading">
        <div>
          <p className="explore-eyebrow">{t('map.eyebrow')}</p>
          <h2 id="location-map-title">{t('map.title')}</h2>
        </div>
        <a
          className="map-open-link"
          href={`https://www.openstreetmap.org/?mlat=${BENGUERIR_LATITUDE}&mlon=${BENGUERIR_LONGITUDE}#map=13/${BENGUERIR_LATITUDE}/${BENGUERIR_LONGITUDE}`}
          target="_blank"
          rel="noreferrer"
        >
          {t('map.openLarger')}
        </a>
      </div>
      <div className="location-map-layout">
        <iframe
          className="location-map"
          title={t('map.iframeTitle')}
          src={BENGUERIR_MAP_URL}
          loading="lazy"
        />
        <div className="location-map-list">
          <strong>{t('map.apartments', { count: properties.length })}</strong>
          {properties.length === 0 ? (
            <p>{t('map.noMatches')}</p>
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
