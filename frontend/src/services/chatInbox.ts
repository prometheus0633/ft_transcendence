import { translate } from '../i18n'
import {
  connectChatSocket,
  listConversations,
  markConversationRead,
  type ChatMessage,
  type Conversation,
} from './chatService'
import {
  markConversationNotificationsRead,
  receiveNotification,
  refreshNotifications,
  type Notification,
} from './notificationService'

export type ChatConnection = 'idle' | 'connecting' | 'open' | 'offline'

export type ChatInboxState = {
  conversations: Conversation[]
  unreadTotal: number
  connection: ChatConnection
  /** True after the socket dropped once: the UI shows "reconnecting". */
  hasDropped: boolean
  /** Chat peers that currently have at least one open tab. */
  onlineUserIds: string[]
  /** Conversations whose other participant is typing right now. */
  typingConversationIds: string[]
  isLoading: boolean
  error: string
}

/** A domain event pushed by the backend (booking.*, property.*, availability.changed). */
export type LiveEvent = { event: string; data: Record<string, unknown> }

const initialState: ChatInboxState = {
  conversations: [],
  unreadTotal: 0,
  connection: 'idle',
  hasDropped: false,
  onlineUserIds: [],
  typingConversationIds: [],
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
let hasConnectedOnce = false
const reconnectListeners = new Set<() => void>()
const liveEventListeners = new Set<(event: LiveEvent) => void>()

// Reconnect with exponential backoff (1s, 2s, 4s ... 30s) plus jitter, so a
// restarted server is not hit by every tab at the same instant.
const BACKOFF_BASE_MS = 1000
const BACKOFF_MAX_MS = 30_000
let reconnectAttempt = 0

// Heartbeat: a ping every 25s; no frame for 10s after it means the connection
// is dead (sleeping laptop, dropped Wi-Fi) even if the browser has not noticed.
const HEARTBEAT_INTERVAL_MS = 25_000
const HEARTBEAT_TIMEOUT_MS = 10_000
let heartbeatTimer: ReturnType<typeof setInterval> | null = null
let heartbeatDeadline: ReturnType<typeof setTimeout> | null = null

const TYPING_SEND_GAP_MS = 1500
const TYPING_SHOW_MS = 4000
const lastTypingSent = new Map<string, number>()
const typingTimers = new Map<string, ReturnType<typeof setTimeout>>()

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
  const delay = Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** reconnectAttempt)
  reconnectAttempt += 1
  reconnectTimer = setTimeout(
    () => connectSocket(forGeneration),
    delay / 2 + Math.random() * (delay / 2),
  )
}

/** Skips the backoff wait, e.g. when the network comes back. */
function reconnectNow() {
  if (!isStarted || state.connection === 'open' || state.connection === 'connecting') return
  if (reconnectTimer) clearTimeout(reconnectTimer)
  reconnectAttempt = 0
  void connectSocket(generation)
}

/**
 * Closing a socket that is still CONNECTING makes the browser log a warning
 * ("closed before the connection is established"); let it open, then close it.
 */
function closeQuietly(target: WebSocket) {
  target.onmessage = null
  target.onclose = null
  target.onerror = null
  if (target.readyState === WebSocket.CONNECTING) {
    target.onopen = () => target.close()
  } else {
    target.onopen = null
    target.close()
  }
}

function stopHeartbeat() {
  if (heartbeatTimer) clearInterval(heartbeatTimer)
  if (heartbeatDeadline) clearTimeout(heartbeatDeadline)
  heartbeatTimer = null
  heartbeatDeadline = null
}

function startHeartbeat(target: WebSocket) {
  stopHeartbeat()
  heartbeatTimer = setInterval(() => {
    if (target.readyState !== WebSocket.OPEN) return
    target.send(JSON.stringify({ type: 'ping' }))
    if (heartbeatDeadline) clearTimeout(heartbeatDeadline)
    heartbeatDeadline = setTimeout(() => target.close(4000, 'heartbeat timeout'), HEARTBEAT_TIMEOUT_MS)
  }, HEARTBEAT_INTERVAL_MS)
}

/** Any frame proves the connection is alive. */
function markAlive() {
  if (heartbeatDeadline) clearTimeout(heartbeatDeadline)
  heartbeatDeadline = null
}

function setOnline(userIds: string[], online: boolean) {
  const next = new Set(state.onlineUserIds)
  userIds.forEach((id) => (online ? next.add(id) : next.delete(id)))
  publish({ onlineUserIds: [...next] })
}

function showTyping(conversationId: string) {
  const existing = typingTimers.get(conversationId)
  if (existing) clearTimeout(existing)
  if (!state.typingConversationIds.includes(conversationId)) {
    publish({ typingConversationIds: [...state.typingConversationIds, conversationId] })
  }
  typingTimers.set(
    conversationId,
    setTimeout(() => clearTyping(conversationId), TYPING_SHOW_MS),
  )
}

function clearTyping(conversationId: string) {
  const timer = typingTimers.get(conversationId)
  if (timer) clearTimeout(timer)
  typingTimers.delete(conversationId)
  if (state.typingConversationIds.includes(conversationId)) {
    publish({
      typingConversationIds: state.typingConversationIds.filter((id) => id !== conversationId),
    })
  }
}

function handleFrame(payload: {
  type?: string
  message?: ChatMessage
  event?: string
  data?: Record<string, unknown>
  online?: unknown
  userId?: unknown
  conversationId?: unknown
  notification?: Notification
}) {
  switch (payload.type) {
    case 'message':
      if (payload.message) {
        clearTyping(payload.message.conversationId)
        handleIncoming(payload.message)
      }
      break
    case 'event':
      if (typeof payload.event === 'string') {
        const live: LiveEvent = { event: payload.event, data: payload.data ?? {} }
        liveEventListeners.forEach((listener) => listener(live))
      }
      break
    case 'notification':
      if (payload.notification) {
        receiveNotification(payload.notification)
        // Already looking at that conversation: nothing new to flag.
        if (
          payload.notification.type === 'message.created' &&
          String(payload.notification.data.conversationId) === activeConversationId
        ) {
          markConversationNotificationsRead(String(payload.notification.data.conversationId))
        }
      }
      break
    case 'presence-snapshot':
      if (Array.isArray(payload.online)) setOnline(payload.online.map(String), true)
      break
    case 'presence':
      if (payload.userId) setOnline([String(payload.userId)], payload.online === true)
      break
    case 'typing':
      if (payload.conversationId) showTyping(String(payload.conversationId))
      break
    default:
      // pong and ack only prove liveness.
      break
  }
}

async function connectSocket(forGeneration: number) {
  if (!isStarted || forGeneration !== generation) return
  publish({ connection: 'connecting' })
  try {
    const next = await connectChatSocket()
    if (!isStarted || forGeneration !== generation) {
      closeQuietly(next)
      return
    }
    socket = next
    next.onopen = () => {
      if (forGeneration !== generation) return
      const isReconnect = hasConnectedOnce
      hasConnectedOnce = true
      reconnectAttempt = 0
      startHeartbeat(next)
      // Presence is re-sent by the server for the new connection.
      publish({ connection: 'open', hasDropped: false, onlineUserIds: [] })
      // Frames sent while the socket was down are gone; reload the inbox so
      // the list and badges catch up, and let open threads reload too.
      if (isReconnect) {
        void refreshInbox()
        void refreshNotifications()
        reconnectListeners.forEach((listener) => listener())
      }
    }
    next.onmessage = (event) => {
      markAlive()
      try {
        handleFrame(JSON.parse(String(event.data)))
      } catch {
        // Ignore malformed frames rather than dropping the socket.
      }
    }
    next.onclose = () => {
      if (forGeneration !== generation) return
      stopHeartbeat()
      if (socket === next) socket = null
      typingTimers.forEach((timer) => clearTimeout(timer))
      typingTimers.clear()
      publish({
        connection: 'offline',
        hasDropped: hasConnectedOnce,
        onlineUserIds: [],
        typingConversationIds: [],
      })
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

  const isMine = String(message.senderId) === sessionUserId
  const isOpen = message.conversationId === activeConversationId

  if (!isMine && isOpen) {
    // The thread is on screen, so the message is read. Persist that, otherwise
    // the unread badge comes back after the next reload.
    void markConversationRead(message.conversationId).catch(() => undefined)
  }

  if (!known) {
    // A conversation started elsewhere while this tab was open. Pull the list
    // so it shows up, then the badge counts its unread message.
    void refreshInbox()
  } else {
    setConversation(message.conversationId, (conversation) => ({
      ...conversation,
      lastMessage: message.body,
      lastMessageAt: message.createdAt,
      unreadCount: isOpen || isMine ? 0 : conversation.unreadCount + 1,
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
    // The open thread is being read, whatever the server counted meanwhile.
    const openId = activeConversationId
    const hasUnreadOpen = page.items.some((item) => item.id === openId && item.unreadCount > 0)
    applyConversations(
      page.items.map((item) => (item.id === openId ? { ...item, unreadCount: 0 } : item)),
    )
    publish({ error: '', isLoading: false })
    if (openId && hasUnreadOpen) {
      void markConversationRead(openId).catch(() => undefined)
    }
  } catch (error) {
    if (forGeneration !== generation) return
    publish({
      error: error instanceof Error ? error.message : translate('messages.loadInboxFailed'),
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
  reconnectAttempt = 0
  generation += 1
  const forGeneration = generation

  publish({ connection: 'connecting', isLoading: true, error: '', conversations: [] })
  void refreshInbox()
  void connectSocket(forGeneration)
}

export function stopChatSession() {
  isStarted = false
  hasConnectedOnce = false
  sessionUserId = null
  stopHeartbeat()
  typingTimers.forEach((timer) => clearTimeout(timer))
  typingTimers.clear()
  lastTypingSent.clear()
  activeConversationId = null
  generation += 1
  if (reconnectTimer) {
    clearTimeout(reconnectTimer)
    reconnectTimer = null
  }
  if (socket) closeQuietly(socket)
  socket = null
  state = initialState
  stateListeners.forEach((listener) => listener())
}

export function setActiveConversation(conversationId: string | null) {
  activeConversationId = conversationId
  if (conversationId) markConversationNotificationsRead(conversationId)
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

/** Runs after the socket reconnects, so an open thread can reload what it missed. */
export function subscribeToReconnect(listener: () => void) {
  reconnectListeners.add(listener)
  return () => {
    reconnectListeners.delete(listener)
  }
}

/** Domain events (bookings, listings) pushed over the socket. */
export function subscribeToLiveEvents(listener: (event: LiveEvent) => void) {
  liveEventListeners.add(listener)
  return () => {
    liveEventListeners.delete(listener)
  }
}

/** Tells the other participant we are typing; throttled, never stored. */
export function sendTyping(conversationId: string) {
  if (!socket || socket.readyState !== WebSocket.OPEN) return
  const now = Date.now()
  if (now - (lastTypingSent.get(conversationId) ?? 0) < TYPING_SEND_GAP_MS) return
  lastTypingSent.set(conversationId, now)
  socket.send(JSON.stringify({ type: 'typing', conversationId }))
}

// The browser knows before the heartbeat does: reconnect as soon as the
// network or the tab comes back instead of waiting for the backoff timer.
if (typeof window !== 'undefined') {
  window.addEventListener('online', reconnectNow)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') reconnectNow()
  })
}
