import {
  connectChatSocket,
  listConversations,
  markConversationRead,
  type ChatMessage,
  type Conversation,
} from './chatService'

export type ChatConnection = 'idle' | 'connecting' | 'open' | 'offline'

export type ChatInboxState = {
  conversations: Conversation[]
  unreadTotal: number
  connection: ChatConnection
  isLoading: boolean
  error: string
}

const initialState: ChatInboxState = {
  conversations: [],
  unreadTotal: 0,
  connection: 'idle',
  isLoading: false,
  error: '',
}

let state: ChatInboxState = initialState
const stateListeners = new Set<() => void>()
const messageListeners = new Set<(message: ChatMessage) => void>()

let socket: WebSocket | null = null
let reconnectTimer: ReturnType<typeof setTimeout> | null = null
let sessionUserId: string | null = null
let activeConversationId: string | null = null
let generation = 0
let isStarted = false

function unreadTotalOf(conversations: Conversation[]) {
  return conversations.reduce((total, conversation) => total + (conversation.unreadCount || 0), 0)
}

function publish(patch: Partial<Omit<ChatInboxState, 'unreadTotal'>>) {
  state = {
    ...state,
    ...patch,
    unreadTotal: unreadTotalOf(patch.conversations ?? state.conversations),
  }
  stateListeners.forEach((listener) => listener())
}

function applyConversations(conversations: Conversation[]) {
  publish({ conversations })
}

function setConversation(conversationId: string, update: (item: Conversation) => Conversation) {
  applyConversations(
    state.conversations.map((conversation) =>
      conversation.id === conversationId ? update(conversation) : conversation,
    ),
  )
}

function notifyMessage(message: ChatMessage) {
  messageListeners.forEach((listener) => listener(message))
}

function scheduleReconnect(forGeneration: number) {
  if (!isStarted || forGeneration !== generation) return
  if (reconnectTimer) clearTimeout(reconnectTimer)
  reconnectTimer = setTimeout(() => connectSocket(forGeneration), 4000)
}

async function connectSocket(forGeneration: number) {
  if (!isStarted || forGeneration !== generation) return
  publish({ connection: 'connecting' })
  try {
    const next = await connectChatSocket()
    if (!isStarted || forGeneration !== generation) {
      next.close()
      return
    }
    socket = next
    next.onopen = () => {
      if (forGeneration === generation) publish({ connection: 'open' })
    }
    next.onmessage = (event) => {
      try {
        const payload = JSON.parse(String(event.data)) as {
          type?: string
          conversationId?: string
          message?: ChatMessage
        }
        if (payload.type !== 'message' || !payload.message) return
        handleIncoming(payload.message)
      } catch {
        // Ignore malformed frames rather than dropping the socket.
      }
    }
    next.onclose = () => {
      if (forGeneration !== generation) return
      publish({ connection: 'offline' })
      scheduleReconnect(forGeneration)
    }
    next.onerror = () => next.close()
  } catch {
    if (forGeneration !== generation) return
    publish({ connection: 'offline' })
    scheduleReconnect(forGeneration)
  }
}

function handleIncoming(message: ChatMessage) {
  const known = state.conversations.some(
    (conversation) => conversation.id === message.conversationId,
  )

  if (!known) {
    // A conversation started elsewhere while this tab was open. Pull the list
    // so it shows up, then the badge counts its unread message.
    void refreshInbox()
  } else {
    setConversation(message.conversationId, (conversation) => ({
      ...conversation,
      lastMessage: message.body,
      lastMessageAt: message.createdAt,
      unreadCount:
        message.conversationId === activeConversationId ||
        String(message.senderId) === sessionUserId
          ? 0
          : conversation.unreadCount + 1,
    }))
  }

  notifyMessage(message)
}

/** Loads the inbox without touching the socket; safe to call any time. */
export async function refreshInbox() {
  const forGeneration = generation
  try {
    const page = await listConversations()
    if (forGeneration !== generation) return
    applyConversations(page.items)
    publish({ error: '', isLoading: false })
  } catch (error) {
    if (forGeneration !== generation) return
    publish({
      error: error instanceof Error ? error.message : 'Unable to load conversations.',
      isLoading: false,
    })
  }
}

/**
 * Starts the single app-wide chat session. Idempotent for the same user so
 * page navigation never reconnects the socket.
 */
export function ensureChatSession(userId: string) {
  if (isStarted && sessionUserId === userId) return

  stopChatSession()
  isStarted = true
  sessionUserId = userId
  generation += 1
  const forGeneration = generation

  publish({ connection: 'connecting', isLoading: true, error: '', conversations: [] })
  void refreshInbox()
  void connectSocket(forGeneration)
}

export function stopChatSession() {
  isStarted = false
  sessionUserId = null
  activeConversationId = null
  generation += 1
  if (reconnectTimer) {
    clearTimeout(reconnectTimer)
    reconnectTimer = null
  }
  socket?.close()
  socket = null
  state = initialState
  stateListeners.forEach((listener) => listener())
}

export function setActiveConversation(conversationId: string | null) {
  activeConversationId = conversationId
  if (conversationId && state.conversations.some((item) => item.id === conversationId)) {
    markConversationReadInStore(conversationId)
  }
}

/** Hides the unread count immediately, then persists it. */
export function markConversationReadInStore(conversationId: string) {
  setConversation(conversationId, (conversation) => ({ ...conversation, unreadCount: 0 }))
  void markConversationRead(conversationId).catch(() => undefined)
}

/** Keeps the list in sync with a message sent from this tab. */
export function recordSentMessage(message: ChatMessage) {
  if (
    !state.conversations.some((conversation) => conversation.id === message.conversationId)
  ) {
    void refreshInbox()
    return
  }
  setConversation(message.conversationId, (conversation) => ({
    ...conversation,
    lastMessage: message.body,
    lastMessageAt: message.createdAt,
    unreadCount: 0,
  }))
}

export function getChatInboxSnapshot() {
  return state
}

export function subscribeToInbox(listener: () => void) {
  stateListeners.add(listener)
  return () => {
    stateListeners.delete(listener)
  }
}

export function subscribeToMessages(listener: (message: ChatMessage) => void) {
  messageListeners.add(listener)
  return () => {
    messageListeners.delete(listener)
  }
}
