import { useSyncExternalStore, type MouseEvent } from 'react'
import { useSlidingIndicator } from '../hooks/useSlidingIndicator'
import { useI18n } from '../i18n'
import {
  getThemePreference,
  setThemePreference,
  subscribeToTheme,
  type ThemePreference,
} from '../utils/theme'
import Icon, { type IconName } from './Icon'

const OPTIONS: Array<{ value: ThemePreference; icon: IconName; labelKey: string }> = [
  { value: 'light', icon: 'sun', labelKey: 'theme.light' },
  { value: 'dark', icon: 'moon', labelKey: 'theme.dark' },
  { value: 'system', icon: 'monitor', labelKey: 'theme.system' },
]

function originOf(event: MouseEvent<HTMLElement>) {
  const rect = event.currentTarget.getBoundingClientRect()
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}

/**
 * `segmented` shows all three choices (sidebar); `compact` is one button that
 * cycles light → dark → system (sign-in pages and the phone bar).
 */
function ThemeToggle({ variant = 'segmented', className }: { variant?: 'segmented' | 'compact'; className?: string }) {
  const { t } = useI18n()
  const preference = useSyncExternalStore(subscribeToTheme, getThemePreference, getThemePreference)
  const groupRef = useSlidingIndicator<HTMLDivElement>(preference)

  if (variant === 'compact') {
    const index = OPTIONS.findIndex((option) => option.value === preference)
    const current = OPTIONS[index]
    const next = OPTIONS[(index + 1) % OPTIONS.length]
    return (
      <button
        className={className ? `theme-toggle-compact ${className}` : 'theme-toggle-compact'}
        type="button"
        title={t('theme.switchTo', { theme: t(next.labelKey) })}
        aria-label={t('theme.currentAria', { theme: t(current.labelKey) })}
        onClick={(event) => setThemePreference(next.value, originOf(event))}
      >
        <span className="theme-toggle-icon" key={current.value}>
          <Icon name={current.icon} size={17} />
        </span>
      </button>
    )
  }

  return (
    <div
      className={className ? `theme-toggle sliding-group ${className}` : 'theme-toggle sliding-group'}
      role="radiogroup"
      aria-label={t('theme.label')}
      ref={groupRef}
    >
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={preference === option.value}
          className={preference === option.value ? 'theme-option active' : 'theme-option'}
          title={t(option.labelKey)}
          onClick={(event) => setThemePreference(option.value, originOf(event))}
        >
          <Icon name={option.icon} size={15} />
          <span className="sr-only">{t(option.labelKey)}</span>
        </button>
      ))}
    </div>
  )
}

export default ThemeToggle
