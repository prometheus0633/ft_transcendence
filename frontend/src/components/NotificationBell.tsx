import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { getLocale, useI18n } from '../i18n'
import {
  clearNotifications,
  deleteNotification,
  describeNotification,
  getNotificationSnapshot,
  markAllNotificationsRead,
  markNotificationRead,
  notificationTarget,
  subscribeToNotifications,
  type Notification,
} from '../services/notificationService'

/** Asks the app router to open a path (handled in App.tsx). */
export const NAVIGATE_EVENT = 'rent-navigate'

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

function NotificationBell({ role }: { role?: string | null }) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(false)
  const { items, unreadCount, isLoading, error } = useSyncExternalStore(
    subscribeToNotifications,
    getNotificationSnapshot,
  )
  const containerRef = useRef<HTMLDivElement | null>(null)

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

  function open(notification: Notification) {
    void markNotificationRead(notification.id)
    const target = notificationTarget(notification, role)
    if (target) {
      setIsOpen(false)
      window.dispatchEvent(new CustomEvent(NAVIGATE_EVENT, { detail: target }))
    }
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
        onClick={() => setIsOpen((current) => !current)}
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
            <span className="notification-panel-actions">
              {unreadCount > 0 && (
                <button className="notification-read-button" type="button" onClick={() => void markAllNotificationsRead()}>
                  {t('notifications.markAllRead')}
                </button>
              )}
              {items.length > 0 && (
                <button className="notification-read-button" type="button" onClick={() => void clearNotifications()}>
                  {t('notifications.clearAll')}
                </button>
              )}
            </span>
          </div>
          {error ? (
            <p className="notification-empty" role="alert">{error}</p>
          ) : isLoading ? (
            <p className="notification-empty">{t('common.loading')}</p>
          ) : items.length === 0 ? (
            <p className="notification-empty">{t('notifications.empty')}</p>
          ) : (
            <ul className="notification-list">
              {items.map((notification) => (
                <li className={notification.read ? 'notification-item' : 'notification-item unread'} key={notification.id}>
                  <button className="notification-open" type="button" onClick={() => open(notification)}>
                    <span>{describeNotification(notification)}</span>
                    <small>{formatNotificationDate(notification.createdAt)}</small>
                  </button>
                  <button
                    className="notification-delete"
                    type="button"
                    aria-label={t('notify.delete')}
                    title={t('notify.delete')}
                    onClick={() => void deleteNotification(notification.id)}
                  >
                    ×
                  </button>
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
