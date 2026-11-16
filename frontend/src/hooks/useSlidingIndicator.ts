import { useLayoutEffect, useRef } from 'react'

/**
 * Moves a highlight behind whichever child of the container carries the
 * `.active` class. The container gets `--ind-x`, `--ind-y`, `--ind-w` and
 * `--ind-h` custom properties, which a `::before` pseudo-element (or any
 * child) can use to glide between options instead of snapping.
 *
 * `activeKey` only needs to change when the selection changes; resizes and
 * font loading are tracked with a ResizeObserver.
 */
export function useSlidingIndicator<T extends HTMLElement>(activeKey: unknown) {
  const ref = useRef<T>(null)

  useLayoutEffect(() => {
    const container = ref.current
    if (!container) return

    const measure = () => {
      const active = container.querySelector<HTMLElement>(':scope > .active')
      if (!active) {
        container.style.setProperty('--ind-o', '0')
        return
      }
      container.style.setProperty('--ind-x', `${active.offsetLeft}px`)
      container.style.setProperty('--ind-y', `${active.offsetTop}px`)
      container.style.setProperty('--ind-w', `${active.offsetWidth}px`)
      container.style.setProperty('--ind-h', `${active.offsetHeight}px`)
      container.style.setProperty('--ind-o', '1')
      // The first measurement places the pill without animating it in from 0.
      if (!container.classList.contains('has-indicator')) {
        requestAnimationFrame(() => container.classList.add('has-indicator'))
      }
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    // Switching language flips the text direction and changes label widths
    // without resizing the container, so re-measure on those changes too.
    for (const child of Array.from(container.children)) observer.observe(child)
    const directionObserver = new MutationObserver(() => requestAnimationFrame(measure))
    directionObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['dir', 'lang'] })
    return () => {
      observer.disconnect()
      directionObserver.disconnect()
    }
  }, [activeKey])

  return ref
}
