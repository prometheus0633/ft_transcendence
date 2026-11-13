// Light, dark or follow the operating system. The choice is kept per browser;
// index.html applies it before the first paint so pages never flash white.

export type ThemePreference = 'light' | 'dark' | 'system'

const STORAGE_KEY = 'rent_theme'
const listeners = new Set<() => void>()
const media =
  typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null

function readPreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored === 'light' || stored === 'dark' || stored === 'system') return stored
  } catch {
    // Storage blocked: follow the system.
  }
  return 'system'
}

let preference: ThemePreference = readPreference()

function resolve(pref: ThemePreference): 'light' | 'dark' {
  if (pref === 'system') return media?.matches ? 'dark' : 'light'
  return pref
}

function paint(resolved: 'light' | 'dark') {
  const root = document.documentElement
  if (root.dataset.theme === resolved) return
  root.classList.add('theme-switching')
  root.dataset.theme = resolved
  document.querySelector('meta[name="theme-color"]')?.setAttribute(
    'content',
    resolved === 'dark' ? '#09090b' : '#fafafa',
  )
  window.setTimeout(() => root.classList.remove('theme-switching'), 400)
}

media?.addEventListener('change', () => {
  if (preference !== 'system') return
  paint(resolve('system'))
  listeners.forEach((listener) => listener())
})

export function getThemePreference() {
  return preference
}

export function getResolvedTheme() {
  return resolve(preference)
}

export function subscribeToTheme(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => { ready: Promise<void> }
}

/**
 * Switches theme. With a pointer origin and View Transitions support, the new
 * theme spreads out as a circle from where the user clicked.
 */
export function setThemePreference(next: ThemePreference, origin?: { x: number; y: number }) {
  preference = next
  try {
    localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // The theme still changes for this visit.
  }

  const resolved = resolve(next)
  const doc = document as ViewTransitionDocument
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const changes = document.documentElement.dataset.theme !== resolved

  if (origin && changes && doc.startViewTransition && !calm) {
    const radius = Math.hypot(
      Math.max(origin.x, window.innerWidth - origin.x),
      Math.max(origin.y, window.innerHeight - origin.y),
    )
    document.documentElement.classList.add('theme-reveal')
    const transition = doc.startViewTransition(() => {
      document.documentElement.dataset.theme = resolved
      document.querySelector('meta[name="theme-color"]')?.setAttribute(
        'content',
        resolved === 'dark' ? '#09090b' : '#fafafa',
      )
    })
    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${origin.x}px ${origin.y}px)`,
              `circle(${radius}px at ${origin.x}px ${origin.y}px)`,
            ],
          },
          { duration: 520, easing: 'cubic-bezier(.2, .7, .2, 1)', pseudoElement: '::view-transition-new(root)' },
        )
      })
      .catch(() => undefined)
      .finally(() => {
        window.setTimeout(() => document.documentElement.classList.remove('theme-reveal'), 600)
      })
  } else {
    paint(resolved)
  }
  listeners.forEach((listener) => listener())
}
