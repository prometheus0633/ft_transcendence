import { useSyncExternalStore, type ReactNode } from 'react'
import type { AuthUser } from '../services/authService'
import { getChatInboxSnapshot, subscribeToInbox } from '../services/chatInbox'
import { getDisplayName, getInitials } from '../utils/user'
import NotificationBell from './NotificationBell'
import '../App.css'

export type ShellSection = 'explore' | 'bookings' | 'saved' | 'messages' | 'host' | 'profile'

type AppShellProps = {
  active: ShellSection
  user: AuthUser | null
  savedCount: number
  onNavigate: (section: ShellSection) => void
  onLogout: () => void
  children: ReactNode
}

const primaryNav: Array<{ section: ShellSection; icon: string; label: string }> = [
  { section: 'explore', icon: '⌕', label: 'Explore' },
  { section: 'bookings', icon: '▣', label: 'My bookings' },
  { section: 'saved', icon: '♡', label: 'Saved' },
  { section: 'messages', icon: '✉', label: 'Messages' },
  { section: 'host', icon: '⌂', label: 'Host dashboard' },
]

// One shell for every signed-in screen keeps the navigation, notifications and
// account actions in the same place across the whole app.
function AppShell({ active, user, savedCount, onNavigate, onLogout, children }: AppShellProps) {
  const displayName = getDisplayName(user)
  const initials = getInitials(user)
  // The badge reads the app-wide chat session, so it keeps counting while the
  // user is on Explore, bookings or the host dashboard.
  const { unreadTotal } = useSyncExternalStore(subscribeToInbox, getChatInboxSnapshot)
  const unreadLabel = unreadTotal > 99 ? '99+' : String(unreadTotal)

  return (
    <div className="explore-page">
      <NotificationBell />
      <aside className="explore-sidebar">
        <button
          className="explore-logo host-logo-button"
          type="button"
          onClick={() => onNavigate('explore')}
          aria-label="Rent Right home"
        >
          <span className="explore-logo-mark">✦</span>
          <span>Rent Right</span>
        </button>

        <nav className="explore-nav" aria-label="Main navigation">
          {primaryNav.map((item) => (
            <button
              className={active === item.section ? 'nav-item nav-button active' : 'nav-item nav-button'}
              type="button"
              key={item.section}
              aria-current={active === item.section ? 'page' : undefined}
              onClick={() => onNavigate(item.section)}
            >
              <span aria-hidden="true">{item.icon}</span> {item.label}
              {item.section === 'saved' && savedCount > 0 && <small>{savedCount}</small>}
              {item.section === 'messages' && unreadTotal > 0 && (
                <small
                  className="nav-badge"
                  title={`${unreadTotal} unread ${unreadTotal === 1 ? 'message' : 'messages'}`}
                >
                  {unreadLabel}
                </small>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <button
            className={active === 'profile' ? 'profile-button active' : 'profile-button'}
            type="button"
            onClick={() => onNavigate('profile')}
          >
            <span className="avatar">{initials}</span>
            <span>
              <strong>{displayName}</strong>
              <small>View profile</small>
            </span>
            <span className="profile-chevron" aria-hidden="true">›</span>
          </button>
          <button
            className="logout-button"
            type="button"
            onClick={onLogout}
          >
            <span aria-hidden="true">↪</span> Log out
          </button>
        </div>
      </aside>

      <nav className="app-mobile-nav" aria-label="Main navigation">
        {primaryNav.map((item) => (
          <button
            className={active === item.section ? 'mobile-nav-item active' : 'mobile-nav-item'}
            type="button"
            key={item.section}
            aria-current={active === item.section ? 'page' : undefined}
            onClick={() => onNavigate(item.section)}
          >
            <span aria-hidden="true">{item.icon}</span>
            {item.label}
            {item.section === 'messages' && unreadTotal > 0 && (
              <span className="mobile-nav-count" aria-hidden="true">
                {unreadLabel}
              </span>
            )}
          </button>
        ))}
        <button
          className={active === 'profile' ? 'mobile-nav-item active' : 'mobile-nav-item'}
          type="button"
          onClick={() => onNavigate('profile')}
        >
          <span className="mobile-nav-avatar">{initials}</span>
          Profile
        </button>
      </nav>

      <main className="explore-main">{children}</main>
    </div>
  )
}

export default AppShell
