export type Notification = {
  id: string
  message: string
  createdAt: string
  read: boolean
}

// Notifications are a browser-local activity feed. They are stored per account
// so a second person signing in on the same browser never sees the first
// person's bookings and messages.
const STORAGE_PREFIX = 'rent_notifications_'
const MAX_NOTIFICATIONS = 30
export const NOTIFICATIONS_UPDATED_EVENT = 'rent-notifications-updated'

let currentUserId: string | null = null

function storageKey() {
  return currentUserId ? `${STORAGE_PREFIX}${currentUserId}` : null
}

export function setNotificationUser(userId: string | number | null | undefined) {
  currentUserId = userId === null || userId === undefined ? null : String(userId)
  window.dispatchEvent(new Event(NOTIFICATIONS_UPDATED_EVENT))
}

export function readNotifications(): Notification[] {
  const key = storageKey()
  if (!key) return []

  try {
    const stored = localStorage.getItem(key)
    if (!stored) return []
    const parsed: unknown = JSON.parse(stored)
    return Array.isArray(parsed) ? (parsed as Notification[]) : []
  } catch {
    return []
  }
}

export function saveNotifications(notifications: Notification[]) {
  const key = storageKey()
  if (!key) return

  try {
    localStorage.setItem(key, JSON.stringify(notifications.slice(0, MAX_NOTIFICATIONS)))
  } catch {
    // Storage can be full or blocked; the feed is a convenience, not data.
  }
  window.dispatchEvent(new Event(NOTIFICATIONS_UPDATED_EVENT))
}

export function addNotification(message: string) {
  saveNotifications([
    {
      id: `${Date.now()}-${Math.random()}`,
      message,
      createdAt: new Date().toISOString(),
      read: false,
    },
    ...readNotifications(),
  ])
}
