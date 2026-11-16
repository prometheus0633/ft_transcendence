import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { placeLabel, usePlaces, type PlaceState } from '../hooks/usePlaces'
import { useI18n } from '../i18n'
import type { Property } from '../services/propertyService'
import { BENGUERIR_CENTER } from '../utils/geocode'
import { createBaseMap } from '../utils/leafletMap'
import { formatMoney, getPricePerNight, getPropertyCover } from '../utils/property'
import { formatRating, toRating } from '../utils/rating'
import Icon from './Icon'

type BenguerirMapProps = {
  properties: Property[]
  onOpenProperty?: (propertyId: string) => void
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

function BenguerirMap({ properties, onOpenProperty }: BenguerirMapProps) {
  const { t } = useI18n()
  const places = usePlaces(properties)
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markersRef = useRef(new Map<string, L.Marker>())
  const fittedRef = useRef('')
  const [activeId, setActiveId] = useState<string | null>(null)
  const openRef = useRef(onOpenProperty)
  const tRef = useRef(t)
  useEffect(() => {
    openRef.current = onOpenProperty
    tRef.current = t
  })

  useEffect(() => {
    if (!containerRef.current) return
    const map = createBaseMap(containerRef.current, { scrollWheelZoom: false })
    // Wheel zoom only after the user has engaged with the map, so scrolling
    // the page never gets trapped.
    map.on('click focus', () => map.scrollWheelZoom.enable())
    map.on('mouseout', () => map.scrollWheelZoom.disable())
    mapRef.current = map
    const markers = markersRef.current
    return () => {
      markers.clear()
      map.remove()
      mapRef.current = null
    }
  }, [])

  const located = useMemo(
    () =>
      properties.flatMap((property) => {
        const state = places[String(property.id)]
        return state?.status === 'found' ? [{ property, place: state.place }] : []
      }),
    [properties, places],
  )

  // Price pins, rebuilt when the set of located stays changes.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const markers = markersRef.current
    const wanted = new Set(located.map(({ property }) => String(property.id)))

    for (const [id, marker] of markers) {
      if (!wanted.has(id)) {
        marker.remove()
        markers.delete(id)
      }
    }

    for (const { property, place } of located) {
      const id = String(property.id)
      if (markers.has(id)) continue

      const pin = element('span', 'map-pin', formatMoney(getPricePerNight(property), property.currency))
      const icon = L.divIcon({ className: 'map-pin-anchor', html: pin, iconSize: [0, 0] })
      const marker = L.marker([place.lat, place.lon], { icon, riseOnHover: true, keyboard: true, title: property.title })

      const card = element('div', 'map-popup')
      const cover = getPropertyCover(property)
      if (cover) {
        const img = element('img', 'map-popup-photo')
        img.src = cover
        img.alt = ''
        card.append(img)
      }
      const body = element('div', 'map-popup-body')
      body.append(element('strong', undefined, property.title))
      const label = placeLabel(place)
      if (label) body.append(element('span', 'map-popup-place', label))
      const score = toRating(property.ratingAverage)
      const meta = element('span', 'map-popup-meta')
      meta.append(element('b', undefined, formatMoney(getPricePerNight(property), property.currency)))
      if (score !== null && Number(property.reviewCount ?? 0) > 0) {
        meta.append(element('span', 'map-popup-score', `★ ${formatRating(score)}`))
      }
      body.append(meta)
      const open = element('button', 'map-popup-open', tRef.current('common.viewStay'))
      open.type = 'button'
      open.addEventListener('click', () => openRef.current?.(id))
      body.append(open)
      card.append(body)

      marker.bindPopup(card, { closeButton: false, offset: [0, -18], className: 'map-popup-shell', maxWidth: 260 })
      marker.on('mouseover', () => setActiveId(id))
      marker.on('mouseout', () => setActiveId((current) => (current === id ? null : current)))
      marker.addTo(map)
      markers.set(id, marker)
    }

    // Frame the pins once per distinct set, not on every hover.
    const key = [...wanted].sort().join(',')
    if (key && key !== fittedRef.current) {
      fittedRef.current = key
      const bounds = L.latLngBounds(located.map(({ place }) => [place.lat, place.lon] as [number, number]))
      map.fitBounds(bounds.pad(0.25), { maxZoom: 16, animate: true })
    }
  }, [located])

  useEffect(() => {
    for (const [id, marker] of markersRef.current) {
      const active = id === activeId
      marker.getElement()?.querySelector('.map-pin')?.classList.toggle('active', active)
      marker.setZIndexOffset(active ? 1000 : 0)
    }
  }, [activeId, located])

  function focusStay(id: string) {
    const marker = markersRef.current.get(id)
    const map = mapRef.current
    if (!marker || !map) return
    // Open once the flight ends so Leaflet can pan the card fully into view.
    map.once('moveend', () => marker.openPopup())
    map.flyTo(marker.getLatLng(), Math.max(map.getZoom(), 16), { duration: 0.6 })
  }

  function fitAll() {
    const map = mapRef.current
    if (!map) return
    if (located.length === 0) {
      map.flyTo(BENGUERIR_CENTER, 14, { duration: 0.6 })
      return
    }
    const bounds = L.latLngBounds(located.map(({ place }) => [place.lat, place.lon] as [number, number]))
    map.flyToBounds(bounds.pad(0.25), { maxZoom: 16, duration: 0.6 })
  }

  const locatingCount = properties.filter(
    (property) => (places[String(property.id)]?.status ?? 'locating') === 'locating',
  ).length

  function statusLine(state: PlaceState | undefined) {
    if (!state || state.status === 'locating') {
      return <small className="map-place locating">{t('map.locating')}</small>
    }
    if (state.status === 'missing') {
      return <small className="map-place missing">{t('map.notFound')}</small>
    }
    const label = placeLabel(state.place)
    return (
      <small className="map-place">
        <Icon name="pin" size={12} />
        {label ? t('map.near', { place: label }) : t('map.inBenguerir')}
      </small>
    )
  }

  return (
    <section className="location-map-section" aria-labelledby="location-map-title">
      <div className="section-heading">
        <div>
          <p className="explore-eyebrow">{t('map.eyebrow')}</p>
          <h2 id="location-map-title">{t('map.title')}</h2>
        </div>
        <span className="map-progress" aria-live="polite">
          {locatingCount > 0
            ? t('map.locatingCount', { count: locatingCount })
            : t('map.placedCount', { count: located.length, total: properties.length })}
        </span>
      </div>
      <div className="location-map-layout">
        <div className="location-map-canvas">
          <div className="location-map" ref={containerRef} role="region" aria-label={t('map.iframeTitle')} />
          <button className="map-fit-button" type="button" onClick={fitAll}>
            <Icon name="navigation" size={14} /> {t('map.fitAll')}
          </button>
        </div>
        <div className="location-map-list">
          <strong>{t('map.apartments', { count: properties.length })}</strong>
          {properties.length === 0 ? (
            <p>{t('map.noMatches')}</p>
          ) : (
            <ul>
              {properties.map((property) => {
                const id = String(property.id)
                const state = places[id]
                const found = state?.status === 'found'
                return (
                  <li
                    key={property.id}
                    className={activeId === id ? 'active' : undefined}
                    onPointerEnter={() => setActiveId(id)}
                    onPointerLeave={() => setActiveId((current) => (current === id ? null : current))}
                  >
                    <button
                      className="map-list-button"
                      type="button"
                      onClick={() => (found ? focusStay(id) : onOpenProperty?.(id))}
                      onFocus={() => setActiveId(id)}
                    >
                      <span className="map-list-title">{property.title}</span>
                      {statusLine(state)}
                      <span className="map-list-price">
                        {formatMoney(getPricePerNight(property), property.currency)}
                      </span>
                    </button>
                    {onOpenProperty && (
                      <button
                        className="map-list-open"
                        type="button"
                        aria-label={t('card.viewDetails', { title: property.title })}
                        onClick={() => onOpenProperty(id)}
                      >
                        <Icon name="chevronRight" size={15} />
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  )
}

export default BenguerirMap
