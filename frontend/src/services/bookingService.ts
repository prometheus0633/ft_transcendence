import { apiRequest } from '../api/client'
import { bookingStatusText } from '../i18n'
import { invalidatePropertyCatalog } from './propertyService'

export type Booking = {
  id: string | number
  propertyId?: string | number
  guestId?: string
  currency?: string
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

// The server prices the stay from the listing, so no amount is sent.
export type CreateBookingInput = {
  propertyId: string | number
  checkIn: string
  checkOut: string
  guestCount: number
  currency: string
}

export function listBookings() {
  return apiRequest<Booking[]>('/bookings/me')
}

export function listHostBookings() {
  return apiRequest<Booking[]>('/bookings/host')
}

export function getBooking(id: string | number) {
  return apiRequest<Booking>(`/bookings/${id}`)
}

// Booking or cancelling changes the open dates shown on the listing.
export async function createBooking(input: CreateBookingInput) {
  try {
    return await apiRequest<Booking>('/bookings', { method: 'POST', body: input })
  } finally {
    invalidatePropertyCatalog()
  }
}

export async function cancelBooking(id: string | number) {
  try {
    return await apiRequest<Booking>(`/bookings/${id}/cancel`, { method: 'PATCH' })
  } finally {
    invalidatePropertyCatalog()
  }
}

/** Host approves a stay request; the dates were already being held. */
export async function acceptBooking(id: string | number) {
  return apiRequest<Booking>(`/bookings/${id}/accept`, { method: 'PATCH' })
}

/** Host turns a request down; the server frees the held dates. */
export async function declineBooking(id: string | number) {
  try {
    return await apiRequest<Booking>(`/bookings/${id}/decline`, { method: 'PATCH' })
  } finally {
    invalidatePropertyCatalog()
  }
}

/** A stay waiting for the host's answer. */
export function isAwaitingHost(status: string) {
  return status === 'PENDING_HOST' || status === 'PENDING_PAYMENT'
}

export function bookingStatusLabel(status: string) {
  return bookingStatusText(status)
}

/** CSS modifier for the status pill; unknown statuses fall back to neutral. */
export function bookingStatusTone(status: string) {
  if (status === 'CONFIRMED' || status === 'COMPLETED') return 'confirmed'
  if (status === 'CANCELLED' || status === 'EXPIRED' || status === 'DECLINED') return 'cancelled'
  return 'pending'
}
