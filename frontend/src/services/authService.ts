import { apiRequest, saveAccessToken } from '../api/client'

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
  user?: AuthUser
}

function storeToken(response: AuthResponse) {
  const token = response.token ?? response.access_token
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
    body: input,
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
