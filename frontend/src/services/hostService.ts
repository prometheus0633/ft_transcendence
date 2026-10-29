import { apiRequest } from '../api/client'

export type HostStats = {
  totalProperties: number
  totalBookings: number
  totalRevenue: number
  [key: string]: unknown
}

export function getHostStats() {
  return apiRequest<HostStats>('/host/dashboard')
}
