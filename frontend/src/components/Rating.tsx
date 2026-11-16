import { useId, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { useI18n } from '../i18n'

const STAR_PATH =
  'M12 3.6l2.5 5.2 5.7.7-4.2 3.9 1.1 5.6L12 16.3 6.9 19l1.1-5.6-4.2-3.9 5.7-.7z'

type StarsProps = { value: number; size?: number; className?: string }

/** Read-only stars; fractional scores fill the last star partially. */
export function Stars({ value, size = 14, className }: StarsProps) {
  const clamped = Math.max(0, Math.min(5, value))
  return (
    <span
      className={className ? `stars ${className}` : 'stars'}
      style={{ '--stars-fill': `${(clamped / 5) * 100}%`, '--star-size': `${size}px` } as CSSProperties}
      aria-hidden="true"
    >
      <span className="stars-track">
        {Array.from({ length: 5 }, (_, index) => (
          <svg key={index} viewBox="0 0 24 24" width={size} height={size}>
            <path d={STAR_PATH} />
          </svg>
        ))}
      </span>
      <span className="stars-fill">
        {Array.from({ length: 5 }, (_, index) => (
          <svg key={index} viewBox="0 0 24 24" width={size} height={size}>
            <path d={STAR_PATH} />
          </svg>
        ))}
      </span>
    </span>
  )
}

type StarPickerProps = {
  value: number
  onChange: (value: number) => void
  disabled?: boolean
}

/**
 * A radio group drawn as stars. Hovering previews a score, arrow keys move it,
 * and the label under the stars says what each score means.
 */
export function StarPicker({ value, onChange, disabled }: StarPickerProps) {
  const { t } = useI18n()
  const [hovered, setHovered] = useState(0)
  const labelId = useId()
  const shown = hovered || value

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (disabled) return
    const rtl = document.documentElement.dir === 'rtl'
    const up = rtl ? ['ArrowLeft', 'ArrowUp'] : ['ArrowRight', 'ArrowUp']
    const down = rtl ? ['ArrowRight', 'ArrowDown'] : ['ArrowLeft', 'ArrowDown']
    if (up.includes(event.key)) {
      event.preventDefault()
      onChange(Math.min(5, (value || 0) + 1))
    } else if (down.includes(event.key)) {
      event.preventDefault()
      onChange(Math.max(1, (value || 2) - 1))
    }
  }

  return (
    <div className="star-picker">
      <div
        className="star-picker-stars"
        role="radiogroup"
        aria-labelledby={labelId}
        onKeyDown={handleKey}
        onPointerLeave={() => setHovered(0)}
      >
        {[1, 2, 3, 4, 5].map((score) => (
          <button
            key={score}
            type="button"
            role="radio"
            aria-checked={value === score}
            aria-label={t('reviews.starsAria', { count: score })}
            tabIndex={value === score || (!value && score === 1) ? 0 : -1}
            className={score <= shown ? 'star-option on' : 'star-option'}
            style={{ '--star-index': score } as CSSProperties}
            disabled={disabled}
            onPointerEnter={() => setHovered(score)}
            onClick={() => onChange(score)}
          >
            <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">
              <path d={STAR_PATH} />
            </svg>
          </button>
        ))}
      </div>
      <span className="star-picker-label" id={labelId} aria-live="polite">
        {shown ? t(`reviews.scale${shown}`) : t('reviews.pickScore')}
      </span>
    </div>
  )
}
