import { useLayoutEffect, useRef } from 'react'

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
      if (!container.classList.contains('has-indicator')) {
        requestAnimationFrame(() => container.classList.add('has-indicator'))
      }
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(container)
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
