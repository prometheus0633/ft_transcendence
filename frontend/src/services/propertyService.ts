import { apiRequest } from '../api/client'

export type Property = {
  id: string | number
  hostId?: string
  title: string
  description?: string
  address: string
  pricePerNight: number
  maxGuests: number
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
}

export type PropertyUpdateInput = Partial<CreatePropertyInput> & {
  availability?: Array<{ startDate: string; endDate: string }>
}

export function listProperties() {
  return apiRequest<Property[]>('/properties')
}

export function getProperty(id: string | number) {
  return apiRequest<Property>(`/properties/${id}`)
}

export function createProperty(input: CreatePropertyInput) {
  return apiRequest<Property>('/properties', { method: 'POST', body: input })
}

export function updateProperty(id: string | number, input: PropertyUpdateInput) {
  return apiRequest<Property>(`/properties/${id}`, { method: 'PATCH', body: input })
}

export function deleteProperty(id: string | number) {
  return apiRequest<void>(`/properties/${id}`, { method: 'DELETE' })
}
