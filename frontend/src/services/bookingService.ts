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

export async function acceptBooking(id: string | number) {
  return apiRequest<Booking>(`/bookings/${id}/accept`, { method: 'PATCH' })
}

export async function declineBooking(id: string | number) {
  try {
    return await apiRequest<Booking>(`/bookings/${id}/decline`, { method: 'PATCH' })
  } finally {
    invalidatePropertyCatalog()
  }
}

export function isAwaitingHost(status: string) {
  return status === 'PENDING_HOST' || status === 'PENDING_PAYMENT'
}

export function bookingStatusLabel(status: string) {
  return bookingStatusText(status)
}

export function bookingStatusTone(status: string) {
  if (status === 'CONFIRMED' || status === 'COMPLETED') return 'confirmed'
  if (status === 'CANCELLED' || status === 'EXPIRED' || status === 'DECLINED') return 'cancelled'
  return 'pending'
}
