import { apiRequest } from '../api/client'

export type Booking = {
  id: string | number
  propertyId?: string | number
  propertyTitle?: string
  title?: string
  date?: string
  bookingDate?: string
  cancelledAt?: string
  createdAt?: string
  status: string
  [key: string]: unknown
}

export type CreateBookingInput = {
  propertyId: string | number
  date: string
  guests?: number
}

export function listBookings() {
  return apiRequest<Booking[]>('/bookings')
}

export function getBooking(id: string | number) {
  return apiRequest<Booking>(`/bookings/${id}`)
}

export function createBooking(input: CreateBookingInput) {
  return apiRequest<Booking>('/bookings', { method: 'POST', body: input })
}

export function cancelBooking(id: string | number) {
  return apiRequest<Booking>(`/bookings/${id}/cancel`, { method: 'POST' })
}
