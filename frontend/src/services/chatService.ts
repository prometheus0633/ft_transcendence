import { apiRequest } from '../api/client'

export type Conversation = {
  id: string
  propertyId?: string
  peerName: string
  peerAvatarUrl?: string
  lastMessage?: string
  lastMessageAt?: string
  unreadCount: number
}

type ConversationPage = {
  items: Conversation[]
  total: number
  page: number
  pageSize: number
}

export function listConversations() {
  return apiRequest<ConversationPage>('/conversations')
}
