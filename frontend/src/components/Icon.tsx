import type { SVGProps } from 'react'

// One hand-drawn stroke set for the whole app, so every screen uses the same
// line weight instead of mixing unicode glyphs from different fonts.
const paths = {
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.5 15.5 20 20',
  calendar: 'M4.5 6.5h15v13h-15zM4.5 10.5h15M8.5 4v4M15.5 4v4',
  heart:
    'M12 19.5s-7.5-4.4-7.5-10a4.2 4.2 0 0 1 7.5-2.6 4.2 4.2 0 0 1 7.5 2.6c0 5.6-7.5 10-7.5 10Z',
  chat: 'M4.5 5.5h15v10h-8l-4.5 3.5v-3.5h-2.5z',
  key: 'M14.5 9.5a4 4 0 1 1-1.2-2.8M13.3 6.7 20 13.4M17 10.4l2-2M15 8.4l1.5-1.5',
  home: 'M4.5 11 12 4.5l7.5 6.5M6.5 9.5v10h11v-10M10 19.5v-5h4v5',
  arch: 'M6 20V10a6 6 0 0 1 12 0v10M4 20h16M10 20v-6a2 2 0 0 1 4 0v6',
  logout: 'M14.5 7V4.5h-10v15h10V17M10 12h10M17 8.5l3.5 3.5-3.5 3.5',
  pin: 'M12 20.5s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11ZM12 11.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  users:
    'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM3 20c.5-3.6 3-5.5 6-5.5s5.5 1.9 6 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4M18.5 14.8c1.5.8 2.3 2.6 2.5 5.2',
  photos: 'M4.5 7.5h12v11h-12zM7.5 4.5h12v11M4.5 15.5l3.5-3.5 3 3 2-2 3.5 3.5',
  globe:
    'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM3.5 12h17M12 3.5c2.3 2.4 3.4 5.2 3.4 8.5s-1.1 6.1-3.4 8.5c-2.3-2.4-3.4-5.2-3.4-8.5s1.1-6.1 3.4-8.5Z',
  arrowUp: 'M12 19V5M6 11l6-6 6 6',
  chevronRight: 'M9.5 6l6 6-6 6',
  chevronLeft: 'M14.5 6l-6 6 6 6',
  star: 'M12 3.6l2.5 5.2 5.7.7-4.2 3.9 1.1 5.6L12 16.3 6.9 19l1.1-5.6-4.2-3.9 5.7-.7z',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2.5v2M12 19.5v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M2.5 12h2M19.5 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
  moon: 'M19.5 14.6A7.5 7.5 0 0 1 9.4 4.5a7.5 7.5 0 1 0 10.1 10.1Z',
  monitor: 'M3.5 5.5h17v11h-17zM9 20h6M12 16.5V20',
  layers: 'M12 4 3.5 8.5 12 13l8.5-4.5zM3.5 12.5 12 17l8.5-4.5M3.5 16.5 12 21l8.5-4.5',
  navigation: 'M4 11 20 4l-7 16-2-7z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  alert: 'M12 4.5 20.5 19.5h-17zM12 10v4M12 16.8v.2',
} as const

export type IconName = keyof typeof paths

type IconProps = SVGProps<SVGSVGElement> & { name: IconName; size?: number }

// Icons that point "forward" or "back" are mirrored in right-to-left layouts.
const DIRECTIONAL: ReadonlySet<IconName> = new Set<IconName>(['chevronRight', 'chevronLeft'])

function Icon({ name, size = 18, className, ...rest }: IconProps) {
  const classes = ['icon', DIRECTIONAL.has(name) ? 'icon-directional' : '', className ?? '']
    .filter(Boolean)
    .join(' ')
  return (
    <svg
      className={classes}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      <path d={paths[name]} />
    </svg>
  )
}

/** The brand mark: an open doorway inside a rounded tile. */
export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="var(--ink)" />
      <path d="M10 24V11.5a1.5 1.5 0 0 1 1.5-1.5h9a1.5 1.5 0 0 1 1.5 1.5V24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M16 10v14l6-2.5V12.5z" fill="#fff" />
      <circle cx="19.2" cy="17.4" r="1.1" fill="var(--accent-mid)" />
    </svg>
  )
}

export default Icon
