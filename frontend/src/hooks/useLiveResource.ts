import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import { translate } from '../i18n'

const MIN_REFRESH_GAP_MS = 5000

/**
 * Re-runs `refresh` while the tab is visible: on an interval, when the window
 * regains focus and when the tab becomes visible again. This keeps lists
 * (stays, bookings, reservations) current without a manual reload.
 */
export function useAutoRefresh(refresh: () => void, intervalMs = 0) {
  const refreshRef = useRef(refresh)

  useEffect(() => {
    refreshRef.current = refresh
  })

  useEffect(() => {
    let lastRun = Date.now()

    const run = () => {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - lastRun < MIN_REFRESH_GAP_MS) return
      lastRun = Date.now()
      refreshRef.current()
    }

    const timer = intervalMs > 0 ? window.setInterval(run, intervalMs) : null
    window.addEventListener('focus', run)
    document.addEventListener('visibilitychange', run)

    return () => {
      if (timer !== null) window.clearInterval(timer)
      window.removeEventListener('focus', run)
      document.removeEventListener('visibilitychange', run)
    }
  }, [intervalMs])
}

type ResourceState<T> = {
  data: T | null
  error: string
  isLoading: boolean
}

type LiveResourceOptions = {
  /** Background refresh period in milliseconds; 0 refreshes on focus only. */
  intervalMs?: number
  fallbackError?: string
}

/**
 * Loads a resource, keeps it fresh in the background and exposes `mutate` for
 * optimistic local updates. A failed background refresh keeps the data that is
 * already on screen instead of replacing it with an error.
 */
export function useLiveResource<T>(loader: () => Promise<T>, options: LiveResourceOptions = {}) {
  const { intervalMs = 0, fallbackError = translate('errors.loadFailed') } = options
  const [state, setState] = useState<ResourceState<T>>({ data: null, error: '', isLoading: true })
  const loaderRef = useRef(loader)
  const fallbackRef = useRef(fallbackError)
  const requestRef = useRef(0)
  const isMountedRef = useRef(false)

  useEffect(() => {
    loaderRef.current = loader
    fallbackRef.current = fallbackError
  })

  const reload = useCallback(async () => {
    const request = requestRef.current + 1
    requestRef.current = request
    try {
      const data = await loaderRef.current()
      if (!isMountedRef.current || request !== requestRef.current) return
      setState({ data, error: '', isLoading: false })
    } catch (error) {
      if (!isMountedRef.current || request !== requestRef.current) return
      const message = error instanceof ApiError ? error.message : fallbackRef.current
      setState((current) => ({
        data: current.data,
        // Stale data stays usable; only a first load surfaces the error.
        error: current.data === null ? message : '',
        isLoading: false,
      }))
    }
  }, [])

  useEffect(() => {
    isMountedRef.current = true
    void reload()
    return () => {
      isMountedRef.current = false
    }
  }, [reload])

  useAutoRefresh(() => void reload(), intervalMs)

  const mutate = useCallback((update: (current: T) => T) => {
    setState((current) =>
      current.data === null ? current : { ...current, data: update(current.data) },
    )
  }, [])

  return { ...state, reload, mutate }
}
