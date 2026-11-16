import { apiRequest } from '../api/client'
import { formatDate } from '../utils/property'
import { translate } from '../i18n'

/**
 * Server-backed notification centre. Every create/update/delete on the
 * platform (listings, bookings, reviews, conversations, messages, accounts)
 * is stored by the backend for the people it concerns and pushed over the
 * WebSocket; this store keeps the latest page in memory for the bell.
 */
export type Notification = {
  id: string
  type: string
  data: Record<string, unknown>
  createdAt: string
  read: boolean
}

type NotificationPage = {
  items: Notification[]
  total: number
  unreadCount: number
  page: number
  size: number
}

export type NotificationState = {
  items: Notification[]
  unreadCount: number
  total: number
  isLoading: boolean
  error: string
}

const PAGE_SIZE = 30
const initialState: NotificationState = { items: [], unreadCount: 0, total: 0, isLoading: false, error: '' }

let state: NotificationState = initialState
let currentUserId: string | null = null
let generation = 0
const listeners = new Set<() => void>()

function publish(patch: Partial<NotificationState>) {
  state = { ...state, ...patch }
  listeners.forEach((listener) => listener())
}

export function subscribeToNotifications(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getNotificationSnapshot() {
  return state
}

/** Loads the first page; also used to catch up after the socket reconnects. */
export async function refreshNotifications() {
  if (!currentUserId) return
  const forGeneration = generation
  publish({ isLoading: state.items.length === 0 })
  try {
    const page = await apiRequest<NotificationPage>(`/notifications?size=${PAGE_SIZE}`, {
      redirectOnUnauthorized: false,
    })
    if (forGeneration !== generation) return
    publish({ items: page.items, unreadCount: page.unreadCount, total: page.total, isLoading: false, error: '' })
  } catch {
    if (forGeneration !== generation) return
    publish({ isLoading: false, error: translate('notify.loadFailed') })
  }
}

/** Starts (or stops, with null) the notification centre for the signed-in user. */
export function setNotificationUser(userId: string | number | null | undefined) {
  const next = userId === null || userId === undefined ? null : String(userId)
  if (next === currentUserId) return
  currentUserId = next
  generation += 1
  state = initialState
  listeners.forEach((listener) => listener())
  if (next) void refreshNotifications()
}

/** A notification pushed over the WebSocket. Grouped ones replace their older copy. */
export function receiveNotification(notification: Notification) {
  if (!currentUserId) return
  const existing = state.items.find((item) => item.id === notification.id)
  const items = [notification, ...state.items.filter((item) => item.id !== notification.id)].slice(0, PAGE_SIZE)
  const becameUnread = !notification.read && (!existing || existing.read)
  publish({
    items,
    unreadCount: state.unreadCount + (becameUnread ? 1 : 0),
    total: state.total + (existing ? 0 : 1),
  })
}

export async function markNotificationRead(id: string) {
  const target = state.items.find((item) => item.id === id)
  if (!target || target.read) return
  publish({
    items: state.items.map((item) => (item.id === id ? { ...item, read: true } : item)),
    unreadCount: Math.max(0, state.unreadCount - 1),
  })
  await apiRequest(`/notifications/${id}/read`, { method: 'POST', redirectOnUnauthorized: false }).catch(
    () => void refreshNotifications(),
  )
}

export async function markAllNotificationsRead() {
  publish({ items: state.items.map((item) => ({ ...item, read: true })), unreadCount: 0 })
  await apiRequest('/notifications/read-all', { method: 'POST', redirectOnUnauthorized: false }).catch(
    () => void refreshNotifications(),
  )
}

export async function deleteNotification(id: string) {
  const target = state.items.find((item) => item.id === id)
  if (!target) return
  publish({
    items: state.items.filter((item) => item.id !== id),
    unreadCount: Math.max(0, state.unreadCount - (target.read ? 0 : 1)),
    total: Math.max(0, state.total - 1),
  })
  await apiRequest(`/notifications/${id}`, { method: 'DELETE', redirectOnUnauthorized: false }).catch(
    () => void refreshNotifications(),
  )
}

export async function clearNotifications() {
  publish({ items: [], unreadCount: 0, total: 0 })
  await apiRequest('/notifications', { method: 'DELETE', redirectOnUnauthorized: false }).catch(
    () => void refreshNotifications(),
  )
}

/** Reading a conversation reads its "new messages" notification too. */
export function markConversationNotificationsRead(conversationId: string) {
  state.items
    .filter((item) => !item.read && item.type === 'message.created' && String(item.data.conversationId) === conversationId)
    .forEach((item) => void markNotificationRead(item.id))
}

function text(value: unknown) {
  return value === null || value === undefined ? '' : String(value)
}

/** Human text for a notification, in the reader's language. */
export function describeNotification(notification: Notification) {
  const { data } = notification
  const role = text(data.role)
  const vars: Record<string, string | number> = {
    title: text(data.title) || translate('notify.aListing'),
    name: text(data.name) || translate('notify.someone'),
    snippet: text(data.snippet),
    rating: text(data.rating),
    from: data.checkIn ? formatDate(text(data.checkIn)) : '',
    to: data.checkOut ? formatDate(text(data.checkOut)) : '',
    arrow: translate('common.rangeArrow'),
    role: role ? translate(`roles.${role}`) : '',
  }
  const key = `notify.types.${notification.type.replace('.', '_')}`
  const message = translate(key, vars)
  return message === key ? translate('notify.generic') : message
}

/** Where a notification leads when clicked. */
export function notificationTarget(notification: Notification, role?: string | null) {
  const { type, data } = notification
  if (type.startsWith('message.') || type.startsWith('conversation.')) {
    return data.conversationId ? `/messages/${text(data.conversationId)}` : '/messages'
  }
  if (type.startsWith('booking.')) {
    return currentUserId && text(data.hostId) === currentUserId ? '/host' : '/bookings'
  }
  if (type.startsWith('user.')) {
    return type === 'user.updated' || type === 'user.password_changed' ? '/profile' : '/admin'
  }
  if (type === 'property.submitted' && (role === 'ADMIN' || role === 'MODERATOR')) return '/admin'
  if (type.startsWith('property.') || type.startsWith('review.')) {
    if (currentUserId && text(data.ownerId) === currentUserId) return '/host'
    return data.propertyId ? `/stays/${text(data.propertyId)}` : '/'
  }
  return null
}
