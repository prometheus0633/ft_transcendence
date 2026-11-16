import { apiRequest } from '../api/client'
import type { Booking } from './bookingService'
import { getProfiles, type PublicProfile } from './chatService'
import { invalidatePropertyCatalog, type Property } from './propertyService'

export type ListingStatus = 'PENDING_REVIEW' | 'PUBLISHED' | 'REJECTED' | 'DRAFT'

/** Every listing on the platform (hosts' removed ones excluded). */
export function listAllProperties(status?: ListingStatus) {
  return apiRequest<Property[]>(`/admin/properties${status ? `?status=${status}` : ''}`)
}

export async function approveProperty(id: string | number) {
  const updated = await apiRequest<Property>(`/admin/properties/${id}/approve`, { method: 'POST' })
  invalidatePropertyCatalog()
  return updated
}

/** Declines a submission or takes a live listing down; the host sees the reason. */
export async function declineProperty(id: string | number, reason: string) {
  const updated = await apiRequest<Property>(`/admin/properties/${id}/decline`, {
    method: 'POST',
    body: { reason },
  })
  invalidatePropertyCatalog()
  return updated
}

/** Every reservation on the platform, newest first. */
export function listAllBookings() {
  return apiRequest<Booking[]>('/admin/bookings')
}

/** Display names for many users; the profile endpoint takes 60 ids per call. */
export async function getProfilesInBatches(ids: string[]) {
  const unique = Array.from(new Set(ids.filter(Boolean)))
  const batches: string[][] = []
  for (let index = 0; index < unique.length; index += 60) batches.push(unique.slice(index, index + 60))
  const results = await Promise.all(batches.map((batch) => getProfiles(batch).catch(() => [])))
  return results.flat() as PublicProfile[]
}

// ---- Operations -----------------------------------------------------------

export type StatusCheck = {
  name: string
  group: string
  description: string
  status: 'up' | 'warn' | 'down' | string
  detail: string
  latency_ms: number | null
  uptime_percent: number
}

export type StatusSnapshot = {
  title: string
  generated_at: string | null
  refresh_seconds: number
  overall: 'up' | 'warn' | 'down' | 'checking' | 'unknown' | string
  checks: StatusCheck[]
}

/**
 * The DevOps tools live behind the same TLS gateway as the app. A production
 * build is served by that gateway, so plain paths work; the Vite dev server
 * runs on another port, so links point at the gateway explicitly.
 */
export const OPS_BASE = import.meta.env.DEV
  ? (import.meta.env.VITE_OPS_BASE_URL ?? 'https://localhost:4430')
  : ''

export function grafanaDashboard(uid: string) {
  return `${OPS_BASE}/grafana/d/${uid}`
}

/** Logs live in ELK: Kibana is served by the gateway under /kibana. */
export const KIBANA_LOGS_DASHBOARD = `${OPS_BASE}/kibana/app/dashboards#/view/2d87d4e1-0ca7-4327-b2dc-a3700f6be48b`
export const KIBANA_DISCOVER = `${OPS_BASE}/kibana/app/discover`

export const STATUS_PAGE_URL = `${OPS_BASE}/status/`

/** Live health of every service, from the status page's JSON API. */
export async function fetchPlatformStatus(): Promise<StatusSnapshot> {
  const response = await fetch('/status/api/status', { headers: { Accept: 'application/json' } })
  if (!response.ok) throw new Error(`Status page answered ${response.status}`)
  return (await response.json()) as StatusSnapshot
}

// ---- User administration (ADMIN only) ------------------------------------

export type ManagedRole = 'CLIENT' | 'OWNER' | 'MODERATOR' | 'ADMIN'
export const MANAGED_ROLES: ManagedRole[] = ['CLIENT', 'OWNER', 'MODERATOR', 'ADMIN']

export type ManagedUser = {
  id: string
  email: string
  displayName: string
  role: ManagedRole
  avatarUrl?: string | null
  createdAt: string
}

export type UserPage = {
  items: ManagedUser[]
  total: number
  page: number
  size: number
  totalPages: number
  roleCounts: Record<ManagedRole, number>
}

export type UserSort = 'newest' | 'oldest' | 'name' | 'email' | 'role'

export function listUsers(params: { q: string; role: ManagedRole | ''; sort: UserSort; page: number; size: number }) {
  const query = new URLSearchParams({
    q: params.q,
    sort: params.sort,
    page: String(params.page),
    size: String(params.size),
  })
  if (params.role) query.set('role', params.role)
  return apiRequest<UserPage>(`/admin/users?${query.toString()}`)
}

export function updateUser(id: string, changes: { displayName?: string; role?: ManagedRole }) {
  return apiRequest<ManagedUser>(`/admin/users/${id}`, { method: 'PATCH', body: changes })
}

export function deleteUser(id: string) {
  return apiRequest<void>(`/admin/users/${id}`, { method: 'DELETE' })
}
