import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import AppShell, { type ShellSection } from '../components/AppShell'
import { ApiError } from '../api/client'
import { useLiveResource } from '../hooks/useLiveResource'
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
  recordSentMessage,
  refreshInbox,
  setActiveConversation,
  subscribeToInbox,
  subscribeToMessages,
  subscribeToReconnect,
} from '../services/chatInbox'
import { listProperties } from '../services/propertyService'
import '../App.css'

type MessagesPageProps = {
  user: AuthUser | null
  savedCount: number
  /** Conversation from the URL; null opens the most recent one. */
  conversationId: string | null
  startError?: string
  onSelectConversation: (conversationId: string) => void
  onOpenProperty: (propertyId: string) => void
  onNavigate: (section: ShellSection) => void
  onLogout: () => void
}

type Thread = {
  conversationId: string | null
  messages: ChatMessage[]
  error: string
}

const MAX_MESSAGE_LENGTH = 4000
const emptyThread: Thread = { conversationId: null, messages: [], error: '' }

function initialsFor(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

function isSameDay(a: Date, b: Date) {
  return (
    a.getDate() === b.getDate() &&
    a.getMonth() === b.getMonth() &&
    a.getFullYear() === b.getFullYear()
  )
}

function formatWhen(value?: string | null) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''

  return isSameDay(date, new Date())
    ? date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function formatTime(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

function dayLabel(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const now = new Date()
  if (isSameDay(date, now)) return 'Today'
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (isSameDay(date, yesterday)) return 'Yesterday'
  return date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
}

function appendMessage(messages: ChatMessage[], message: ChatMessage) {
  return messages.some((item) => item.id === message.id) ? messages : [...messages, message]
}

function MessagesPage({
  user,
  savedCount,
  conversationId,
  startError,
  onSelectConversation,
  onOpenProperty,
  onNavigate,
  onLogout,
}: MessagesPageProps) {
  const inbox = useSyncExternalStore(subscribeToInbox, getChatInboxSnapshot)
  const { conversations } = inbox
  const propertiesResource = useLiveResource(() => listProperties())

  const [thread, setThread] = useState<Thread>(emptyThread)
  // null marks an id that was looked up and has no public profile.
  const [profiles, setProfiles] = useState<Record<string, PublicProfile | null>>({})
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [sendError, setSendError] = useState('')
  const [isSending, setIsSending] = useState(false)
  const threadEndRef = useRef<HTMLDivElement | null>(null)
  const draftRef = useRef<HTMLTextAreaElement | null>(null)

  const currentUserId = user ? String(user.id) : ''

  const orderedConversations = useMemo(
    () =>
      [...conversations].sort((a, b) =>
        String(b.lastMessageAt ?? '').localeCompare(String(a.lastMessageAt ?? '')),
      ),
    [conversations],
  )

  const activeId = conversationId ?? orderedConversations[0]?.id ?? null
  const activeConversation = conversations.find((item) => item.id === activeId) ?? null
  const isThreadLoading = activeId !== null && thread.conversationId !== activeId
  const messages = thread.conversationId === activeId ? thread.messages : []
  const draft = activeId ? (drafts[activeId] ?? '') : ''

  function nameFor(id?: string | null) {
    return (id ? profiles[id]?.displayName?.trim() : '') || 'Rent Right member'
  }

  function titleFor(propertyId?: string | null) {
    if (!propertyId) return ''
    return (
      propertiesResource.data?.find((property) => String(property.id) === String(propertyId))
        ?.title ?? ''
    )
  }

  // Refresh the shared inbox when the page opens so a conversation created a
  // moment ago (from a listing or reservation) is in the list.
  useEffect(() => {
    void refreshInbox()
    return () => setActiveConversation(null)
  }, [])

  // Load the open thread; the conversation on screen counts as read.
  useEffect(() => {
    setActiveConversation(activeId)
    if (!activeId) return

    let isCurrent = true
    const loadThread = () =>
      listMessages(activeId)
        .then((page) => {
          if (isCurrent) setThread({ conversationId: activeId, messages: page.items, error: '' })
        })
        .catch((requestError) => {
          if (!isCurrent) return
          setThread({
            conversationId: activeId,
            messages: [],
            error:
              requestError instanceof ApiError && requestError.status === 404
                ? 'This conversation is not available.'
                : 'Unable to load this conversation right now.',
          })
        })

    void loadThread()
    // Frames sent while the socket was down are lost; reload after a reconnect.
    const unsubscribe = subscribeToReconnect(() => void loadThread())

    return () => {
      isCurrent = false
      unsubscribe()
    }
  }, [activeId])

  // Incoming frames arrive from the app-wide session, so the open thread still
  // updates live even though this page owns no socket.
  useEffect(
    () =>
      subscribeToMessages((incoming) => {
        setThread((current) =>
          current.conversationId === incoming.conversationId
            ? { ...current, messages: appendMessage(current.messages, incoming) }
            : current,
        )
      }),
    [],
  )

  // Peer names are fetched once per person, not on every new message.
  const missingPeerKey = useMemo(() => {
    const ids = new Set<string>()
    conversations.forEach((conversation) => {
      const id = String(conversation.peerId ?? '')
      if (id && !(id in profiles)) ids.add(id)
    })
    return [...ids].sort().join(',')
  }, [conversations, profiles])

  useEffect(() => {
    if (!missingPeerKey) return
    const ids = missingPeerKey.split(',')
    let isCurrent = true

    getProfiles(ids)
      .then((list) => {
        if (!isCurrent) return
        setProfiles((current) => {
          const next = { ...current }
          ids.forEach((id) => {
            next[id] = null
          })
          list.forEach((profile) => {
            next[String(profile.id)] = profile
          })
          return next
        })
      })
      .catch(() => undefined)

    return () => {
      isCurrent = false
    }
  }, [missingPeerKey])

  const lastMessageId = messages[messages.length - 1]?.id
  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ block: 'end' })
  }, [lastMessageId, isThreadLoading, activeId])

  function setDraft(value: string) {
    if (!activeId) return
    setDrafts((current) => ({ ...current, [activeId]: value }))
  }

  async function handleSend() {
    const body = draft.trim()
    const targetId = activeId
    if (!targetId || !body || isSending) return
    if (body.length > MAX_MESSAGE_LENGTH) {
      setSendError(`Messages can be at most ${MAX_MESSAGE_LENGTH} characters.`)
      return
    }

    setIsSending(true)
    setSendError('')
    try {
      const sent = await sendMessage(targetId, body)
      setThread((current) =>
        current.conversationId === targetId
          ? { ...current, messages: appendMessage(current.messages, sent) }
          : current,
      )
      recordSentMessage(sent)
      setDrafts((current) => ({ ...current, [targetId]: '' }))
    } catch (requestError) {
      setSendError(
        requestError instanceof ApiError
          ? requestError.message
          : 'Your message could not be sent. Please try again.',
      )
    } finally {
      setIsSending(false)
      draftRef.current?.focus()
    }
  }

  const displayedError = sendError || startError || inbox.error
  const activePeerName = activeConversation ? nameFor(activeConversation.peerId) : ''
  const activePropertyTitle = activeConversation ? titleFor(activeConversation.propertyId) : ''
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
          <p className="error-message messages-error" role="alert">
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
                      onClick={() => {
                        setSendError('')
                        onSelectConversation(conversation.id)
                      }}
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
                  <p>
                    {conversationId
                      ? 'This conversation is not available. Pick another one from the list.'
                      : 'Select a conversation to see the messages.'}
                  </p>
                </div>
              ) : (
                <>
                  <header className="conversation-header">
                    <span className="avatar conversation-avatar conversation-avatar-large">
                      {initialsFor(activePeerName)}
                    </span>
                    <div className="conversation-header-copy">
                      <strong>{activePeerName}</strong>
                      {activePropertyTitle && activeConversation.propertyId ? (
                        <button
                          className="inline-button conversation-property-link"
                          type="button"
                          onClick={() => onOpenProperty(String(activeConversation.propertyId))}
                        >
                          {activePropertyTitle} →
                        </button>
                      ) : (
                        <span>{activeConversation.propertyId ? 'About a listing' : 'Direct message'}</span>
                      )}
                    </div>
                    <span
                      className={inbox.connection === 'open' ? 'socket-status live' : 'socket-status'}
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
                    ) : thread.error ? (
                      <p className="history-empty">{thread.error}</p>
                    ) : messages.length === 0 ? (
                      <div className="message-thread-empty">
                        <p>Say hello and ask about dates, the check-in time or the neighbourhood.</p>
                      </div>
                    ) : (
                      messages.map((message, index) => {
                        const isMine = String(message.senderId) === currentUserId
                        const previous = messages[index - 1]
                        const startsDay =
                          !previous ||
                          !isSameDay(new Date(previous.createdAt), new Date(message.createdAt))
                        return (
                          <Fragment key={message.id}>
                            {startsDay && (
                              <div className="message-day" role="separator">
                                <span>{dayLabel(message.createdAt)}</span>
                              </div>
                            )}
                            <div className={isMine ? 'message-row mine' : 'message-row'}>
                              <div className={isMine ? 'message-bubble mine' : 'message-bubble'}>
                                <p>{message.body}</p>
                                <span>{formatTime(message.createdAt)}</span>
                              </div>
                            </div>
                          </Fragment>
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
                      ref={draftRef}
                      value={draft}
                      rows={2}
                      maxLength={MAX_MESSAGE_LENGTH}
                      placeholder="Write a message… (Enter to send, Shift+Enter for a new line)"
                      disabled={Boolean(thread.error) && !isThreadLoading}
                      onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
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
