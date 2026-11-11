import { useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from 'react'
import { usePointerFX } from '../hooks/usePointerFX'
import { useReveal } from '../hooks/useReveal'
import { useI18n } from '../i18n'
import type { Property } from '../services/propertyService'
import PropertyImage from './PropertyImage'
import {
  formatMoney,
  getPricePerNight,
  getPropertyAvailability,
  getPropertyImages,
  todayInputValue,
} from '../utils/property'

type PropertyCardProps = {
  property: Property
  saved: boolean
  /** Position in the grid; staggers the entrance animation. */
  index?: number
  onOpen: () => void
  onToggleSave: () => void
}

function PropertyCard({ property, saved, index = 0, onOpen, onToggleSave }: PropertyCardProps) {
  const { t, language } = useI18n()
  const dir = language === 'ar' ? 'rtl' : 'ltr'
  const images = getPropertyImages(property)
  const [photoIndex, setPhotoIndex] = useState(0)
  const { ref: fxRef, onPointerMove, onPointerLeave } = usePointerFX<HTMLElement>()
  const revealRef = useReveal<HTMLElement>()
  const currentPhoto = Math.min(photoIndex, Math.max(0, images.length - 1))

  // One element, two hooks: the reveal observer and the pointer effects.
  const setCardRef = (node: HTMLElement | null) => {
    fxRef.current = node
    revealRef.current = node
  }

  function stepPhoto(event: MouseEvent, delta: number) {
    event.stopPropagation()
    setPhotoIndex((index) => (index + delta + images.length) % images.length)
  }

  function handleArtKey(event: KeyboardEvent) {
    if (images.length < 2) return
    const forward = dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight'
    const back = dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft'
    if (event.key === forward) setPhotoIndex((index) => (index + 1) % images.length)
    if (event.key === back) setPhotoIndex((index) => (index - 1 + images.length) % images.length)
  }
  const price = formatMoney(getPricePerNight(property), property.currency)
  const guests = property.maxGuests
  const today = todayInputValue()
  const isOpenNow = getPropertyAvailability(property).some(
    (range) => range.startDate <= today && range.endDate > today,
  )

  return (
    <article
      className="experience-card interactive-card reveal"
      ref={setCardRef}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      style={{ '--card-index': Math.min(index, 11) % 4 } as CSSProperties}
    >
      <span className="card-spotlight" aria-hidden="true" />
      <div className="experience-art" onKeyDown={handleArtKey}>
        <button
          className="property-image-button"
          type="button"
          onClick={onOpen}
          aria-label={t('card.viewDetails', { title: property.title })}
        >
          <span
            className="card-photo-track"
            style={{ '--photo-index': currentPhoto } as CSSProperties}
          >
            {(images.length > 0 ? images : ['']).map((src, photo) => (
              <span className="card-photo" key={`${src}-${photo}`} aria-hidden={photo !== currentPhoto}>
                {/* Only the visible photo and its neighbours load eagerly. */}
                {Math.abs(photo - currentPhoto) <= 1 ? (
                  <PropertyImage src={src} alt={photo === currentPhoto ? property.title : ''} />
                ) : null}
              </span>
            ))}
          </span>
        </button>
        {images.length > 1 && (
          <>
            <button
              className="card-photo-nav prev"
              type="button"
              aria-label={t('card.prevPhoto')}
              onClick={(event) => stepPhoto(event, -1)}
            >
              ‹
            </button>
            <button
              className="card-photo-nav next"
              type="button"
              aria-label={t('card.nextPhoto')}
              onClick={(event) => stepPhoto(event, 1)}
            >
              ›
            </button>
            <span className="card-photo-dots" aria-label={t('card.photoOf', { index: currentPhoto + 1, count: images.length })}>
              {images.slice(0, 6).map((_, dot) => (
                <span key={dot} className={dot === Math.min(currentPhoto, 5) ? 'active' : undefined} />
              ))}
            </span>
          </>
        )}
        {isOpenNow && <span className="card-badge">{t('card.availableNow')}</span>}
        {images.length > 1 && (
          <span className="card-photo-count" aria-label={t('card.photosAria', { count: images.length })}>
            ▣ {images.length}
          </span>
        )}
        <button
          className={saved ? 'save-button saved' : 'save-button'}
          type="button"
          aria-label={
            saved
              ? t('card.unsaveAria', { title: property.title })
              : t('card.saveAria', { title: property.title })
          }
          aria-pressed={saved}
          onClick={onToggleSave}
        >
          {/* Re-keying replays the pop animation each time the state flips. */}
          <span className="save-button-heart" key={saved ? 'saved' : 'unsaved'}>
            {saved ? '♥' : '♡'}
          </span>
        </button>
      </div>
      <div className="experience-details">
        <p className="card-category">{property.propertyType ?? t('card.entireStay')}</p>
        <h3>{property.title}</h3>
        <div className="card-meta">
          <span>⌖ {property.address}</span>
          <span>★ {t('card.upTo', { count: guests })}</span>
        </div>
        <div className="card-footer">
          <strong>
            {price} <small>{t('card.perNight')}</small>
          </strong>
          <button className="book-button" type="button" onClick={onOpen}>
            {t('common.viewStay')}
          </button>
        </div>
      </div>
    </article>
  )
}

/** Placeholder shown while the catalog loads, so the layout does not jump. */
export function PropertyCardSkeleton() {
  return (
    <div className="experience-card skeleton-card" aria-hidden="true">
      <div className="experience-art skeleton-block" />
      <div className="experience-details">
        <span className="skeleton-line short" />
        <span className="skeleton-line" />
        <span className="skeleton-line medium" />
        <span className="skeleton-line short" />
      </div>
    </div>
  )
}

export default PropertyCard
