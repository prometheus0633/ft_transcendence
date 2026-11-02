import { useEffect, useState } from 'react'
import {
  NOTIFICATIONS_UPDATED_EVENT,
  readNotifications,
  saveNotifications,
  type Notification,
} from '../services/notificationService'

function formatNotificationDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function NotificationIcon() {
  return (
    <svg className="notification-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
    </svg>
  )
}

function NotificationBell() {
  const [isOpen, setIsOpen] = useState(false)
  const [notifications, setNotifications] = useState<Notification[]>(readNotifications)
  const unreadCount = notifications.filter((notification) => !notification.read).length

  useEffect(() => {
    function refreshNotifications() {
      setNotifications(readNotifications())
    }

    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, refreshNotifications)
    return () => window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, refreshNotifications)
  }, [])

  function markAllAsRead() {
    const updatedNotifications = notifications.map((notification) => ({
      ...notification,
      read: true,
    }))
    setNotifications(updatedNotifications)
    saveNotifications(updatedNotifications)
  }

  return (
    <div className="notification-center">
      <button
        className="notification-button"
        type="button"
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
      >
        <NotificationIcon />
        {unreadCount > 0 && <span className="notification-badge">{unreadCount}</span>}
      </button>
      {isOpen && (
        <section className="notification-panel" aria-label="Notifications">
          <div className="notification-panel-header">
            <strong>Notifications</strong>
            {unreadCount > 0 && (
              <button className="notification-read-button" type="button" onClick={markAllAsRead}>
                Mark all read
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <p className="notification-empty">You have no notifications.</p>
          ) : (
            <ul className="notification-list">
              {notifications.map((notification) => (
                <li className={notification.read ? '' : 'unread'} key={notification.id}>
                  <span>{notification.message}</span>
                  <small>{formatNotificationDate(notification.createdAt)}</small>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}

export default NotificationBell
