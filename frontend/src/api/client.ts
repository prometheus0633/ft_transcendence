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

type RequestOptions = Omit<RequestInit, 'body'> & {
  body?: unknown
  redirectOnUnauthorized?: boolean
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

function getErrorMessage(body: unknown, fallback: string) {
  if (typeof body === 'object' && body !== null) {
    const errorBody = body as { message?: unknown; error?: unknown; detail?: unknown }
    const message = errorBody.message ?? errorBody.error ?? errorBody.detail
    if (typeof message === 'string') {
      return message
    }
  }

  return typeof body === 'string' && body ? body : fallback
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, redirectOnUnauthorized = true, headers, ...requestInit } = options
  const token = getAccessToken()
  const requestHeaders = new Headers(headers)

  if (body !== undefined) {
    requestHeaders.set('Content-Type', 'application/json')
  }
  if (token) {
    requestHeaders.set('Authorization', `Bearer ${token}`)
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...requestInit,
    headers: requestHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const responseBody = await readResponseBody(response)

  if (!response.ok) {
    if (response.status === 401 && redirectOnUnauthorized) {
      // The SPA has no /login route: sign-in lives at the app root.
      clearAccessToken()
      window.location.assign('/')
    }

    throw new ApiError(
      getErrorMessage(responseBody, `Request failed with status ${response.status}`),
      response.status,
    )
  }

  return responseBody as T
}
