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

export type PropertyUpdateInput = Partial<CreatePropertyInput> & {
}

export function listProperties() {
  return apiRequest<Property[]>('/properties')
}

export function listOwnedProperties() {
  return apiRequest<Property[]>('/users/me/properties')
}

export function getProperty(id: string | number) {
  return apiRequest<Property>(`/properties/${id}`)
}

export function createProperty(input: CreatePropertyInput) {
  return apiRequest<Property>('/properties', { method: 'POST', body: input })
}

export function addPropertyImage(
  id: string | number,
  imageUrl: string,
  displayOrder?: number,
) {
  return apiRequest<Property>(`/properties/${id}/images`, {
    method: 'POST',
    body: { imageUrl, displayOrder },
  })
}

export function addPropertyAvailability(
  id: string | number,
  availableFrom: string,
  availableTo: string,
) {
  return apiRequest<Property>(`/properties/${id}/availability`, {
    method: 'POST',
    body: { availableFrom, availableTo },
  })
}

export function updateProperty(id: string | number, input: PropertyUpdateInput) {
  return apiRequest<Property>(`/properties/${id}`, { method: 'PATCH', body: input })
}

export function deleteProperty(id: string | number) {
  return apiRequest<void>(`/properties/${id}`, { method: 'DELETE' })
}

export function publishProperty(id: string | number) {
  return apiRequest<Property>(`/properties/${id}/publish`, { method: 'POST' })
}

export function unpublishProperty(id: string | number) {
  return apiRequest<Property>(`/properties/${id}/unpublish`, { method: 'POST' })
}
