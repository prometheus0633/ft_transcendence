import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import AppShell, { type ShellSection } from '../components/AppShell'
import { ApiError } from '../api/client'
import { useLiveResource } from '../hooks/useLiveResource'
import { getLocale, translate, useI18n } from '../i18n'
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
  sendTyping,
  setActiveConversation,
  subscribeToInbox,
  subscribeToMessages,
  subscribeToReconnect,
} from '../services/chatInbox'
import { listProperties } from '../services/propertyService'
import '../App.css'
import Icon from '../components/Icon'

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
    ? date.toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString(getLocale(), { month: 'short', day: 'numeric' })
}

function formatTime(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit' })
}

function dayLabel(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const now = new Date()
  if (isSameDay(date, now)) return translate('messages.today')
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (isSameDay(date, yesterday)) return translate('messages.yesterday')
  return date.toLocaleDateString(getLocale(), {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })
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
  const { t } = useI18n()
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
    return (id ? profiles[id]?.displayName?.trim() : '') || t('messages.member')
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
                ? translate('messages.conversationUnavailable')
                : translate('messages.loadFailed'),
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
      setSendError(t('messages.tooLong', { count: MAX_MESSAGE_LENGTH }))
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
        requestError instanceof ApiError ? requestError.message : t('messages.sendFailed'),
      )
    } finally {
      setIsSending(false)
      draftRef.current?.focus()
    }
  }

  const displayedError = sendError || startError || inbox.error
  const activePeerName = activeConversation ? nameFor(activeConversation.peerId) : ''
  const activePropertyTitle = activeConversation ? titleFor(activeConversation.propertyId) : ''
  const isPeerOnline = (peerId: string | null | undefined) =>
    Boolean(peerId) && inbox.onlineUserIds.includes(String(peerId))
  const isPeerTyping = (conversationId: string) => inbox.typingConversationIds.includes(conversationId)
  const activePeerOnline = activeConversation ? isPeerOnline(activeConversation.peerId) : false
  const activePeerTyping = activeConversation ? isPeerTyping(activeConversation.id) : false
  const connectionLabel =
    inbox.connection === 'open'
      ? t('messages.live')
      : inbox.connection === 'connecting'
        ? t('messages.connecting')
        : t('messages.reconnecting')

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
            <p className="explore-eyebrow">{t('messages.eyebrow')}</p>
            <h1>{t('messages.title')}</h1>
            <p className="explore-intro">{t('messages.intro')}</p>
          </div>
        </div>

        {displayedError && (
          <p className="error-message messages-error" role="alert">
            {displayedError}
          </p>
        )}

        {inbox.isLoading ? (
          <p className="history-empty">{t('messages.loadingConversations')}</p>
        ) : orderedConversations.length === 0 ? (
          <div className="empty-state messages-empty">
            <span aria-hidden="true"><Icon name="chat" size={26} /></span>
            <h3>{t('messages.emptyTitle')}</h3>
            <p>{t('messages.emptyBody')}</p>
            <button
              className="host-button empty-state-action"
              type="button"
              onClick={() => onNavigate('explore')}
            >
              {t('common.browseStays')}
            </button>
          </div>
        ) : (
          <div className="messages-layout">
            <aside className="conversation-list" aria-label={t('messages.conversationsAria')}>
              <div className="conversation-list-heading">
                <span>{t('messages.conversations')}</span>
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
                      <span className="avatar conversation-avatar presence-host">
                        {initialsFor(name)}
                        {isPeerOnline(conversation.peerId) && (
                          <span className="presence-dot" aria-label={t('live.online')} />
                        )}
                      </span>
                      <span className="conversation-copy">
                        <span className="conversation-top">
                          <strong>{name}</strong>
                          <small>{formatWhen(conversation.lastMessageAt)}</small>
                        </span>
                        {propertyTitle && (
                          <span className="conversation-context">{propertyTitle}</span>
                        )}
                        <span className="conversation-snippet">
                          {isPeerTyping(conversation.id) ? (
                            <em className="typing-text">{t('live.typing')}</em>
                          ) : (
                            conversation.lastMessage || t('messages.startConversation')
                          )}
                        </span>
                      </span>
                      {conversation.unreadCount > 0 && (
                        <span className="conversation-unread" aria-label={t('messages.unreadAria')}>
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
                  <span aria-hidden="true"><Icon name="chat" size={30} /></span>
                  <p>
                    {conversationId
                      ? t('messages.pickAnother')
                      : t('messages.selectConversation')}
                  </p>
                </div>
              ) : (
                <>
                  <header className="conversation-header">
                    <span className="avatar conversation-avatar conversation-avatar-large presence-host">
                      {initialsFor(activePeerName)}
                      {activePeerOnline && <span className="presence-dot" aria-hidden="true" />}
                    </span>
                    <div className="conversation-header-copy">
                      <strong>{activePeerName}</strong>
                      <small className={activePeerOnline ? 'presence-label online' : 'presence-label'} aria-live="polite">
                        {activePeerTyping ? t('live.typing') : activePeerOnline ? t('live.online') : t('live.offline')}
                      </small>
                      {activePropertyTitle && activeConversation.propertyId ? (
                        <button
                          className="inline-button conversation-property-link"
                          type="button"
                          onClick={() => onOpenProperty(String(activeConversation.propertyId))}
                        >
                          {activePropertyTitle} {t('common.rangeArrow')}
                        </button>
                      ) : (
                        <span>
                          {activeConversation.propertyId
                            ? t('messages.aboutListing')
                            : t('messages.directMessage')}
                        </span>
                      )}
                    </div>
                    <span
                      className={inbox.connection === 'open' ? 'socket-status live' : 'socket-status'}
                      title={
                        inbox.connection === 'open'
                          ? t('messages.connectedTitle')
                          : t('messages.reconnectingTitle')
                      }
                    >
                      {connectionLabel}
                    </span>
                  </header>

                  <div className="message-thread" role="log" aria-live="polite">
                    {isThreadLoading ? (
                      <p className="history-empty">{t('messages.loadingMessages')}</p>
                    ) : thread.error ? (
                      <p className="history-empty">{thread.error}</p>
                    ) : messages.length === 0 ? (
                      <div className="message-thread-empty">
                        <p>{t('messages.sayHello')}</p>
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
                    {activePeerTyping && (
                      <div className="typing-indicator" aria-label={t('live.typingAria', { name: activePeerName })}>
                        <span /><span /><span />
                      </div>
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
                      {t('messages.writeAria')}
                    </label>
                    <textarea
                      id="message-draft"
                      ref={draftRef}
                      value={draft}
                      rows={2}
                      maxLength={MAX_MESSAGE_LENGTH}
                      placeholder={t('messages.placeholder')}
                      disabled={Boolean(thread.error) && !isThreadLoading}
                      onChange={(event) => {
                        setDraft(event.target.value)
                        if (activeConversation && event.target.value.trim()) sendTyping(activeConversation.id)
                      }}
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
                      {isSending ? t('messages.sending') : t('messages.send')}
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
