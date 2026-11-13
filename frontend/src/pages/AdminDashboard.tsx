import { useEffect, useMemo, useState } from 'react'
import { ApiError } from '../api/client'
import AppShell, { type ShellSection } from '../components/AppShell'
import Icon, { type IconName } from '../components/Icon'
import PropertyImage from '../components/PropertyImage'
import { useLiveResource } from '../hooks/useLiveResource'
import { useSlidingIndicator } from '../hooks/useSlidingIndicator'
import { useI18n } from '../i18n'
import {
  KIBANA_DISCOVER,
  KIBANA_LOGS_DASHBOARD,
  STATUS_PAGE_URL,
  approveProperty,
  declineProperty,
  fetchPlatformStatus,
  getProfilesInBatches,
  grafanaDashboard,
  listAllBookings,
  listAllProperties,
  type StatusSnapshot,
} from '../services/adminService'
import type { AuthUser } from '../services/authService'
import { bookingStatusLabel, bookingStatusTone, type Booking } from '../services/bookingService'
import type { Property } from '../services/propertyService'
import { showToast } from '../services/toastService'
import { formatDate, formatMoney, getPricePerNight, getPropertyImages } from '../utils/property'
import { formatRating, toRating } from '../utils/rating'
import '../App.css'
import AdminUsersPanel from '../components/AdminUsersPanel'

type AdminTab = 'queue' | 'listings' | 'bookings' | 'users' | 'operations'
type ListingFilter = 'all' | 'PENDING_REVIEW' | 'PUBLISHED' | 'REJECTED' | 'DRAFT'
type BookingFilter = 'all' | 'PENDING_HOST' | 'CONFIRMED' | 'CANCELLED' | 'DECLINED'

type AdminDashboardProps = {
  user: AuthUser | null
  savedCount: number
  onNavigate: (section: ShellSection) => void
  onLogout: () => void
}

const QUICK_REASONS = ['admin.reasonPhotos', 'admin.reasonAddress', 'admin.reasonDescription', 'admin.reasonPrice']

const DASHBOARDS: Array<{ uid: string; icon: IconName; titleKey: string; bodyKey: string }> = [
  { uid: 'ft-business', icon: 'layers', titleKey: 'admin.opsBusiness', bodyKey: 'admin.opsBusinessBody' },
  { uid: 'ft-app-services', icon: 'monitor', titleKey: 'admin.opsServices', bodyKey: 'admin.opsServicesBody' },
  { uid: 'ft-alerts', icon: 'alert', titleKey: 'admin.opsAlerts', bodyKey: 'admin.opsAlertsBody' },
  { uid: 'ft-infrastructure', icon: 'navigation', titleKey: 'admin.opsInfra', bodyKey: 'admin.opsInfraBody' },
  { uid: 'ft-containers', icon: 'photos', titleKey: 'admin.opsContainers', bodyKey: 'admin.opsContainersBody' },
  { uid: 'ft-postgresql', icon: 'key', titleKey: 'admin.opsDatabase', bodyKey: 'admin.opsDatabaseBody' },
]

function listingTone(status: string | undefined) {
  if (status === 'PUBLISHED') return 'published'
  if (status === 'PENDING_REVIEW') return 'pending'
  if (status === 'REJECTED') return 'cancelled'
  return 'draft'
}

function listingLabelKey(status: string | undefined) {
  if (status === 'PUBLISHED') return 'host.published'
  if (status === 'PENDING_REVIEW') return 'host.inReview'
  if (status === 'REJECTED') return 'host.rejected'
  return 'host.draft'
}

function nightsOf(booking: Booking) {
  if (booking.nights) return booking.nights
  if (!booking.checkIn || !booking.checkOut) return 0
  return Math.max(0, Math.round((Date.parse(booking.checkOut) - Date.parse(booking.checkIn)) / 86_400_000))
}

function relativeTime(iso: unknown, locale: string) {
  if (typeof iso !== 'string') return ''
  const then = Date.parse(iso)
  if (Number.isNaN(then)) return ''
  const minutes = Math.round((then - Date.now()) / 60_000)
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  if (Math.abs(minutes) < 60) return format.format(minutes, 'minute')
  const hours = Math.round(minutes / 60)
  if (Math.abs(hours) < 48) return format.format(hours, 'hour')
  return format.format(Math.round(hours / 24), 'day')
}

/** One listing waiting for a decision, with its photos and an inline decline form. */
function ReviewCard({
  property,
  hostName,
  busy,
  onApprove,
  onDecline,
}: {
  property: Property
  hostName: string
  busy: boolean
  onApprove: () => void
  onDecline: (reason: string) => void
}) {
  const { t, language } = useI18n()
  const images = getPropertyImages(property)
  const [photo, setPhoto] = useState(0)
  const [isDeclining, setIsDeclining] = useState(false)
  const [reason, setReason] = useState('')
  const [expanded, setExpanded] = useState(false)
  const reasonOk = reason.trim().length >= 5

  return (
    <article className="review-card">
      <div className="review-card-media">
        <PropertyImage src={images[photo] ?? ''} alt={property.title} />
        {images.length > 1 && (
          <div className="review-card-thumbs">
            {images.slice(0, 5).map((src, index) => (
              <button
                key={`${src.slice(-16)}-${index}`}
                type="button"
                className={index === photo ? 'active' : undefined}
                aria-label={t('property.showPhoto', { number: index + 1 })}
                onClick={() => setPhoto(index)}
              >
                <img src={src} alt="" />
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="review-card-body">
        <div className="review-card-top">
          <span className="status-pill pending">{t('host.inReview')}</span>
          <small>{t('admin.submitted', { when: relativeTime(property.submittedAt ?? property.updatedAt, language) })}</small>
        </div>
        <h3>{property.title}</h3>
        <p className="review-card-meta">
          <span><Icon name="pin" size={14} /> {property.address}</span>
          <span><Icon name="users" size={14} /> {hostName || t('admin.unknownHost')}</span>
        </p>
        <dl className="review-card-facts">
          <div>
            <dt>{t('card.perNight')}</dt>
            <dd>{formatMoney(getPricePerNight(property), property.currency)}</dd>
          </div>
          <div>
            <dt>{t('common.guestWord', { count: 2 })}</dt>
            <dd>{property.maxGuests}</dd>
          </div>
          <div>
            <dt>{t('common.photoWord', { count: images.length })}</dt>
            <dd>{images.length}</dd>
          </div>
          <div>
            <dt>{t('admin.openRanges')}</dt>
            <dd>{property.availability?.length ?? 0}</dd>
          </div>
        </dl>
        {property.description && (
          <p className={expanded ? 'review-card-description' : 'review-card-description clamped'}>
            {property.description}
          </p>
        )}
        {property.description && property.description.length > 160 && (
          <button className="review-more" type="button" onClick={() => setExpanded((open) => !open)}>
            {expanded ? t('reviews.showLess') : t('reviews.showMore')}
          </button>
        )}

        {isDeclining ? (
          <div className="decline-form">
            <label>
              <span>{t('admin.declineReason')}</span>
              <textarea
                value={reason}
                rows={3}
                maxLength={500}
                placeholder={t('admin.declinePlaceholder')}
                onChange={(event) => setReason(event.target.value)}
                autoFocus
              />
            </label>
            <div className="decline-chips">
              {QUICK_REASONS.map((key) => (
                <button key={key} type="button" onClick={() => setReason(t(key))}>
                  {t(key)}
                </button>
              ))}
            </div>
            <div className="review-card-actions">
              <button
                className="ghost-button danger"
                type="button"
                disabled={busy || !reasonOk}
                onClick={() => onDecline(reason.trim())}
              >
                {t('admin.confirmDecline')}
              </button>
              <button className="ghost-button" type="button" onClick={() => setIsDeclining(false)}>
                {t('common.cancel')}
              </button>
            </div>
          </div>
        ) : (
          <div className="review-card-actions">
            <button className="host-button approve-button" type="button" disabled={busy} onClick={onApprove}>
              <Icon name="check" size={16} /> {t('admin.approve')}
            </button>
            <button className="ghost-button danger" type="button" disabled={busy} onClick={() => setIsDeclining(true)}>
              {t('admin.decline')}
            </button>
          </div>
        )}
      </div>
    </article>
  )
}

function AdminDashboard({ user, savedCount, onNavigate, onLogout }: AdminDashboardProps) {
  const { t, language } = useI18n()
  // Moderators review listings only; bookings, users and operations are for admins.
  const isAdmin = user?.role === 'ADMIN'
  const [tab, setTab] = useState<AdminTab>('queue')
  const [listingFilter, setListingFilter] = useState<ListingFilter>('all')
  const [bookingFilter, setBookingFilter] = useState<BookingFilter>('all')
  const [query, setQuery] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [takingDown, setTakingDown] = useState<string | null>(null)
  const [takeDownReason, setTakeDownReason] = useState('')
  const [names, setNames] = useState<Record<string, string>>({})
  const [status, setStatus] = useState<StatusSnapshot | null>(null)
  const [statusError, setStatusError] = useState('')
  const tabsRef = useSlidingIndicator<HTMLDivElement>(tab)

  const listings = useLiveResource(() => listAllProperties(), { intervalMs: 30_000, liveEvents: ['property.'] })
  const bookings = useLiveResource(
    () => (isAdmin ? listAllBookings() : Promise.resolve([])),
    { intervalMs: isAdmin ? 30_000 : 0, liveEvents: isAdmin ? ['booking.'] : [] },
  )
  const properties = useMemo(() => listings.data ?? [], [listings.data])
  const reservations = useMemo(() => bookings.data ?? [], [bookings.data])
  const propertyById = useMemo(
    () => new Map(properties.map((property) => [String(property.id), property])),
    [properties],
  )

  // Host and guest names, fetched once per new id.
  const peopleKey = useMemo(() => {
    const ids = new Set<string>()
    properties.forEach((property) => property.ownerId && ids.add(String(property.ownerId)))
    reservations.forEach((booking) => booking.guestId && ids.add(String(booking.guestId)))
    return [...ids].sort().join(',')
  }, [properties, reservations])

  useEffect(() => {
    if (!peopleKey) return
    let active = true
    getProfilesInBatches(peopleKey.split(','))
      .then((profiles) => {
        if (!active) return
        setNames((current) => {
          const next = { ...current }
          profiles.forEach((profile) => {
            if (profile.displayName) next[profile.id] = profile.displayName
          })
          return next
        })
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [peopleKey])

  // Platform health, refreshed while the operations tab is open.
  useEffect(() => {
    if (tab !== 'operations') return
    let active = true
    const load = () =>
      fetchPlatformStatus()
        .then((snapshot) => {
          if (!active) return
          setStatus(snapshot)
          setStatusError('')
        })
        .catch(() => {
          if (active) setStatusError(t('admin.statusUnavailable'))
        })
    void load()
    const timer = window.setInterval(load, 15_000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [tab, t])

  const queue = properties.filter((property) => property.status === 'PENDING_REVIEW')
  const live = properties.filter((property) => property.status === 'PUBLISHED').length
  const waitingHosts = reservations.filter((booking) => booking.status === 'PENDING_HOST').length
  const bookedValue = reservations
    .filter((booking) => booking.status === 'CONFIRMED' || booking.status === 'COMPLETED')
    .reduce((sum, booking) => sum + Number(booking.totalAmount ?? 0), 0)

  const needle = query.trim().toLowerCase()
  const visibleListings = properties.filter((property) => {
    if (listingFilter !== 'all' && property.status !== listingFilter) return false
    if (!needle) return true
    return `${property.title} ${property.address} ${names[String(property.ownerId)] ?? ''}`
      .toLowerCase()
      .includes(needle)
  })
  const visibleBookings = reservations.filter((booking) => {
    if (bookingFilter !== 'all' && booking.status !== bookingFilter) return false
    if (!needle) return true
    const property = propertyById.get(String(booking.propertyId))
    return `${property?.title ?? ''} ${names[String(booking.guestId)] ?? ''} ${booking.id}`
      .toLowerCase()
      .includes(needle)
  })

  function replace(updated: Property) {
    listings.mutate((current) =>
      current.map((item) => (String(item.id) === String(updated.id) ? { ...item, ...updated } : item)),
    )
  }

  async function act(id: string, run: () => Promise<Property>, success: (property: Property) => string) {
    setBusyId(id)
    try {
      const updated = await run()
      replace(updated)
      showToast(success(updated), 'success')
      return true
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : t('admin.actionFailed'), 'error')
      void listings.reload()
      return false
    } finally {
      setBusyId(null)
    }
  }

  const tabs: Array<{ key: AdminTab; label: string; count?: number }> = [
    { key: 'queue', label: t('admin.tabQueue'), count: queue.length },
    { key: 'listings', label: t('admin.tabListings'), count: properties.length },
    ...(isAdmin
      ? ([
          { key: 'bookings', label: t('admin.tabBookings'), count: reservations.length },
          { key: 'users', label: t('admin.tabUsers') },
          { key: 'operations', label: t('admin.tabOperations') },
        ] as Array<{ key: AdminTab; label: string; count?: number }>)
      : []),
  ]

  const statusGroups = useMemo(() => {
    const groups = new Map<string, StatusSnapshot['checks']>()
    status?.checks.forEach((check) => {
      groups.set(check.group, [...(groups.get(check.group) ?? []), check])
    })
    return [...groups.entries()]
  }, [status])

  return (
    <AppShell active="admin" user={user} savedCount={savedCount} onNavigate={onNavigate} onLogout={onLogout}>
      <section className="profile-content admin-content">
        <div className="profile-heading">
          <div>
            <p className="explore-eyebrow">{isAdmin ? t('admin.eyebrow') : t('nav.moderation')}</p>
            <h1>{isAdmin ? t('admin.title') : t('admin.moderatorTitle')}</h1>
            <p className="explore-intro">{isAdmin ? t('admin.intro') : t('admin.moderatorIntro')}</p>
          </div>
          {isAdmin && (
            <a className="host-button admin-grafana-button" href={grafanaDashboard('ft-business')} target="_blank" rel="noreferrer">
              <Icon name="monitor" size={16} /> {t('admin.openGrafana')}
            </a>
          )}
        </div>

        <div className="stat-row admin-stats">
          <button type="button" className="stat-card admin-stat attention" onClick={() => setTab('queue')}>
            <strong>{queue.length}</strong>
            <span>{t('admin.statQueue')}</span>
          </button>
          <button
            type="button"
            className="stat-card admin-stat"
            onClick={() => {
              setTab('listings')
              setListingFilter('PUBLISHED')
            }}
          >
            <strong>{live}</strong>
            <span>{t('admin.statLive')}</span>
          </button>
          {isAdmin && (
            <>
              <button type="button" className="stat-card admin-stat" onClick={() => setTab('bookings')}>
                <strong>{reservations.length}</strong>
                <span>{t('admin.statBookings')}</span>
              </button>
              <button
                type="button"
                className="stat-card admin-stat"
                onClick={() => {
                  setTab('bookings')
                  setBookingFilter('PENDING_HOST')
                }}
              >
                <strong>{waitingHosts}</strong>
                <span>{t('admin.statWaitingHosts')}</span>
              </button>
              <div className="stat-card admin-stat">
                <strong>{formatMoney(bookedValue)}</strong>
                <span>{t('admin.statValue')}</span>
              </div>
            </>
          )}
        </div>

        <div className="admin-toolbar">
          <div className="admin-tabs sliding-group" ref={tabsRef} role="tablist" aria-label={t('admin.tabsAria')}>
            {tabs.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={tab === item.key}
                className={tab === item.key ? 'admin-tab active' : 'admin-tab'}
                onClick={() => setTab(item.key)}
              >
                {item.label}
                {item.count !== undefined && <small>{item.count}</small>}
              </button>
            ))}
          </div>
          {(tab === 'listings' || tab === 'bookings') && (
            <label className="admin-search">
              <Icon name="search" size={16} />
              <input
                type="search"
                value={query}
                placeholder={t('admin.searchPlaceholder')}
                aria-label={t('admin.searchPlaceholder')}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
          )}
        </div>

        {(listings.error || bookings.error) && (
          <p className="error-message" role="alert">
            {listings.error || bookings.error}{' '}
            <button
              className="inline-button"
              type="button"
              onClick={() => {
                void listings.reload()
                void bookings.reload()
              }}
            >
              {t('common.tryAgain')}
            </button>
          </p>
        )}

        {tab === 'queue' && (
          <div className="admin-panel" key="queue">
            {listings.isLoading ? (
              <div className="reviews-skeleton" aria-busy="true">
                <span className="skeleton-line tall" />
                <span className="skeleton-line tall" />
              </div>
            ) : queue.length === 0 ? (
              <div className="empty-state">
                <span aria-hidden="true"><Icon name="check" size={26} /></span>
                <h3>{t('admin.queueEmptyTitle')}</h3>
                <p>{t('admin.queueEmptyBody')}</p>
              </div>
            ) : (
              <div className="review-queue">
                {queue.map((property) => {
                  const id = String(property.id)
                  return (
                    <ReviewCard
                      key={id}
                      property={property}
                      hostName={names[String(property.ownerId)] ?? ''}
                      busy={busyId === id}
                      onApprove={() =>
                        void act(id, () => approveProperty(id), (updated) =>
                          t('admin.approvedToast', { title: updated.title }),
                        )
                      }
                      onDecline={(reason) =>
                        void act(id, () => declineProperty(id, reason), (updated) =>
                          t('admin.declinedToast', { title: updated.title }),
                        )
                      }
                    />
                  )
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'listings' && (
          <div className="admin-panel" key="listings">
            <div className="admin-filters">
              {(['all', 'PENDING_REVIEW', 'PUBLISHED', 'REJECTED', 'DRAFT'] as ListingFilter[]).map((value) => (
                <button
                  key={value}
                  type="button"
                  className={listingFilter === value ? 'category active' : 'category'}
                  aria-pressed={listingFilter === value}
                  onClick={() => setListingFilter(value)}
                >
                  {value === 'all' ? t('admin.filterAll') : t(listingLabelKey(value))}
                  <small>
                    {value === 'all' ? properties.length : properties.filter((p) => p.status === value).length}
                  </small>
                </button>
              ))}
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{t('admin.colListing')}</th>
                    <th>{t('admin.colHost')}</th>
                    <th>{t('admin.colStatus')}</th>
                    <th>{t('admin.colPrice')}</th>
                    <th>{t('admin.colRating')}</th>
                    <th>{t('admin.colCreated')}</th>
                    <th><span className="sr-only">{t('admin.colActions')}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visibleListings.map((property) => {
                    const id = String(property.id)
                    const score = toRating(property.ratingAverage)
                    return (
                      <tr key={id}>
                        <td>
                          <div className="admin-listing-cell">
                            <span className="admin-thumb">
                              <PropertyImage src={getPropertyImages(property)[0] ?? ''} alt="" />
                            </span>
                            <span>
                              <strong>{property.title}</strong>
                              <small>{property.address}</small>
                              {property.status === 'REJECTED' && property.moderationNote && (
                                <small className="admin-note">“{String(property.moderationNote)}”</small>
                              )}
                            </span>
                          </div>
                        </td>
                        <td>{names[String(property.ownerId)] ?? '—'}</td>
                        <td>
                          <span className={`status-pill ${listingTone(property.status)}`}>
                            {t(listingLabelKey(property.status))}
                          </span>
                        </td>
                        <td className="num">{formatMoney(getPricePerNight(property), property.currency)}</td>
                        <td className="num">
                          {score !== null && Number(property.reviewCount ?? 0) > 0
                            ? `★ ${formatRating(score)} (${property.reviewCount})`
                            : '—'}
                        </td>
                        <td>{formatDate(property.createdAt)}</td>
                        <td className="admin-row-actions">
                          {property.status === 'PENDING_REVIEW' && (
                            <button
                              className="ghost-button"
                              type="button"
                              disabled={busyId === id}
                              onClick={() =>
                                void act(id, () => approveProperty(id), (updated) =>
                                  t('admin.approvedToast', { title: updated.title }),
                                )
                              }
                            >
                              {t('admin.approve')}
                            </button>
                          )}
                          {(property.status === 'PUBLISHED' || property.status === 'PENDING_REVIEW') &&
                            (takingDown === id ? (
                              <span className="take-down-inline">
                                <input
                                  value={takeDownReason}
                                  maxLength={500}
                                  placeholder={t('admin.declinePlaceholder')}
                                  aria-label={t('admin.declineReason')}
                                  onChange={(event) => setTakeDownReason(event.target.value)}
                                  autoFocus
                                />
                                <button
                                  className="ghost-button danger"
                                  type="button"
                                  disabled={busyId === id || takeDownReason.trim().length < 5}
                                  onClick={async () => {
                                    const done = await act(id, () => declineProperty(id, takeDownReason.trim()), (updated) =>
                                      t('admin.declinedToast', { title: updated.title }),
                                    )
                                    if (done) {
                                      setTakingDown(null)
                                      setTakeDownReason('')
                                    }
                                  }}
                                >
                                  {t('admin.confirmDecline')}
                                </button>
                                <button className="ghost-button" type="button" onClick={() => setTakingDown(null)}>
                                  {t('common.cancel')}
                                </button>
                              </span>
                            ) : (
                              <button
                                className="ghost-button danger"
                                type="button"
                                onClick={() => {
                                  setTakingDown(id)
                                  setTakeDownReason('')
                                }}
                              >
                                {property.status === 'PUBLISHED' ? t('admin.takeDown') : t('admin.decline')}
                              </button>
                            ))}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {visibleListings.length === 0 && !listings.isLoading && (
                <p className="admin-empty-row">{t('admin.noRows')}</p>
              )}
            </div>
          </div>
        )}

        {tab === 'bookings' && isAdmin && (
          <div className="admin-panel" key="bookings">
            <div className="admin-filters">
              {(['all', 'PENDING_HOST', 'CONFIRMED', 'CANCELLED', 'DECLINED'] as BookingFilter[]).map((value) => (
                <button
                  key={value}
                  type="button"
                  className={bookingFilter === value ? 'category active' : 'category'}
                  aria-pressed={bookingFilter === value}
                  onClick={() => setBookingFilter(value)}
                >
                  {value === 'all' ? t('admin.filterAll') : bookingStatusLabel(value)}
                  <small>
                    {value === 'all' ? reservations.length : reservations.filter((b) => b.status === value).length}
                  </small>
                </button>
              ))}
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{t('admin.colListing')}</th>
                    <th>{t('admin.colGuest')}</th>
                    <th>{t('admin.colHost')}</th>
                    <th>{t('admin.colDates')}</th>
                    <th>{t('admin.colGuests')}</th>
                    <th>{t('admin.colTotal')}</th>
                    <th>{t('admin.colStatus')}</th>
                    <th>{t('admin.colBooked')}</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleBookings.map((booking) => {
                    const property = propertyById.get(String(booking.propertyId))
                    return (
                      <tr key={booking.id}>
                        <td>
                          <strong>{property?.title ?? t('common.stayUnpublished')}</strong>
                        </td>
                        <td>{names[String(booking.guestId)] ?? '—'}</td>
                        <td>{property ? names[String(property.ownerId)] ?? '—' : '—'}</td>
                        <td className="num">
                          {formatDate(booking.checkIn)} {t('common.rangeArrow')} {formatDate(booking.checkOut)}
                          <small className="admin-sub">{t('common.nights', { count: nightsOf(booking) })}</small>
                        </td>
                        <td className="num">{booking.guestCount ?? 1}</td>
                        <td className="num">{formatMoney(Number(booking.totalAmount ?? 0), booking.currency)}</td>
                        <td>
                          <span className={`status-pill ${bookingStatusTone(booking.status)}`}>
                            {bookingStatusLabel(booking.status)}
                          </span>
                        </td>
                        <td>{relativeTime(booking.createdAt, language)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {visibleBookings.length === 0 && !bookings.isLoading && (
                <p className="admin-empty-row">{t('admin.noRows')}</p>
              )}
            </div>
          </div>
        )}

        {tab === 'users' && isAdmin && user && <AdminUsersPanel currentUserId={String(user.id)} />}

        {tab === 'operations' && isAdmin && (
          <div className="admin-panel" key="operations">
            <div className={`ops-banner ${status?.overall ?? 'checking'}`}>
              <span className="ops-banner-dot" aria-hidden="true" />
              <div>
                <strong>
                  {statusError
                    ? t('admin.statusUnavailable')
                    : !status || status.overall === 'checking'
                      ? t('admin.statusChecking')
                      : status.overall === 'up'
                        ? t('admin.statusAllUp')
                        : status.overall === 'warn'
                          ? t('admin.statusDegraded')
                          : t('admin.statusDown')}
                </strong>
                <span>
                  {status?.generated_at
                    ? t('admin.statusUpdated', { when: relativeTime(status.generated_at, language) })
                    : t('admin.statusHint')}
                </span>
              </div>
              <a className="ghost-button" href={STATUS_PAGE_URL} target="_blank" rel="noreferrer">
                {t('admin.openStatusPage')}
              </a>
            </div>

            {statusGroups.length > 0 && (
              <div className="ops-groups">
                {statusGroups.map(([group, checks]) => (
                  <section className="ops-group" key={group}>
                    <h3>{group}</h3>
                    <ul>
                      {checks.map((check) => (
                        <li key={check.name} className={`ops-check ${check.status}`} title={check.detail || check.description}>
                          <span className="ops-dot" aria-hidden="true" />
                          <span className="ops-check-name">{check.name}</span>
                          <span className="ops-check-meta">
                            {check.latency_ms !== null ? `${Math.round(check.latency_ms)} ms` : '—'} ·{' '}
                            {check.uptime_percent.toFixed(check.uptime_percent === 100 ? 0 : 1)}%
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}

            <div className="ops-links-head">
              <h2>{t('admin.opsTitle')}</h2>
              <p>{t('admin.opsHint')}</p>
            </div>
            <div className="ops-links">
              {DASHBOARDS.map((dashboard) => (
                <a
                  key={dashboard.uid}
                  className="ops-link"
                  href={grafanaDashboard(dashboard.uid)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span className="ops-link-icon"><Icon name={dashboard.icon} size={18} /></span>
                  <span className="ops-link-copy">
                    <strong>{t(dashboard.titleKey)}</strong>
                    <small>{t(dashboard.bodyKey)}</small>
                  </span>
                  <Icon name="chevronRight" size={16} className="ops-link-arrow" />
                </a>
              ))}
              <a className="ops-link" href={KIBANA_LOGS_DASHBOARD} target="_blank" rel="noreferrer">
                <span className="ops-link-icon"><Icon name="chat" size={18} /></span>
                <span className="ops-link-copy">
                  <strong>{t('admin.opsLogs')}</strong>
                  <small>{t('admin.opsLogsBody')}</small>
                </span>
                <Icon name="chevronRight" size={16} className="ops-link-arrow" />
              </a>
              <a className="ops-link" href={KIBANA_DISCOVER} target="_blank" rel="noreferrer">
                <span className="ops-link-icon"><Icon name="search" size={18} /></span>
                <span className="ops-link-copy">
                  <strong>{t('admin.opsExplore')}</strong>
                  <small>{t('admin.opsExploreBody')}</small>
                </span>
                <Icon name="chevronRight" size={16} className="ops-link-arrow" />
              </a>
            </div>
          </div>
        )}
      </section>
    </AppShell>
  )
}

export default AdminDashboard
