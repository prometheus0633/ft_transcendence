import {
  API_BASE_URL,
  apiRequest,
  clearAccessToken,
  getAccessToken,
  refreshAccessToken,
  saveAccessToken,
  saveStoredUser,
} from '../api/client'

export type LoginInput = {
  email: string
  password: string
}

export type RegisterInput = {
  username: string
  email: string
  password: string
  role?: 'CLIENT' | 'OWNER'
}

export type PasswordResetRequestInput = {
  email: string
}

export type AuthUser = {
  id: string | number
  displayName?: string
  username?: string
  email?: string
  role?: string
  avatarUrl?: string | null
}

export type AuthResponse = {
  token?: string
  access_token?: string
  accessToken?: string
  user?: AuthUser
}

function storeToken(response: AuthResponse) {
  const token = response.accessToken ?? response.token ?? response.access_token
  if (token) {
    saveAccessToken(token)
  }
  if (response.user) {
    saveStoredUser(response.user)
  }
}

export async function login(input: LoginInput) {
  const response = await apiRequest<AuthResponse>('/auth/login', {
    method: 'POST',
    body: input,
    redirectOnUnauthorized: false,
  })
  storeToken(response)
  return response
}

export async function register(input: RegisterInput) {
  const response = await apiRequest<AuthResponse>('/auth/register', {
    method: 'POST',
    body: {
      email: input.email,
      password: input.password,
      displayName: input.username,
      role: input.role ?? 'CLIENT',
    },
    redirectOnUnauthorized: false,
  })
  storeToken(response)
  return response
}

export function getGoogleAuthorizationUrl() {
  return `${API_BASE_URL}/auth/google/authorize`
}

// A Google exchange code is single use. React may run the callback effect
// twice in development, so the in-flight exchange is shared per code.
const googleExchanges = new Map<string, Promise<AuthResponse>>()

export function exchangeGoogleCode(code: string) {
  let exchange = googleExchanges.get(code)
  if (!exchange) {
    exchange = apiRequest<AuthResponse>('/auth/google/exchange', {
      method: 'POST',
      body: { code },
      redirectOnUnauthorized: false,
    }).then((response) => {
      storeToken(response)
      return response
    })
    googleExchanges.set(code, exchange)
  }
  return exchange
}

export async function requestPasswordReset(input: PasswordResetRequestInput) {
  return apiRequest<void>('/auth/recovery', {
    method: 'POST',
    body: input,
    redirectOnUnauthorized: false,
  })
}

export async function resetPassword(token: string, newPassword: string) {
  return apiRequest<void>('/auth/reset-password', {
    method: 'POST',
    body: { token, newPassword },
    redirectOnUnauthorized: false,
  })
}

export async function fetchCurrentUser() {
  const user = await apiRequest<AuthUser>('/users/me', { redirectOnUnauthorized: false })
  saveStoredUser(user)
  return user
}

/**
 * Restores a session in a tab that has no access token yet (a new tab or a
 * reopened browser) from the refresh cookie. Resolves to null when there is
 * nothing to restore.
 */
export async function restoreSession(): Promise<AuthUser | null> {
  if (!getAccessToken()) {
    const token = await refreshAccessToken()
    if (!token) return null
  }
  try {
    return await fetchCurrentUser()
  } catch {
    clearAccessToken()
    return null
  }
}

export async function updateProfile(input: { displayName: string }) {
  const user = await apiRequest<AuthUser>('/users/me', { method: 'PATCH', body: input })
  saveStoredUser(user)
  return user
}

export async function changePassword(input: {
  email?: string
  currentPassword: string
  newPassword: string
}) {
  await apiRequest<void>('/users/me/password', {
    method: 'PUT',
    body: { currentPassword: input.currentPassword, newPassword: input.newPassword },
    // Here a 401 means the current password is wrong, not that the session ended.
    redirectOnUnauthorized: false,
    refreshOnUnauthorized: false,
  })

  // Changing the password revokes every refresh token, this browser's
  // included. Signing in again keeps the current session alive.
  if (input.email) {
    try {
      await login({ email: input.email, password: input.newPassword })
    } catch {
      // The password is changed either way; the session simply ends at expiry.
    }
  }
}

export async function logout() {
  try {
    await apiRequest<void>('/auth/logout', {
      method: 'POST',
      redirectOnUnauthorized: false,
    })
  } finally {
    clearAccessToken()
  }
}
