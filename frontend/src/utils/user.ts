import { translate } from '../i18n'
import type { AuthUser } from '../services/authService'

export function getDisplayName(user: AuthUser | null) {
  return user?.displayName ?? user?.username ?? user?.email ?? translate('profile.yourProfile')
}

export function getInitials(user: AuthUser | null) {
  return getDisplayName(user)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')
}
