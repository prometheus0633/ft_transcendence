import type { CSSProperties } from 'react'
import type { PlaceState } from '../hooks/usePlaces'
import { useI18n } from '../i18n'
import type { Property } from '../services/propertyService'
import { formatMoney, getPricePerNight } from '../utils/property'
import Icon from './Icon'

type NeighbourhoodStripProps = {
  properties: Property[]
  places: Record<string, PlaceState>
  active: string | null
  onPick: (area: string | null) => void
}

/**
 * "Explore by neighbourhood": one tile per area the map lookup found, with the
 * number of stays and the lowest nightly price there. Picking one filters the
 * feed; picking it again clears the filter.
 */
function NeighbourhoodStrip({ properties, places, active, onPick }: NeighbourhoodStripProps) {
  const { t } = useI18n()

  const areas = new Map<string, { count: number; from: number; currency?: string }>()
  for (const property of properties) {
    const state = places[String(property.id)]
    if (state?.status !== 'found' || !state.place.area) continue
    const price = getPricePerNight(property)
    const entry = areas.get(state.place.area)
    if (entry) {
      entry.count += 1
      if (price > 0 && price < entry.from) entry.from = price
    } else {
      areas.set(state.place.area, { count: 1, from: price > 0 ? price : Infinity, currency: property.currency })
    }
  }

  const tiles = [...areas.entries()].sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))
  if (tiles.length < 2 && !active) return null

  return (
    <section className="hood-strip" aria-labelledby="hood-strip-title">
      <div className="hood-strip-head">
        <h2 id="hood-strip-title">{t('explore.byArea')}</h2>
        {active && (
          <button className="hood-clear" type="button" onClick={() => onPick(null)}>
            {t('common.clear')} <span aria-hidden="true">×</span>
          </button>
        )}
      </div>
      <div className="hood-scroller">
        {tiles.map(([area, info], index) => (
          <button
            key={area}
            type="button"
            className={active === area ? 'hood-tile active' : 'hood-tile'}
            aria-pressed={active === area}
            style={{ '--hood-hue': (index * 47) % 360 } as CSSProperties}
            onClick={() => onPick(active === area ? null : area)}
          >
            <span className="hood-tile-art" aria-hidden="true">
              <Icon name="layers" size={18} />
            </span>
            <span className="hood-tile-copy">
              <strong>{area}</strong>
              <small>
                {t('common.stays', { count: info.count })}
                {Number.isFinite(info.from) && ` · ${t('explore.fromPrice', { price: formatMoney(info.from, info.currency) })}`}
              </small>
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}

export default NeighbourhoodStrip
