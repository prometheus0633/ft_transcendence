import { useEffect, useRef, useState } from 'react'
import { getLocale, useI18n } from '../i18n'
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
    : new Intl.DateTimeFormat(getLocale(), { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function NotificationIcon() {
  return (
    <svg className="notification-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
    </svg>
  )
}

function NotificationBell() {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(false)
  const [notifications, setNotifications] = useState<Notification[]>(readNotifications)
  const unreadCount = notifications.filter((notification) => !notification.read).length
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    function refreshNotifications() {
      setNotifications(readNotifications())
    }

    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, refreshNotifications)
    return () => window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, refreshNotifications)
  }, [])

  // Close the panel on an outside click or Escape, like any other popover.
  useEffect(() => {
    if (!isOpen) return

    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setIsOpen(false)
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setIsOpen(false)
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  function markAllAsRead() {
    const updatedNotifications = notifications.map((notification) => ({
      ...notification,
      read: true,
    }))
    setNotifications(updatedNotifications)
    saveNotifications(updatedNotifications)
  }

  function clearAll() {
    setNotifications([])
    saveNotifications([])
  }

  return (
    <div className="notification-center" ref={containerRef}>
      <button
        className="notification-button"
        type="button"
        aria-label={
          unreadCount > 0
            ? t('notifications.ariaUnread', { count: unreadCount })
            : t('notifications.aria')
        }
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
      >
        <NotificationIcon />
        {unreadCount > 0 && (
          <span className="notification-badge" key={unreadCount}>
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>
      {isOpen && (
        <section className="notification-panel" aria-label={t('notifications.title')}>
          <div className="notification-panel-header">
            <strong>{t('notifications.title')}</strong>
            {unreadCount > 0 ? (
              <button className="notification-read-button" type="button" onClick={markAllAsRead}>
                {t('notifications.markAllRead')}
              </button>
            ) : notifications.length > 0 ? (
              <button className="notification-read-button" type="button" onClick={clearAll}>
                {t('notifications.clearAll')}
              </button>
            ) : null}
          </div>
          {notifications.length === 0 ? (
            <p className="notification-empty">{t('notifications.empty')}</p>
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
