import { useCallback, useRef } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'

const MAX_TILT = 3.6

function prefersCalmMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function usePointerFX<T extends HTMLElement>() {
  const ref = useRef<T>(null)

  const onPointerMove = useCallback((event: ReactPointerEvent<T>) => {
    const node = ref.current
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
