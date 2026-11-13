import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n'
import type { Property } from '../services/propertyService'
import { formatMoney, getPricePerNight } from '../utils/property'
import { formatRating, toRating } from '../utils/rating'

/** Counts up to `target` when it first appears, then follows later changes. */
function useCountUp(target: number, duration = 900) {
  const [value, setValue] = useState(0)
  const fromRef = useRef(0)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      fromRef.current = target
      const frame = requestAnimationFrame(() => setValue(target))
      return () => cancelAnimationFrame(frame)
    }
    const from = fromRef.current
    const start = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - progress, 3)
      setValue(from + (target - from) * eased)
      if (progress < 1) frame = requestAnimationFrame(tick)
      else fromRef.current = target
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target, duration])

  return value
}

/** Live numbers from the catalog, shown under the explore headline. */
function HeroStats({ properties, isLoading }: { properties: Property[]; isLoading: boolean }) {
  const { t } = useI18n()
  const prices = properties.map(getPricePerNight).filter((price) => price > 0)
  const lowest = prices.length ? Math.min(...prices) : 0
  const rated = properties
    .map((property) => ({ score: toRating(property.ratingAverage), count: Number(property.reviewCount ?? 0) }))
    .filter((entry): entry is { score: number; count: number } => entry.score !== null && entry.count > 0)
  const reviewTotal = rated.reduce((sum, entry) => sum + entry.count, 0)
  const weighted = reviewTotal
    ? rated.reduce((sum, entry) => sum + entry.score * entry.count, 0) / reviewTotal
    : 0

  const stays = useCountUp(isLoading ? 0 : properties.length)
  const fromPrice = useCountUp(isLoading ? 0 : lowest)
  const score = useCountUp(isLoading ? 0 : weighted)
  const currency = properties[0]?.currency

  return (
    <dl className="hero-stats" aria-busy={isLoading}>
      <div>
        <dt>{t('explore.statStays')}</dt>
        <dd>{Math.round(stays)}</dd>
      </div>
      <div>
        <dt>{t('explore.statFrom')}</dt>
        <dd>{lowest ? formatMoney(Math.round(fromPrice), currency) : '—'}</dd>
      </div>
      <div>
        <dt>{t('explore.statRating')}</dt>
        <dd>
          {reviewTotal ? (
            <>
              {formatRating(score)}
              <small> · {t('reviews.count', { count: reviewTotal })}</small>
            </>
          ) : (
            '—'
          )}
        </dd>
      </div>
    </dl>
  )
}

export default HeroStats
