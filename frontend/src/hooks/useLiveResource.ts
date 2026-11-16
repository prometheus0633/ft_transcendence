import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import { translate } from '../i18n'
import { subscribeToInbox, getChatInboxSnapshot, subscribeToLiveEvents, type LiveEvent } from '../services/chatInbox'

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
  /**
   * WebSocket events that make this resource stale, by prefix ('booking.')
   * or full name ('availability.changed'). A matching event reloads at once;
   * the interval stays as a fallback while the socket is down.
   */
  liveEvents?: string[]
  /** Extra filter on the event payload, e.g. only this property's events. */
  liveFilter?: (event: LiveEvent) => boolean
}

/** Reloads on matching live events, and once after the socket reconnects. */
export function useLiveEvents(
  names: string[] | undefined,
  onEvent: () => void,
  filter?: (event: LiveEvent) => boolean,
) {
  const onEventRef = useRef(onEvent)
  const filterRef = useRef(filter)
  useEffect(() => {
    onEventRef.current = onEvent
    filterRef.current = filter
  })
  const key = (names ?? []).join('|')

  useEffect(() => {
    if (!key) return
    const wanted = key.split('|')
    let timer: ReturnType<typeof setTimeout> | null = null
    // Bursts (accept + availability) collapse into one reload.
    const schedule = () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => onEventRef.current(), 150)
    }
    const offEvents = subscribeToLiveEvents((event) => {
      const matches = wanted.some((name) =>
        name.endsWith('.') ? event.event.startsWith(name) : event.event === name,
      )
      if (matches && (!filterRef.current || filterRef.current(event))) schedule()
    })
    // Events sent while disconnected are lost: catch up when the socket is back.
    let wasDropped = getChatInboxSnapshot().hasDropped
    const offInbox = subscribeToInbox(() => {
      const { hasDropped, connection } = getChatInboxSnapshot()
      if (wasDropped && !hasDropped && connection === 'open') schedule()
      wasDropped = hasDropped
    })
    return () => {
      if (timer) clearTimeout(timer)
      offEvents()
      offInbox()
    }
  }, [key])
}

/**
 * Loads a resource, keeps it fresh in the background and exposes `mutate` for
 * optimistic local updates. A failed background refresh keeps the data that is
 * already on screen instead of replacing it with an error.
 */
export function useLiveResource<T>(loader: () => Promise<T>, options: LiveResourceOptions = {}) {
  const { intervalMs = 0, fallbackError = translate('errors.loadFailed'), liveEvents, liveFilter } = options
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
  useLiveEvents(liveEvents, () => void reload(), liveFilter)

  const mutate = useCallback((update: (current: T) => T) => {
    setState((current) =>
      current.data === null ? current : { ...current, data: update(current.data) },
    )
  }, [])

  return { ...state, reload, mutate }
}
