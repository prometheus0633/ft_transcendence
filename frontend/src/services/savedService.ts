// Saved stays are a per-user, browser-local shortlist: the property service
// has no favourites endpoint, so nothing here is sent to the backend.
const STORAGE_PREFIX = 'rent_saved_'
export const SAVED_UPDATED_EVENT = 'rent-saved-updated'

type UserId = string | number | null | undefined

function storageKey(userId: UserId) {
  return userId === null || userId === undefined ? null : `${STORAGE_PREFIX}${userId}`
}

export function readSavedIds(userId: UserId): string[] {
  const key = storageKey(userId)
  if (!key) return []

  try {
    const stored = localStorage.getItem(key)
    if (!stored) return []
    const parsed: unknown = JSON.parse(stored)
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

export function writeSavedIds(userId: UserId, ids: string[]) {
  const key = storageKey(userId)
  if (!key) return
  localStorage.setItem(key, JSON.stringify(ids))
  window.dispatchEvent(new Event(SAVED_UPDATED_EVENT))
}

export function toggleSavedId(userId: UserId, propertyId: string | number) {
  const id = String(propertyId)
  const saved = readSavedIds(userId)
  const next = saved.includes(id) ? saved.filter((item) => item !== id) : [...saved, id]
  writeSavedIds(userId, next)
  return next
}
