import { apiRequest, apiUrl, saveAccessToken } from '../api/client'

export type LoginInput = {
  email: string
  password: string
}

export type RegisterInput = {
  username: string
  email: string
  password: string
}

export type PasswordResetRequestInput = {
  email: string
}

export type AuthUser = {
  id: string | number
  username?: string
  email?: string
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
    // The auth API contract is { email, password, displayName, role };
    // public sign-up creates CLIENT accounts only.
    body: {
      email: input.email,
      password: input.password,
      displayName: input.username,
      role: 'CLIENT',
    },
    redirectOnUnauthorized: false,
  })
  storeToken(response)
  return response
}

export async function requestPasswordReset(input: PasswordResetRequestInput) {
  return apiRequest<void>('/auth/recovery', {
    method: 'POST',
    body: input,
    redirectOnUnauthorized: false,
  })
}

export type ResetPasswordInput = {
  token: string
  newPassword: string
}

export async function resetPassword(input: ResetPasswordInput) {
  return apiRequest<void>('/auth/reset-password', {
    method: 'POST',
    body: input,
    redirectOnUnauthorized: false,
  })
}

/**
 * Full-page URL that starts the Google OAuth2 handshake. The auth service
 * redirects back to /auth/callback on this origin with a single-use code.
 */
export function googleSignInUrl() {
  return apiUrl('/auth/google/authorize')
}

/** Swaps the one-time OAuth2 code for an access token and refresh cookie. */
export async function exchangeGoogleCode(code: string) {
  const response = await apiRequest<AuthResponse>('/auth/google/exchange', {
    method: 'POST',
    body: { code },
    redirectOnUnauthorized: false,
  })
  storeToken(response)
  return response
}
