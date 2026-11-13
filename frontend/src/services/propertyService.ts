import { apiRequest } from '../api/client'

export type Property = {
  id: string | number
  ownerId?: string
  hostId?: string
  title: string
  description?: string
  address: string
  pricePerNight: number
  maxGuests: number
  propertyType?: string
  bedrooms?: number
  bathrooms?: number
  cleaningFee?: number
  currency?: string
  checkInTime?: string
  checkOutTime?: string
  instantBooking?: boolean
  cancellationPolicy?: string
  amenities?: string[]
  status?: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED' | string
  images?: unknown[]
  availability?: unknown[]
  /** Average guest score (1–5), null until the first review. */
  ratingAverage?: number | string | null
  reviewCount?: number
  /** Admin's reason when a listing was declined or taken down. */
  moderationNote?: string | null
  submittedAt?: string | null
  moderatedAt?: string | null
  createdAt?: string
  updatedAt?: string
  [key: string]: unknown
}

export type CreatePropertyInput = {
  title: string
  description: string
  address: string
  pricePerNight: number
  maxGuests: number
  images: string[]
  availability?: Array<{
    availableFrom: string
    availableTo: string
  }>
  propertyType?: string
  bedrooms?: number
  bathrooms?: number
  cleaningFee?: number
  currency?: string
  checkInTime?: string
  checkOutTime?: string
  instantBooking?: boolean
  cancellationPolicy?: string
  amenities?: string[]
}

export type PropertyUpdateInput = Partial<
  Pick<CreatePropertyInput, 'title' | 'description' | 'address' | 'pricePerNight' | 'maxGuests'>
>

// Several screens need the public catalog (explore, saved, bookings,
// messages). A short-lived shared copy stops every navigation from downloading
// it again; anything that changes a listing invalidates it.
const CATALOG_TTL_MS = 15_000
let catalog: { loadedAt: number; request: Promise<Property[]> } | null = null

export function invalidatePropertyCatalog() {
  catalog = null
}

export function listProperties(options: { fresh?: boolean } = {}) {
  if (!options.fresh && catalog && Date.now() - catalog.loadedAt < CATALOG_TTL_MS) {
    return catalog.request
  }

  const request = apiRequest<Property[]>('/properties')
  const entry = { loadedAt: Date.now(), request }
  catalog = entry
  request.catch(() => {
    if (catalog === entry) catalog = null
  })
  return request
}

async function changingCatalog<T>(request: Promise<T>) {
  try {
    return await request
  } finally {
    invalidatePropertyCatalog()
  }
}

export function listOwnedProperties() {
  return apiRequest<Property[]>('/users/me/properties')
}

export function getProperty(id: string | number) {
  return apiRequest<Property>(`/properties/${id}`)
}

export function createProperty(input: CreatePropertyInput) {
  return changingCatalog(apiRequest<Property>('/properties', { method: 'POST', body: input }))
}

export function addPropertyImage(
  id: string | number,
  imageUrl: string,
  displayOrder?: number,
) {
  return changingCatalog(
    apiRequest<Property>(`/properties/${id}/images`, {
      method: 'POST',
      body: { imageUrl, displayOrder },
    }),
  )
}

export function removePropertyImage(id: string | number, imageId: string) {
  return changingCatalog(
    apiRequest<Property>(`/properties/${id}/images/${imageId}`, { method: 'DELETE' }),
  )
}

export function addPropertyAvailability(
  id: string | number,
  availableFrom: string,
  availableTo: string,
) {
  return changingCatalog(
    apiRequest<Property>(`/properties/${id}/availability`, {
      method: 'POST',
      body: { availableFrom, availableTo },
    }),
  )
}

export function updateProperty(id: string | number, input: PropertyUpdateInput) {
  return changingCatalog(apiRequest<Property>(`/properties/${id}`, { method: 'PATCH', body: input }))
}

export function deleteProperty(id: string | number) {
  return changingCatalog(apiRequest<void>(`/properties/${id}`, { method: 'DELETE' }))
}

export function publishProperty(id: string | number) {
  return changingCatalog(apiRequest<Property>(`/properties/${id}/publish`, { method: 'POST' }))
}

export function unpublishProperty(id: string | number) {
  return changingCatalog(apiRequest<Property>(`/properties/${id}/unpublish`, { method: 'POST' }))
}

// ---- Advanced search (server-side filters, sorting, pagination) ----------

export type SearchSort = 'newest' | 'price_asc' | 'price_desc' | 'rating' | 'guests'

export type PropertySearchParams = {
  q?: string
  minPrice?: number
  maxPrice?: number
  guests?: number
  checkIn?: string
  checkOut?: string
  availableOn?: string
  sort: SearchSort
  page: number
  size: number
}

export type PropertySearchPage = {
  items: Property[]
  total: number
  page: number
  size: number
  totalPages: number
}

export function searchProperties(params: PropertySearchParams) {
  const query = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') query.set(key, String(value))
  })
  return apiRequest<PropertySearchPage>(`/properties/search?${query.toString()}`, {
    redirectOnUnauthorized: false,
  })
}
