import {
  API_BASE_URL,
  apiRequest,
  clearAccessToken,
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
}

export type PasswordResetRequestInput = {
  email: string
}

export type AuthUser = {
  id: string | number
  displayName?: string
  username?: string
  email?: string
  phoneNumber?: string
  role?: string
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

export function getGoogleAuthorizationUrl() {
  return `${API_BASE_URL}/auth/google/authorize`
}

export async function exchangeGoogleCode(code: string) {
  const response = await apiRequest<AuthResponse>('/auth/google/exchange', {
    method: 'POST',
    body: { code },
    redirectOnUnauthorized: false,
  })
  storeToken(response)
  return response
}

export async function requestPasswordReset(input: PasswordResetRequestInput) {
  return apiRequest<void>('/auth/forgot-password', {
    method: 'POST',
    body: input,
    redirectOnUnauthorized: false,
  })
}

export async function updateProfile(input: { phoneNumber: string }) {
  const response = await apiRequest<AuthUser>('/users/me', {
    method: 'PATCH',
    body: input,
    redirectOnUnauthorized: false,
  })
  saveStoredUser(response)
  return response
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
