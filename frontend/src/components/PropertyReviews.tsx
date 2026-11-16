import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ApiError } from '../api/client'
import { useI18n } from '../i18n'
import { listBookings, type Booking } from '../services/bookingService'
import { createReview, listReviews, type PropertyReview } from '../services/reviewService'
import { showToast } from '../services/toastService'
import { formatDate, todayInputValue } from '../utils/property'
import { formatRating } from '../utils/rating'
import { StarPicker, Stars } from './Rating'

/** Set by "Leave a review" on the bookings page so this section opens focused. */
export const REVIEW_FOCUS_KEY = 'rent_review_focus'

const COMMENT_LIMIT = 2000
const CLAMP_AT = 280

type SortOrder = 'newest' | 'highest' | 'lowest'

type PropertyReviewsProps = {
  propertyId: string
  userId: string | null
  isOwnListing: boolean
}

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

/** A booking can be reviewed once the host confirmed it and the stay is over. */
function isReviewable(booking: Booking, propertyId: string, today: string) {
  return (
    String(booking.propertyId) === propertyId &&
    (booking.status === 'CONFIRMED' || booking.status === 'COMPLETED') &&
    Boolean(booking.checkOut) &&
    (booking.checkOut ?? '') <= today
  )
}

function ReviewItem({ review }: { review: PropertyReview }) {
  const { t } = useI18n()
  const [expanded, setExpanded] = useState(false)
  const comment = review.comment?.trim() ?? ''
  const isLong = comment.length > CLAMP_AT

  return (
    <li className="review-item">
      <div className="review-head">
        <span className="review-avatar" aria-hidden="true">
          {initialsOf(review.guestName)}
        </span>
        <div className="review-who">
          <strong>{review.guestName}</strong>
          <time dateTime={review.createdAt}>{formatDate(review.createdAt)}</time>
        </div>
        <span className="review-score" aria-label={t('reviews.ratedAria', { count: review.rating })}>
          <Stars value={review.rating} size={13} />
        </span>
      </div>
      {comment ? (
        <p className={isLong && !expanded ? 'review-comment clamped' : 'review-comment'}>
          {comment}
        </p>
      ) : (
        <p className="review-comment muted">{t('reviews.noComment')}</p>
      )}
      {isLong && (
        <button className="review-more" type="button" onClick={() => setExpanded((open) => !open)}>
          {expanded ? t('reviews.showLess') : t('reviews.showMore')}
        </button>
      )}
    </li>
  )
}

function PropertyReviews({ propertyId, userId, isOwnListing }: PropertyReviewsProps) {
  const { t } = useI18n()
  const sectionRef = useRef<HTMLElement>(null)
  const [reviews, setReviews] = useState<PropertyReview[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [bookings, setBookings] = useState<Booking[]>([])
  const [scoreFilter, setScoreFilter] = useState<number | null>(null)
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest')
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [bookingId, setBookingId] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    listReviews(propertyId)
      .then((list) => {
        if (!active) return
        setReviews(Array.isArray(list) ? list : [])
        setLoadError('')
      })
      .catch(() => {
        if (active) setLoadError(t('reviews.loadFailed'))
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [propertyId, reloadKey, t])

  useEffect(() => {
    if (!userId || isOwnListing) return
    let active = true
    listBookings()
      .then((list) => {
        if (active) setBookings(Array.isArray(list) ? list : [])
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [userId, isOwnListing])

  const today = todayInputValue()
  const reviewedBookings = useMemo(() => new Set(reviews.map((review) => String(review.bookingId))), [reviews])
  const finishedStays = bookings.filter((booking) => isReviewable(booking, propertyId, today))
  const openStays = finishedStays.filter((booking) => !reviewedBookings.has(String(booking.id)))
  const selectedBookingId = openStays.some((booking) => String(booking.id) === bookingId)
    ? bookingId
    : String(openStays[0]?.id ?? '')

  // Arriving from "Leave a review": bring the form into view once it exists.
  useEffect(() => {
    if (isLoading || openStays.length === 0) return
    let focus: string | null
    try {
      focus = sessionStorage.getItem(REVIEW_FOCUS_KEY)
    } catch {
      return
    }
    if (focus !== propertyId) return
    try {
      sessionStorage.removeItem(REVIEW_FOCUS_KEY)
    } catch {
      // Storage can be unavailable; the form is still on the page.
    }
    sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    sectionRef.current?.querySelector<HTMLButtonElement>('.star-option')?.focus({ preventScroll: true })
  }, [isLoading, openStays.length, propertyId])

  const count = reviews.length
  const average = count ? reviews.reduce((sum, review) => sum + review.rating, 0) / count : 0
  const distribution = [5, 4, 3, 2, 1].map((score) => ({
    score,
    total: reviews.filter((review) => review.rating === score).length,
  }))

  const visibleReviews = useMemo(() => {
    const filtered = scoreFilter ? reviews.filter((review) => review.rating === scoreFilter) : reviews
    return [...filtered].sort((a, b) => {
      if (sortOrder === 'highest') return b.rating - a.rating || b.createdAt.localeCompare(a.createdAt)
      if (sortOrder === 'lowest') return a.rating - b.rating || b.createdAt.localeCompare(a.createdAt)
      return b.createdAt.localeCompare(a.createdAt)
    })
  }, [reviews, scoreFilter, sortOrder])

  async function submit() {
    if (!rating) {
      setFormError(t('reviews.needScore'))
      return
    }
    if (!selectedBookingId) return
    setIsSubmitting(true)
    setFormError('')
    try {
      const result = await createReview(propertyId, {
        bookingId: selectedBookingId,
        rating,
        comment: comment.trim() || undefined,
      })
      setReviews((current) => [result.review, ...current])
      setRating(0)
      setComment('')
      setScoreFilter(null)
      showToast(t('reviews.posted'), 'success')
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : t('reviews.postFailed'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="reviews-section" id="reviews" ref={sectionRef} aria-labelledby="reviews-title">
      <div className="reviews-header">
        <h2 id="reviews-title">{t('reviews.title')}</h2>
        {count > 0 && (
          <span className="reviews-header-score">
            <Stars value={average} size={15} />
            <strong>{formatRating(average)}</strong>
            <span>· {t('reviews.count', { count })}</span>
          </span>
        )}
      </div>

      {openStays.length > 0 && (
        <form
          className="review-form"
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          <div className="review-form-intro">
            <strong>{t('reviews.formTitle')}</strong>
            <span>{t('reviews.formHint')}</span>
          </div>
          {openStays.length > 1 && (
            <label className="review-stay-select">
              <span>{t('reviews.whichStay')}</span>
              <select value={selectedBookingId} onChange={(event) => setBookingId(event.target.value)}>
                {openStays.map((booking) => (
                  <option value={String(booking.id)} key={booking.id}>
                    {formatDate(booking.checkIn)} – {formatDate(booking.checkOut)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <StarPicker
            value={rating}
            onChange={(score) => {
              setRating(score)
              setFormError('')
            }}
            disabled={isSubmitting}
          />
          <label className="review-comment-field">
            <span className="sr-only">{t('reviews.commentLabel')}</span>
            <textarea
              value={comment}
              maxLength={COMMENT_LIMIT}
              rows={4}
              placeholder={t('reviews.commentPlaceholder')}
              onChange={(event) => setComment(event.target.value)}
              disabled={isSubmitting}
            />
            <small className={comment.length > COMMENT_LIMIT - 100 ? 'near-limit' : undefined}>
              {comment.length} / {COMMENT_LIMIT}
            </small>
          </label>
          {formError && (
            <p className="error-message" role="alert">
              {formError}
            </p>
          )}
          <div className="review-form-actions">
            <button className="host-button" type="submit" disabled={isSubmitting || !rating}>
              {isSubmitting ? t('reviews.posting') : t('reviews.post')}
            </button>
          </div>
        </form>
      )}

      {openStays.length === 0 && finishedStays.length > 0 && (
        <p className="review-thanks">{t('reviews.alreadyReviewed')}</p>
      )}

      {isLoading ? (
        <div className="reviews-skeleton" aria-busy="true">
          <span className="skeleton-line medium" />
          <span className="skeleton-line tall" />
          <span className="skeleton-line tall" />
        </div>
      ) : loadError ? (
        <div className="reviews-empty">
          <p>{loadError}</p>
          <button
            className="ghost-button"
            type="button"
            onClick={() => {
              setIsLoading(true)
              setReloadKey((key) => key + 1)
            }}
          >
            {t('common.tryAgain')}
          </button>
        </div>
      ) : count === 0 ? (
        <div className="reviews-empty">
          <Stars value={0} size={20} />
          <p>{isOwnListing ? t('reviews.emptyHost') : t('reviews.empty')}</p>
        </div>
      ) : (
        <div className="reviews-body">
          <div className="reviews-summary">
            <div className="reviews-average">
              <strong>{formatRating(average)}</strong>
              <Stars value={average} size={16} />
              <span>{t('reviews.count', { count })}</span>
            </div>
            <ul className="reviews-bars" aria-label={t('reviews.breakdownAria')}>
              {distribution.map(({ score, total }) => (
                <li key={score}>
                  <button
                    type="button"
                    className={scoreFilter === score ? 'reviews-bar active' : 'reviews-bar'}
                    aria-pressed={scoreFilter === score}
                    disabled={total === 0}
                    onClick={() => setScoreFilter((current) => (current === score ? null : score))}
                    title={t('reviews.filterTitle', { count: score })}
                  >
                    <span className="reviews-bar-label">{score}</span>
                    <span
                      className="reviews-bar-track"
                      style={{ '--bar': `${count ? (total / count) * 100 : 0}%` } as CSSProperties}
                    >
                      <span />
                    </span>
                    <span className="reviews-bar-total">{total}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="reviews-list-wrap">
            <div className="reviews-toolbar">
              {scoreFilter ? (
                <button className="reviews-filter-chip" type="button" onClick={() => setScoreFilter(null)}>
                  {t('reviews.filtered', { count: scoreFilter })} <span aria-hidden="true">×</span>
                </button>
              ) : (
                <span className="reviews-toolbar-note">{t('reviews.showing', { count: visibleReviews.length })}</span>
              )}
              <label className="sort-select">
                <span className="sr-only">{t('reviews.sortAria')}</span>
                <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value as SortOrder)}>
                  <option value="newest">{t('reviews.sortNewest')}</option>
                  <option value="highest">{t('reviews.sortHighest')}</option>
                  <option value="lowest">{t('reviews.sortLowest')}</option>
                </select>
              </label>
            </div>
            <ul className="review-list" key={`${scoreFilter}-${sortOrder}`}>
              {visibleReviews.map((review) => (
                <ReviewItem review={review} key={review.id} />
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  )
}

export default PropertyReviews
