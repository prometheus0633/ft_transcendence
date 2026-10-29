import { apiRequest } from '../api/client'

export type Property = {
  id: string | number
  title: string
  description?: string
  location?: string
  price?: number
  [key: string]: unknown
}

export type PropertyInput = Omit<Property, 'id'>

export function listProperties() {
  return apiRequest<Property[]>('/properties')
}

export function getProperty(id: string | number) {
  return apiRequest<Property>(`/properties/${id}`)
}

export function createProperty(input: PropertyInput) {
  return apiRequest<Property>('/properties', { method: 'POST', body: input })
}

export function updateProperty(id: string | number, input: Partial<PropertyInput>) {
  return apiRequest<Property>(`/properties/${id}`, { method: 'PATCH', body: input })
}

export function deleteProperty(id: string | number) {
  return apiRequest<void>(`/properties/${id}`, { method: 'DELETE' })
}
