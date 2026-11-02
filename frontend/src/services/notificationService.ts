export type Notification = {
  id: string
  message: string
  createdAt: string
  read: boolean
}

const NOTIFICATIONS_STORAGE_KEY = 'rent_notifications'
export const NOTIFICATIONS_UPDATED_EVENT = 'rent-notifications-updated'

export function readNotifications(): Notification[] {
  try {
    const stored = localStorage.getItem(NOTIFICATIONS_STORAGE_KEY)
    if (!stored) return []
    const parsed: unknown = JSON.parse(stored)
    return Array.isArray(parsed) ? (parsed as Notification[]) : []
  } catch (error) {
    console.error('Unable to read notifications.', error)
    return []
  }
}

export function saveNotifications(notifications: Notification[]) {
  localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(notifications))
  window.dispatchEvent(new Event(NOTIFICATIONS_UPDATED_EVENT))
}

export function addNotification(message: string) {
  const notifications = readNotifications()
  saveNotifications([
    {
      id: `${Date.now()}-${Math.random()}`,
      message,
      createdAt: new Date().toISOString(),
      read: false,
    },
    ...notifications,
  ])
}
