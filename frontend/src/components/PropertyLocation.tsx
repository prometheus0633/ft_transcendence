import { useEffect, useMemo, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { placeLabel, usePlaces } from '../hooks/usePlaces'
import { useI18n } from '../i18n'
import type { Property } from '../services/propertyService'
import { createBaseMap } from '../utils/leafletMap'
import Icon from './Icon'

/**
 * "Where you'll be": a calm map with a soft circle around the closest street
 * or neighbourhood, rather than a precise pin on someone's front door.
 */
function PropertyLocation({ property }: { property: Property }) {
  const { t } = useI18n()
  const list = useMemo(() => [property], [property])
  const state = usePlaces(list)[String(property.id)]
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const place = state?.status === 'found' ? state.place : null

  useEffect(() => {
    if (!containerRef.current || !place) return
    const map = createBaseMap(containerRef.current, {
      center: [place.lat, place.lon],
      zoom: place.precision === 'street' ? 16 : 15,
      scrollWheelZoom: false,
    })
    const radius = place.precision === 'street' ? 160 : 380
    L.circle([place.lat, place.lon], {
      radius,
      className: 'location-area',
      weight: 1.5,
    }).addTo(map)
    L.marker([place.lat, place.lon], {
      icon: L.divIcon({ className: 'map-pin-anchor', html: '<span class="location-dot"></span>', iconSize: [0, 0] }),
      interactive: false,
      keyboard: false,
    }).addTo(map)
    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
    }
  }, [place])

  const label = place ? placeLabel(place) : ''

  return (
    <section className="property-location-section" aria-labelledby="where-title">
      <div className="property-location-head">
        <h2 id="where-title">{t('map.whereTitle')}</h2>
        <p>
          <Icon name="pin" size={15} />
          {!state || state.status === 'locating'
            ? t('map.locating')
            : place
              ? label
                ? t('map.near', { place: label })
                : t('map.inBenguerir')
              : property.address}
        </p>
      </div>
      {state?.status === 'missing' ? (
        <div className="property-location-empty">{t('map.notFoundLong')}</div>
      ) : (
        <div className={place ? 'property-location-map ready' : 'property-location-map'}>
          <div ref={containerRef} className="property-location-canvas" role="region" aria-label={t('map.whereTitle')} />
          {place && <span className="property-location-note">{t('map.approx')}</span>}
        </div>
      )}
    </section>
  )
}

export default PropertyLocation
