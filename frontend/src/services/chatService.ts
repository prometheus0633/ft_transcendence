import { API_BASE_URL, apiRequest } from '../api/client'

export type Conversation = {
  id: string
  propertyId?: string | null
  peerId: string
  lastMessage?: string | null
  lastMessageAt?: string | null
  unreadCount: number
}

export type ChatMessage = {
  id: string
  conversationId: string
  senderId: string
  body: string
  createdAt: string
  clientMessageId?: string | null
}

export type PublicProfile = {
  id: string
  displayName?: string | null
  avatarUrl?: string | null
  role?: string | null
}

type Page<T> = {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export function listConversations() {
  return apiRequest<Page<Conversation>>('/conversations', { redirectOnUnauthorized: false })
}

export function createConversation(participantId: string, propertyId?: string) {
  return apiRequest<Conversation>('/conversations', {
    method: 'POST',
    body: { participantId, propertyId: propertyId ?? null },
    redirectOnUnauthorized: false,
  })
}

export function listMessages(conversationId: string) {
  return apiRequest<Page<ChatMessage>>(
    `/conversations/${conversationId}/messages?page=0&size=100`,
    { redirectOnUnauthorized: false },
  )
}

export function sendMessage(conversationId: string, body: string) {
  return apiRequest<ChatMessage>(`/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: {
      body,
      clientMessageId:
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random()}`,
    },
    redirectOnUnauthorized: false,
  })
}

export function markConversationRead(conversationId: string) {
  return apiRequest<void>(`/conversations/${conversationId}/read`, {
    method: 'POST',
    redirectOnUnauthorized: false,
  })
}

/** Display names and avatars for chat peers; never email addresses. */
export function getProfiles(ids: string[]) {
  const unique = Array.from(new Set(ids.filter(Boolean))).slice(0, 60)
  if (unique.length === 0) {
    return Promise.resolve<PublicProfile[]>([])
  }
  return apiRequest<PublicProfile[]>(`/users/profiles?ids=${unique.join(',')}`, {
    redirectOnUnauthorized: false,
  })
}

type WsTicket = { ticket: string; expiresIn: number }

/**
 * Builds the WebSocket URL for the chat socket. The ticket is single-use and
 * short lived; the server closes unauthenticated upgrades.
 */
export async function connectChatSocket() {
  const { ticket } = await apiRequest<WsTicket>('/chat/ws-ticket', {
    method: 'POST',
    redirectOnUnauthorized: false,
  })
  const url = new URL(`${API_BASE_URL}/ws/chat`, window.location.href)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  url.searchParams.set('ticket', ticket)
  return new WebSocket(url.toString())
}
