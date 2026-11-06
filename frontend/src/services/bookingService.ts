import { apiRequest } from '../api/client'

export type Booking = {
  id: string | number
  propertyId?: string | number
  checkIn?: string
  checkOut?: string
  date?: string
  bookingDate?: string
  cancelledAt?: string
  guestCount?: number
  nights?: number
  totalAmount?: number
  propertyTitle?: string
  title?: string
  createdAt?: string
  status: string
  [key: string]: unknown
}

export type CreateBookingInput = {
  propertyId: string | number
  checkIn: string
  checkOut: string
  guestCount: number
  totalAmount: number
  currency: string
}

export function listBookings() {
  return apiRequest<Booking[]>('/bookings/me')
}

export function getBooking(id: string | number) {
  return apiRequest<Booking>(`/bookings/${id}`)
}

export function createBooking(input: CreateBookingInput) {
  return apiRequest<Booking>('/bookings', { method: 'POST', body: input })
}

export function cancelBooking(id: string | number) {
  return apiRequest<Booking>(`/bookings/${id}/cancel`, { method: 'PATCH' })
}
