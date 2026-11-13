import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import { useLiveResource } from '../hooks/useLiveResource'
import { useI18n } from '../i18n'
import {
  MANAGED_ROLES,
  deleteUser,
  listUsers,
  updateUser,
  type ManagedRole,
  type ManagedUser,
  type UserSort,
} from '../services/adminService'
import { showToast } from '../services/toastService'
import { formatDate } from '../utils/property'
import Icon from './Icon'
import Pagination from './Pagination'

const PAGE_SIZE = 10
const SORTS: UserSort[] = ['newest', 'oldest', 'name', 'email', 'role']

/**
 * User administration for ADMINs: search, filter by role, sort, paginate,
 * rename, change role, delete. The server enforces the same rules (no
 * self-demotion or self-deletion, always one admin left); the UI only
 * mirrors them so the controls are not offered at all.
 */
function AdminUsersPanel({ currentUserId }: { currentUserId: string }) {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [role, setRole] = useState<ManagedRole | ''>('')
  const [sort, setSort] = useState<UserSort>('newest')
  const [page, setPage] = useState(0)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftName, setDraftName] = useState('')
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [query])

  const users = useLiveResource(
    () => listUsers({ q: debouncedQuery, role, sort, page, size: PAGE_SIZE }),
    { liveEvents: ['user.'] },
  )
  const { reload } = users
  // Loaded once on mount by the resource; afterwards reload when the query changes.
  const queryKey = `${debouncedQuery}|${role}|${sort}|${page}`
  const loadedKey = useRef(queryKey)
  useEffect(() => {
    if (loadedKey.current === queryKey) return
    loadedKey.current = queryKey
    void reload()
  }, [queryKey, reload])

  const data = users.data
  const counts = data?.roleCounts
  const adminCount = counts?.ADMIN ?? 0
  const totalAll = counts ? MANAGED_ROLES.reduce((sum, r) => sum + (counts[r] ?? 0), 0) : 0

  function messageOf(error: unknown) {
    return error instanceof ApiError ? error.message : t('admin.users.actionFailed')
  }

  async function changeRole(user: ManagedUser, next: ManagedRole) {
    if (next === user.role) return
    setBusyId(user.id)
    try {
      await updateUser(user.id, { role: next })
      showToast(t('admin.users.roleChanged', { name: user.displayName, role: t(`roles.${next}`) }), 'success')
      void reload()
    } catch (error) {
      showToast(messageOf(error), 'error')
    } finally {
      setBusyId(null)
    }
  }

  async function saveName(user: ManagedUser) {
    const name = draftName.trim()
    if (name.length < 3 || name.length > 80) {
      showToast(t('admin.users.nameInvalid'), 'error')
      return
    }
    setBusyId(user.id)
    try {
      await updateUser(user.id, { displayName: name })
      setEditingId(null)
      showToast(t('admin.users.saved'), 'success')
      void reload()
    } catch (error) {
      showToast(messageOf(error), 'error')
    } finally {
      setBusyId(null)
    }
  }

  async function remove(user: ManagedUser) {
    setBusyId(user.id)
    try {
      await deleteUser(user.id)
      setConfirmingId(null)
      showToast(t('admin.users.deleted', { name: user.displayName }), 'success')
      // Deleting the last row of a page steps back one page.
      if (data && data.items.length === 1 && page > 0) setPage(page - 1)
      else void reload()
    } catch (error) {
      showToast(messageOf(error), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const isLastAdmin = (user: ManagedUser) => user.role === 'ADMIN' && adminCount <= 1

  return (
    <div className="admin-panel" key="users">
      <div className="admin-users-toolbar">
        <div className="admin-filters" role="group" aria-label={t('admin.users.roleFilter')}>
          {(['', ...MANAGED_ROLES] as Array<ManagedRole | ''>).map((value) => (
            <button
              key={value || 'all'}
              type="button"
              className={role === value ? 'category active' : 'category'}
              aria-pressed={role === value}
              onClick={() => {
                setRole(value)
                setPage(0)
              }}
            >
              {value ? t(`roles.${value}`) : t('admin.filterAll')}
              <small>{value ? counts?.[value] ?? 0 : totalAll}</small>
            </button>
          ))}
        </div>
        <div className="admin-users-controls">
          <label className="admin-search">
            <Icon name="search" size={16} />
            <input
              type="search"
              value={query}
              maxLength={100}
              placeholder={t('admin.users.search')}
              aria-label={t('admin.users.search')}
              onChange={(event) => {
                setQuery(event.target.value)
                setPage(0)
              }}
            />
          </label>
          <label className="sort-select">
            <span className="sr-only">{t('admin.users.sortAria')}</span>
            <select value={sort} onChange={(event) => setSort(event.target.value as UserSort)}>
              {SORTS.map((value) => (
                <option key={value} value={value}>
                  {t(`admin.users.sort${value[0].toUpperCase()}${value.slice(1)}`)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {users.error && (
        <p className="error-message" role="alert">
          {users.error}
        </p>
      )}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t('admin.users.colUser')}</th>
              <th>{t('admin.users.colRole')}</th>
              <th>{t('admin.users.colJoined')}</th>
              <th>
                <span className="sr-only">{t('admin.users.colActions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {(data?.items ?? []).map((user) => {
              const isSelf = user.id === currentUserId
              const isBusy = busyId === user.id
              return (
                <tr key={user.id}>
                  <td>
                    {editingId === user.id ? (
                      <form
                        className="admin-user-edit"
                        onSubmit={(event) => {
                          event.preventDefault()
                          void saveName(user)
                        }}
                      >
                        <label className="sr-only" htmlFor={`name-${user.id}`}>
                          {t('admin.users.nameLabel')}
                        </label>
                        <input
                          id={`name-${user.id}`}
                          value={draftName}
                          minLength={3}
                          maxLength={80}
                          required
                          autoFocus
                          onChange={(event) => setDraftName(event.target.value)}
                        />
                        <button className="host-button" type="submit" disabled={isBusy}>
                          {t('admin.users.save')}
                        </button>
                        <button className="ghost-button" type="button" onClick={() => setEditingId(null)}>
                          {t('admin.users.cancel')}
                        </button>
                      </form>
                    ) : (
                      <>
                        <strong>
                          {user.displayName}
                          {isSelf && <span className="admin-you">{t('admin.users.you')}</span>}
                        </strong>
                        <small className="admin-sub">{user.email}</small>
                      </>
                    )}
                  </td>
                  <td>
                    <label className="sr-only" htmlFor={`role-${user.id}`}>
                      {t('admin.users.roleOf', { name: user.displayName })}
                    </label>
                    <select
                      id={`role-${user.id}`}
                      className="admin-role-select"
                      value={user.role}
                      disabled={isSelf || isBusy || isLastAdmin(user)}
                      title={isSelf ? t('admin.users.selfLocked') : isLastAdmin(user) ? t('admin.users.lastAdmin') : undefined}
                      onChange={(event) => void changeRole(user, event.target.value as ManagedRole)}
                    >
                      {MANAGED_ROLES.map((value) => (
                        <option key={value} value={value}>
                          {t(`roles.${value}`)}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="num">{formatDate(user.createdAt)}</td>
                  <td>
                    <div className="admin-row-actions">
                      {confirmingId === user.id ? (
                        <>
                          <span className="admin-confirm-text">{t('admin.users.confirmDelete')}</span>
                          <button className="ghost-button danger" type="button" disabled={isBusy} onClick={() => void remove(user)}>
                            {t('admin.users.delete')}
                          </button>
                          <button className="ghost-button" type="button" onClick={() => setConfirmingId(null)}>
                            {t('admin.users.cancel')}
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            className="ghost-button"
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setEditingId(user.id)
                              setDraftName(user.displayName)
                            }}
                          >
                            {t('admin.users.edit')}
                          </button>
                          {!isSelf && !isLastAdmin(user) && (
                            <button
                              className="ghost-button danger"
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmingId(user.id)}
                            >
                              {t('admin.users.delete')}
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {data && data.items.length === 0 && <p className="admin-empty-row">{t('admin.noRows')}</p>}
      </div>

      {data && data.totalPages > 1 && (
        <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onChange={setPage} />
      )}
    </div>
  )
}

export default AdminUsersPanel
