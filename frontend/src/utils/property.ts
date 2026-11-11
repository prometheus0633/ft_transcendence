import { getLocale, translate } from '../i18n'
import type { Property } from '../services/propertyService'

export type AvailabilityRange = { startDate: string; endDate: string }

// The property service returns images as `{ id, imageUrl, displayOrder }`, but
// older rows can be plain URLs and failed saves have written empty values.
// Normalising here keeps every screen consistent.
type ImageLike = string | { imageUrl?: unknown; url?: unknown } | null | undefined

function toImageUrl(image: ImageLike): string | null {
  if (typeof image === 'string') {
    const value = image.trim()
    return value ? value : null
  }
  if (image && typeof image === 'object') {
    const candidate = image.imageUrl ?? image.url
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim()
    }
  }
  return null
}

export function getPropertyImages(property: Pick<Property, 'images'> | null | undefined) {
  return (property?.images ?? []).flatMap((image) => {
    const url = toImageUrl(image as ImageLike)
    return url ? [url] : []
  })
}

export type PropertyPhoto = { id: string | null; url: string }

/** Photos with their server ids, for screens that manage individual photos. */
export function getPropertyPhotos(
  property: Pick<Property, 'images'> | null | undefined,
): PropertyPhoto[] {
  return (property?.images ?? []).flatMap((image) => {
    const url = toImageUrl(image as ImageLike)
    if (!url) return []
    const id =
      image && typeof image === 'object' && typeof (image as { id?: unknown }).id === 'string'
        ? (image as { id: string }).id
        : null
    return [{ id, url }]
  })
}

export function getPropertyCover(property: Pick<Property, 'images'> | null | undefined) {
  return getPropertyImages(property)[0] ?? ''
}

export function getPropertyAvailability(property: Property | null | undefined): AvailabilityRange[] {
  return (property?.availability ?? []).flatMap((entry) => {
    if (typeof entry !== 'object' || entry === null) return []
    const value = entry as {
      startDate?: unknown
      endDate?: unknown
      availableFrom?: unknown
      availableTo?: unknown
    }
    const startDate = value.startDate ?? value.availableFrom
    const endDate = value.endDate ?? value.availableTo
    return typeof startDate === 'string' && typeof endDate === 'string'
      ? [{ startDate, endDate }]
      : []
  })
}

export function getPricePerNight(property: Property) {
  const price = Number(property.pricePerNight)
  return Number.isFinite(price) ? price : 0
}

export function formatMoney(value: number, currency = 'MAD') {
  try {
    return new Intl.NumberFormat(getLocale(), {
      style: 'currency',
      currency,
      maximumFractionDigits: Number.isInteger(value) ? 0 : 2,
    }).format(value)
  } catch {
    return `${currency} ${value}`
  }
}

export function formatDate(value?: string) {
  if (!value) return translate('errors.dateUnavailable')
  const date = new Date(value.length > 10 ? value : `${value}T12:00:00`)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(getLocale(), { dateStyle: 'medium' }).format(date)
}

export function todayInputValue() {
  return toInputValue(new Date())
}

export function addDaysInput(value: string, days: number) {
  const date = new Date(`${value}T12:00:00`)
  if (Number.isNaN(date.getTime())) return value
  date.setDate(date.getDate() + days)
  return toInputValue(date)
}

export function nightsBetween(start: string, end: string) {
  const from = new Date(`${start}T00:00:00`).getTime()
  const to = new Date(`${end}T00:00:00`).getTime()
  if (Number.isNaN(from) || Number.isNaN(to) || to <= from) return 0
  return Math.round((to - from) / (1000 * 60 * 60 * 24))
}

export function coversRange(
  availability: AvailabilityRange[],
  start: string,
  end: string,
) {
  if (!start || !end) return false
  return availability.some((range) => range.startDate <= start && range.endDate >= end)
}

function toInputValue(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
