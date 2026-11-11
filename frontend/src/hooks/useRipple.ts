import { useEffect } from 'react'

const RIPPLE_TARGETS = [
  '.host-button',
  '.book-button',
  '.save-profile-button',
  '.ghost-button',
  '.category',
  '.view-switch',
  '.date-filter-button',
  '.login-form button',
  '.google-button',
  '.availability-apply',
  '.empty-state-action',
].join(',')

/**
 * One document-level listener gives the app's main buttons a soft ink ripple
 * from the point that was pressed. Being delegated, it also covers buttons
 * rendered later without any per-component wiring.
 */
export function useRipple() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    function handlePointerDown(event: PointerEvent) {
      const target = (event.target as Element | null)?.closest<HTMLElement>(RIPPLE_TARGETS)
      if (!target || (target as HTMLButtonElement).disabled) return

      const rect = target.getBoundingClientRect()
      const size = Math.max(rect.width, rect.height) * 2.2
      const ripple = document.createElement('span')
      ripple.className = 'ripple'
      ripple.style.width = ripple.style.height = `${size}px`
      ripple.style.left = `${event.clientX - rect.left - size / 2}px`
      ripple.style.top = `${event.clientY - rect.top - size / 2}px`
      target.classList.add('has-ripple')
      target.appendChild(ripple)
      ripple.addEventListener('animationend', () => ripple.remove(), { once: true })
    }

    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [])
}
