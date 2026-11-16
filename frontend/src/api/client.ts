import { translate } from '../i18n'

// In development the Vite dev server proxies /api to the dockerised gateway
// (see vite.config.ts), so the SPA always talks to its own origin. Production
// builds can still point elsewhere with VITE_API_BASE_URL.
const configuredApiBaseUrl = import.meta.env.VITE_API_BASE_URL
export const API_BASE_URL = (
  import.meta.env.DEV ? '/api/v1' : (configuredApiBaseUrl ?? '/api/v1')
).replace(/\/+$/, '')
const TOKEN_STORAGE_KEY = 'rent_access_token'
const USER_STORAGE_KEY = 'rent_user'
const LEGACY_TOKEN_STORAGE_KEY = 'gather_access_token'
const LEGACY_USER_STORAGE_KEY = 'gather_user'

/** Fired when the session can no longer be renewed; the app returns to sign-in. */
export const SESSION_EXPIRED_EVENT = 'rent-session-expired'

type RequestOptions = Omit<RequestInit, 'body'> & {
  body?: unknown
  /** End the session when the request is still unauthorized after a refresh. */
  redirectOnUnauthorized?: boolean
  /** Set to false when a 401 means "wrong password", not "expired session". */
  refreshOnUnauthorized?: boolean
}

export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function getAccessToken() {
  return (
    sessionStorage.getItem(TOKEN_STORAGE_KEY) ??
    sessionStorage.getItem(LEGACY_TOKEN_STORAGE_KEY)
  )
}

export function saveAccessToken(token: string) {
  sessionStorage.setItem(TOKEN_STORAGE_KEY, token)
}

export function getStoredUser<T>() {
  const storedUser =
    sessionStorage.getItem(USER_STORAGE_KEY) ??
    sessionStorage.getItem(LEGACY_USER_STORAGE_KEY)
  if (!storedUser) {
    return null
  }

  try {
    return JSON.parse(storedUser) as T
  } catch {
    sessionStorage.removeItem(USER_STORAGE_KEY)
    return null
  }
}

export function saveStoredUser(user: unknown) {
  sessionStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user))
}

export function clearAccessToken() {
  sessionStorage.removeItem(TOKEN_STORAGE_KEY)
  sessionStorage.removeItem(USER_STORAGE_KEY)
  sessionStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY)
  sessionStorage.removeItem(LEGACY_USER_STORAGE_KEY)
}

async function readResponseBody(response: Response) {
  const text = await response.text()

  if (!text) {
    return null
  }

  try {
    return JSON.parse(text) as unknown
  } catch {
    return text
  }
}

function humanizeField(field: string) {
  const words = field.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

function getErrorMessage(body: unknown, fallback: string) {
  if (typeof body === 'object' && body !== null) {
    const errorBody = body as {
      message?: unknown
      error?: unknown
      detail?: unknown
      fieldErrors?: unknown
    }

    // The auth service reports validation problems per field; "Validation
    // failed" on its own tells the user nothing about what to change.
    if (typeof errorBody.fieldErrors === 'object' && errorBody.fieldErrors !== null) {
      const details = Object.entries(errorBody.fieldErrors as Record<string, unknown>)
        .filter(([, message]) => typeof message === 'string' && message)
        .map(([field, message]) => `${humanizeField(field)} ${String(message)}`)
      if (details.length > 0) {
        return `${details.join('. ')}.`
      }
    }

    const message = errorBody.message ?? errorBody.error ?? errorBody.detail
    if (typeof message === 'string' && message) {
      return message
    }
  }

  return typeof body === 'string' && body && !body.trimStart().startsWith('<') ? body : fallback
}

function fallbackMessage(status: number) {
  if (status === 413) return translate('errors.uploadTooLarge')
  if (status === 429) return translate('errors.tooManyAttempts')
  if (status >= 502 && status <= 504) {
    return translate('errors.serviceUnavailable')
  }
  return translate('errors.requestFailed', { status })
}

let refreshInFlight: Promise<string | null> | null = null

/** A new token, or null; `noSession` means the browser holds no refresh cookie. */
type RefreshOutcome = { token: string | null; noSession: boolean }

async function requestNewAccessToken(): Promise<RefreshOutcome> {
  try {
    // The refresh token lives in an httpOnly cookie scoped to the auth paths.
    const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'same-origin',
    })
    // 204: there is no refresh cookie at all, so nothing to restore.
    if (response.status === 204) return { token: null, noSession: true }
    if (!response.ok) return { token: null, noSession: false }
    const body = (await readResponseBody(response)) as { accessToken?: unknown } | null
    const token = typeof body?.accessToken === 'string' && body.accessToken ? body.accessToken : null
    return { token, noSession: false }
  } catch {
    return { token: null, noSession: false }
  }
}

/**
 * Exchanges the refresh cookie for a new access token. Concurrent callers
 * share one request, because the server rotates the refresh token on use and
 * would reject a second, simultaneous exchange.
 */
export function refreshAccessToken(): Promise<string | null> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      let outcome = await requestNewAccessToken()
      if (!outcome.token && !outcome.noSession) {
        // Another tab may have rotated the cookie a moment ago; its new token
        // is already in the cookie jar, so one retry settles the race.
        await new Promise((resolve) => setTimeout(resolve, 350))
        outcome = await requestNewAccessToken()
      }
      const { token } = outcome
      if (token) saveAccessToken(token)
      return token
    })().finally(() => {
      refreshInFlight = null
    })
  }
  return refreshInFlight
}

function endSession() {
  clearAccessToken()
  window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const {
    body,
    redirectOnUnauthorized = true,
    refreshOnUnauthorized = true,
    headers,
    ...requestInit
  } = options

  const send = (token: string | null) => {
    const requestHeaders = new Headers(headers)
    if (body !== undefined) {
      requestHeaders.set('Content-Type', 'application/json')
    }
    if (token) {
      requestHeaders.set('Authorization', `Bearer ${token}`)
    }
    return fetch(`${API_BASE_URL}${path}`, {
      ...requestInit,
      headers: requestHeaders,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  }

  const token = getAccessToken()
  let response: Response
  try {
    response = await send(token)
  } catch {
    throw new ApiError(translate('errors.network'), 0)
  }

  // Access tokens are short lived. An expired one is renewed silently and the
  // request replayed once, so people are not signed out mid-task.
  const isAuthEndpoint = path.startsWith('/auth/')
  if (response.status === 401 && token && refreshOnUnauthorized && !isAuthEndpoint) {
    const renewed = await refreshAccessToken()
    if (renewed) {
      try {
        response = await send(renewed)
      } catch {
        throw new ApiError(translate('errors.network'), 0)
      }
    } else {
      endSession()
      throw new ApiError(translate('app.sessionExpired'), 401)
    }
  }

  const responseBody = await readResponseBody(response)

  if (!response.ok) {
    if (response.status === 401 && redirectOnUnauthorized && refreshOnUnauthorized) {
      endSession()
    }

    throw new ApiError(getErrorMessage(responseBody, fallbackMessage(response.status)), response.status)
  }

  return responseBody as T
}
