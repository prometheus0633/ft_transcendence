import { useCallback, useRef } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'

/** How far the card leans towards the pointer, in degrees. */
const MAX_TILT = 3.6

function prefersCalmMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Publishes the pointer position over a card as CSS custom properties:
 * `--spot-x` / `--spot-y` for the warm highlight, and `--tilt-x` / `--tilt-y`
 * for the subtle 3D lean. Writing to the element's style keeps the effect off
 * React's render path, so moving the mouse never re-renders the feed.
 */
export function usePointerFX<T extends HTMLElement>() {
  const ref = useRef<T>(null)

  const onPointerMove = useCallback((event: ReactPointerEvent<T>) => {
    const node = ref.current
    // Touch and pen have no hover state to react to.
    if (!node || event.pointerType !== 'mouse' || prefersCalmMotion()) return

    const rect = node.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    node.style.setProperty('--spot-x', `${x.toFixed(1)}px`)
    node.style.setProperty('--spot-y', `${y.toFixed(1)}px`)
    node.style.setProperty('--tilt-x', `${(((y / rect.height) - 0.5) * -2 * MAX_TILT).toFixed(2)}deg`)
    node.style.setProperty('--tilt-y', `${(((x / rect.width) - 0.5) * 2 * MAX_TILT).toFixed(2)}deg`)
  }, [])

  const onPointerLeave = useCallback(() => {
    const node = ref.current
    if (!node) return
    node.style.setProperty('--tilt-x', '0deg')
    node.style.setProperty('--tilt-y', '0deg')
  }, [])

  return { ref, onPointerMove, onPointerLeave }
}
