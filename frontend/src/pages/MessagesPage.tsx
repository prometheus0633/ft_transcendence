import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import AppShell, { type ShellSection } from '../components/AppShell'
import { ApiError } from '../api/client'
import type { AuthUser } from '../services/authService'
import {
  getProfiles,
  listMessages,
  sendMessage,
  type ChatMessage,
  type PublicProfile,
} from '../services/chatService'
import {
  getChatInboxSnapshot,
  markConversationReadInStore,
  recordSentMessage,
  refreshInbox,
  setActiveConversation,
  subscribeToInbox,
  subscribeToMessages,
} from '../services/chatInbox'
import { listProperties, type Property } from '../services/propertyService'
import '../App.css'

type MessagesPageProps = {
  user: AuthUser | null
  savedCount: number
  initialConversationId?: string | null
  initialError?: string
  onNavigate: (section: ShellSection) => void
  onLogout: () => void
}

const MAX_MESSAGE_LENGTH = 4000

function initialsFor(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

function formatWhen(value?: string | null) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''

  const now = new Date()
  const sameDay =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear()

  return sameDay
    ? date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function MessagesPage({
  user,
  savedCount,
  initialConversationId,
  initialError,
  onNavigate,
  onLogout,
}: MessagesPageProps) {
  const inbox = useSyncExternalStore(subscribeToInbox, getChatInboxSnapshot)
  const { conversations } = inbox

  const [activeId, setActiveId] = useState<string | null>(initialConversationId ?? null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [profiles, setProfiles] = useState<Record<string, PublicProfile>>({})
  const [properties, setProperties] = useState<Property[]>([])
  const [isThreadLoading, setIsThreadLoading] = useState(false)
  const [error, setError] = useState(initialError ?? '')
  const [draft, setDraft] = useState('')
  const [isSending, setIsSending] = useState(false)

  const activeIdRef = useRef<string | null>(activeId)
  const profilesRef = useRef(profiles)
  const threadEndRef = useRef<HTMLDivElement | null>(null)
  const isMountedRef = useRef(true)

  const currentUserId = user ? String(user.id) : ''
  const activeConversation = conversations.find((item) => item.id === activeId) ?? null

  activeIdRef.current = activeId
  profilesRef.current = profiles

  const profileFor = useCallback(
    (id?: string | null) => (id ? profiles[id] : undefined),
    [profiles],
  )

  const nameFor = useCallback(
    (id?: string | null) => profileFor(id)?.displayName?.trim() || 'Rent Right member',
    [profileFor],
  )

  const titleFor = useCallback(
    (propertyId?: string | null) => {
      if (!propertyId) return ''
      return (
        properties.find((property) => String(property.id) === String(propertyId))?.title ??
        'Listing'
      )
    },
    [properties],
  )

  // Refresh the shared inbox when the page opens so a conversation created a
  // moment ago (from a listing or reservation) is in the list.
  useEffect(() => {
    isMountedRef.current = true
    void refreshInbox()

    listProperties()
      .then((list) => {
        if (isMountedRef.current) setProperties(list)
      })
      .catch(() => undefined)

    return () => {
      isMountedRef.current = false
      setActiveConversation(null)
    }
  }, [])

  useEffect(() => {
    if (activeId) return
    const first = conversations[0]?.id
    if (first) setActiveId(first)
  }, [activeId, conversations])

  // Any conversation the page shows is considered read.
  useEffect(() => {
    setActiveConversation(activeId)
  }, [activeId])

  const loadThread = useCallback(async (conversationId: string) => {
    setIsThreadLoading(true)
    try {
      const page = await listMessages(conversationId)
      if (!isMountedRef.current || activeIdRef.current !== conversationId) return
      setMessages(page.items)
      setError('')
      markConversationReadInStore(conversationId)
    } catch (requestError) {
      if (!isMountedRef.current) return
      setError(
        requestError instanceof ApiError
          ? requestError.message
          : 'Unable to load this conversation right now.',
      )
    } finally {
      if (isMountedRef.current) setIsThreadLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!activeId) {
      setMessages([])
      return
    }
    void loadThread(activeId)
  }, [activeId, loadThread])

  // Incoming frames arrive from the app-wide session, so the open thread still
  // updates live even though this page owns no socket.
  useEffect(
    () =>
      subscribeToMessages((incoming) => {
        if (incoming.conversationId !== activeIdRef.current) return
        setMessages((current) =>
          current.some((message) => message.id === incoming.id)
            ? current
            : [...current, incoming],
        )
      }),
    [],
  )

  // Peer names are fetched once per conversation, not on every new message.
  const missingPeerIds = useMemo(() => {
    const ids = new Set<string>()
    conversations.forEach((conversation) => {
      const id = String(conversation.peerId ?? '')
      if (id && !profilesRef.current[id]) ids.add(id)
    })
    return [...ids].sort()
  }, [conversations])

  useEffect(() => {
    if (missingPeerIds.length === 0) return
    let cancelled = false

    getProfiles(missingPeerIds)
      .then((list) => {
        if (cancelled) return
        setProfiles((current) => {
          const next = { ...current }
          list.forEach((profile) => {
            next[String(profile.id)] = profile
          })
          return next
        })
      })
      .catch(() => undefined)

    return () => {
      cancelled = true
    }
  }, [missingPeerIds])

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ block: 'end' })
  }, [messages, isThreadLoading])

  const orderedConversations = useMemo(
    () =>
      [...conversations].sort((a, b) =>
        String(b.lastMessageAt ?? '').localeCompare(String(a.lastMessageAt ?? '')),
      ),
    [conversations],
  )

  async function handleSend() {
    const body = draft.trim()
    if (!activeId || !body || isSending) return
    if (body.length > MAX_MESSAGE_LENGTH) {
      setError(`Messages can be at most ${MAX_MESSAGE_LENGTH} characters.`)
      return
    }

    setIsSending(true)
    setError('')
    try {
      const sent = await sendMessage(activeId, body)
      setMessages((current) =>
        current.some((message) => message.id === sent.id) ? current : [...current, sent],
      )
      recordSentMessage(sent)
      setDraft('')
    } catch (requestError) {
      setError(
        requestError instanceof ApiError
          ? requestError.message
          : 'Your message could not be sent. Please try again.',
      )
    } finally {
      setIsSending(false)
    }
  }

  const displayedError = error || inbox.error
  const activePeerName = activeConversation ? nameFor(activeConversation.peerId) : ''
  const connectionLabel =
    inbox.connection === 'open'
      ? '● Live'
      : inbox.connection === 'connecting'
        ? '○ Connecting'
        : '○ Reconnecting'

  return (
    <AppShell
      active="messages"
      user={user}
      savedCount={savedCount}
      onNavigate={onNavigate}
      onLogout={onLogout}
    >
      <section className="profile-content messages-content">
        <div className="profile-heading">
          <div>
            <p className="explore-eyebrow">MESSAGES</p>
            <h1>Talk to your host or guest</h1>
            <p className="explore-intro">
              Ask about a stay, agree on arrival details or answer a question — all inside the app.
            </p>
          </div>
        </div>

        {displayedError && (
          <p className="error-message" role="alert">
            {displayedError}
          </p>
        )}

        {inbox.isLoading ? (
          <p className="history-empty">Loading your conversations…</p>
        ) : orderedConversations.length === 0 ? (
          <div className="empty-state messages-empty">
            <span aria-hidden="true">✉</span>
            <h3>No conversations yet</h3>
            <p>
              Open a stay and choose “Message host” to ask a question, or wait for a guest to write
              to you about one of your listings.
            </p>
            <button
              className="host-button empty-state-action"
              type="button"
              onClick={() => onNavigate('explore')}
            >
              Browse stays
            </button>
          </div>
        ) : (
          <div className="messages-layout">
            <aside className="conversation-list" aria-label="Conversations">
              <div className="conversation-list-heading">
                <span>Conversations</span>
                <span className="conversation-count">{orderedConversations.length}</span>
              </div>
              <div className="conversation-items">
                {orderedConversations.map((conversation) => {
                  const name = nameFor(conversation.peerId)
                  const isActive = conversation.id === activeId
                  const propertyTitle = titleFor(conversation.propertyId)
                  return (
                    <button
                      className={isActive ? 'conversation-item active' : 'conversation-item'}
                      type="button"
                      key={conversation.id}
                      aria-current={isActive ? 'true' : undefined}
                      onClick={() => setActiveId(conversation.id)}
                    >
                      <span className="avatar conversation-avatar">{initialsFor(name)}</span>
                      <span className="conversation-copy">
                        <span className="conversation-top">
                          <strong>{name}</strong>
                          <small>{formatWhen(conversation.lastMessageAt)}</small>
                        </span>
                        {propertyTitle && (
                          <span className="conversation-context">{propertyTitle}</span>
                        )}
                        <span className="conversation-snippet">
                          {conversation.lastMessage || 'Start the conversation'}
                        </span>
                      </span>
                      {conversation.unreadCount > 0 && (
                        <span className="conversation-unread" aria-label="Unread messages">
                          {conversation.unreadCount > 9 ? '9+' : conversation.unreadCount}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </aside>

            <div className="conversation-panel">
              {!activeConversation ? (
                <div className="conversation-placeholder">
                  <span aria-hidden="true">✉</span>
                  <p>Select a conversation to see the messages.</p>
                </div>
              ) : (
                <>
                  <header className="conversation-header">
                    <span className="avatar conversation-avatar conversation-avatar-large">
                      {initialsFor(activePeerName)}
                    </span>
                    <div className="conversation-header-copy">
                      <strong>{activePeerName}</strong>
                      <span>
                        {titleFor(activeConversation.propertyId) ||
                          (activeConversation.peerId === currentUserId ? 'You' : 'Direct message')}
                      </span>
                    </div>
                    <span
                      className={
                        inbox.connection === 'open'
                          ? 'socket-status live'
                          : 'socket-status'
                      }
                      title={
                        inbox.connection === 'open'
                          ? 'Connected — new messages appear instantly'
                          : 'Reconnecting — messages still send'
                      }
                    >
                      {connectionLabel}
                    </span>
                  </header>

                  <div className="message-thread" role="log" aria-live="polite">
                    {isThreadLoading ? (
                      <p className="history-empty">Loading messages…</p>
                    ) : messages.length === 0 ? (
                      <div className="message-thread-empty">
                        <p>Say hello and ask about dates, the check-in time or the neighbourhood.</p>
                      </div>
                    ) : (
                      messages.map((message) => {
                        const isMine = String(message.senderId) === currentUserId
                        return (
                          <div
                            className={isMine ? 'message-row mine' : 'message-row'}
                            key={message.id}
                          >
                            <div className={isMine ? 'message-bubble mine' : 'message-bubble'}>
                              <p>{message.body}</p>
                              <span>{formatWhen(message.createdAt)}</span>
                            </div>
                          </div>
                        )
                      })
                    )}
                    <div ref={threadEndRef} />
                  </div>

                  <form
                    className="message-composer"
                    onSubmit={(event) => {
                      event.preventDefault()
                      void handleSend()
                    }}
                  >
                    <label className="sr-only" htmlFor="message-draft">
                      Write a message
                    </label>
                    <textarea
                      id="message-draft"
                      value={draft}
                      rows={2}
                      maxLength={MAX_MESSAGE_LENGTH}
                      placeholder="Write a message…"
                      onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && !event.shiftKey) {
                          event.preventDefault()
                          void handleSend()
                        }
                      }}
                    />
                    <button
                      className="host-button message-send"
                      type="submit"
                      disabled={isSending || !draft.trim()}
                    >
                      {isSending ? 'Sending…' : 'Send'}
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        )}
      </section>
    </AppShell>
  )
}

export default MessagesPage
