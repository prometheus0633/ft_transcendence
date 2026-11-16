package com.booking.chat.websocket;

import com.booking.chat.entity.ChatMessage;
import com.booking.chat.entity.Conversation;
import com.booking.chat.security.AuthenticatedUser;
import com.booking.chat.service.ChatService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.*;
import org.springframework.web.socket.handler.TextWebSocketHandler;

/**
 * The app-wide real-time channel. One socket per browser tab carries:
 * <ul>
 *   <li>{@code message} - chat messages (persisted, acked with {@code ack});</li>
 *   <li>{@code typing} - ephemeral "is typing" relayed to the other participant;</li>
 *   <li>{@code presence} / {@code presence-snapshot} - online status of chat peers;</li>
 *   <li>{@code event} - domain events pushed by other services (bookings, listings);</li>
 *   <li>{@code ping} / {@code pong} - client heartbeat to detect dead connections.</li>
 * </ul>
 * A user may have several sessions (tabs, devices); they count as online while
 * at least one is open.
 */
@Component
public class ChatWebSocketHandler extends TextWebSocketHandler {
    private static final Logger log = LoggerFactory.getLogger(ChatWebSocketHandler.class);
    private static final long TYPING_MIN_GAP_MS = 1000;

    private final ChatService chat;
    private final ObjectMapper mapper;
    private final Map<UUID, Set<WebSocketSession>> userSessions = new ConcurrentHashMap<>();
    private final Map<String, Long> lastTyping = new ConcurrentHashMap<>();

    private com.booking.chat.notification.NotificationService notifications;

    public ChatWebSocketHandler(ChatService chat, ObjectMapper mapper) {
        this.chat = chat;
        this.mapper = mapper;
    }

    /** Optional (unit tests run without it); lazy because it pushes through this hub. */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setNotifications(@org.springframework.context.annotation.Lazy
                                 com.booking.chat.notification.NotificationService notifications) {
        this.notifications = notifications;
    }

    /** Sends one JSON frame to every open session of a user. */
    public void pushToUser(UUID userId, Map<String, ?> frame) {
        sendToUser(userId, json(frame));
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        AuthenticatedUser user = getUser(session);
        if (user == null) return;
        Set<WebSocketSession> sessions = userSessions.computeIfAbsent(user.id(), k -> ConcurrentHashMap.newKeySet());
        boolean cameOnline;
        synchronized (sessions) {
            cameOnline = sessions.isEmpty();
            sessions.add(session);
        }
        log.info("ws_connected userId={} sessions={}", user.id(), sessions.size());
        Set<UUID> peers = peersOf(user.id());
        // Tell the new tab which of its peers are online right now.
        List<UUID> onlinePeers = peers.stream().filter(this::isOnline).toList();
        if (!onlinePeers.isEmpty()) {
            sendTo(session, Map.of("type", "presence-snapshot", "online", onlinePeers));
        }
        if (cameOnline) {
            broadcastPresence(user.id(), true, peers);
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        AuthenticatedUser user = getUser(session);
        if (user == null) return;
        Set<WebSocketSession> sessions = userSessions.get(user.id());
        if (sessions == null) return;
        boolean wentOffline;
        synchronized (sessions) {
            sessions.remove(session);
            wentOffline = sessions.isEmpty();
            if (wentOffline) userSessions.remove(user.id(), sessions);
        }
        log.info("ws_disconnected userId={} code={} offline={}", user.id(), status.getCode(), wentOffline);
        if (wentOffline) {
            lastTyping.keySet().removeIf(key -> key.startsWith(user.id() + ":"));
            broadcastPresence(user.id(), false, peersOf(user.id()));
        }
    }

    @Override
    public void handleTransportError(WebSocketSession session, Throwable exception) throws Exception {
        log.debug("ws_transport_error sessionId={}: {}", session.getId(), exception.getMessage());
        if (session.isOpen()) session.close(CloseStatus.SERVER_ERROR);
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage text) throws Exception {
        JsonNode data;
        try {
            data = mapper.readTree(text.getPayload());
        } catch (Exception malformed) {
            return; // ignore garbage frames instead of dropping the connection
        }
        String type = data.path("type").asText();

        AuthenticatedUser user = getUser(session);
        if (user == null) {
            session.close(CloseStatus.NOT_ACCEPTABLE);
            return;
        }

        switch (type) {
            case "ping" -> sendTo(session, Map.of("type", "pong"));
            case "typing" -> relayTyping(user, data);
            case "message" -> handleChatMessage(session, user, data);
            default -> { /* unknown frame types are ignored */ }
        }
    }

    private void handleChatMessage(WebSocketSession session, AuthenticatedUser user, JsonNode data) throws Exception {
        UUID conversationId = parseUuid(data.path("conversationId").asText());
        if (conversationId == null) {
            log.warn("Invalid conversationId received via WebSocket: {}", data.path("conversationId").asText());
            return;
        }

        Conversation conversation = chat.getConversation(conversationId);
        if (!conversation.hasParticipant(user.id())) {
            log.warn("User {} attempted to send message to unparticipated conversation {}", user.id(), conversationId);
            return;
        }

        String clientId = data.hasNonNull("clientMessageId") ? data.get("clientMessageId").asText() : null;
        ChatMessage message = chat.saveMessage(conversationId, user.id(), data.path("body").asText(), clientId);

        broadcast(message, conversation);

        if (clientId != null && session.isOpen()) {
            synchronized (session) {
                session.sendMessage(new TextMessage(mapper.writeValueAsString(
                        Map.of("type", "ack", "clientMessageId", clientId))));
            }
        }
    }

    /** "is typing" is never stored; it goes to the other participant, throttled per conversation. */
    private void relayTyping(AuthenticatedUser user, JsonNode data) {
        UUID conversationId = parseUuid(data.path("conversationId").asText());
        if (conversationId == null) return;
        String key = user.id() + ":" + conversationId;
        long now = System.currentTimeMillis();
        Long previous = lastTyping.get(key);
        if (previous != null && now - previous < TYPING_MIN_GAP_MS) return;
        lastTyping.put(key, now);

        Conversation conversation;
        try {
            conversation = chat.getConversation(conversationId);
        } catch (Exception notFound) {
            return;
        }
        if (!conversation.hasParticipant(user.id())) return;
        UUID other = user.id().equals(conversation.getParticipantOne())
                ? conversation.getParticipantTwo() : conversation.getParticipantOne();
        sendToUser(other, json(Map.of("type", "typing", "conversationId", conversationId, "userId", user.id())));
    }

    /**
     * Pushes a saved message to both participants. Used by the WebSocket handler
     * and by the REST send endpoint so a message reaches the other side even when
     * one of them is not connected through this instance.
     */
    public void broadcast(ChatMessage message, Conversation conversation) {
        if (message == null || conversation == null) return;
        try {
            String payload = mapper.writeValueAsString(Map.of(
                    "type", "message",
                    "conversationId", conversation.getId(),
                    "message", chat.message(message)
            ));
            sendToUser(conversation.getParticipantOne(), payload);
            sendToUser(conversation.getParticipantTwo(), payload);
        } catch (Exception ex) {
            log.warn("Failed to broadcast message {}: {}", message.getId(), ex.getMessage());
        }
        notifyRecipient(message, conversation);
    }

    /** One unread "new messages" notification per conversation, refreshed on each message. */
    private void notifyRecipient(ChatMessage message, Conversation conversation) {
        if (notifications == null) return;
        UUID recipient = message.getSenderId().equals(conversation.getParticipantOne())
                ? conversation.getParticipantTwo() : conversation.getParticipantOne();
        String body = message.getBody() == null ? "" : message.getBody();
        Map<String, Object> data = new java.util.LinkedHashMap<>();
        data.put("conversationId", conversation.getId());
        data.put("senderId", message.getSenderId());
        data.put("snippet", body.length() > 80 ? body.substring(0, 80) + "…" : body);
        try {
            notifications.notify("message.created", data, List.of(recipient), List.of(),
                    "conversation:" + conversation.getId());
        } catch (Exception ex) {
            log.warn("Failed to store message notification: {}", ex.getMessage());
        }
    }

    /**
     * Fans a domain event out to the targeted users, to every user holding one
     * of the roles, or to everyone connected. Returns the number of sockets reached.
     */
    public int pushEvent(String event, Object data, Collection<UUID> userIds, Collection<String> roles, boolean everyone) {
        Map<String, Object> frame = new java.util.HashMap<>();
        frame.put("type", "event");
        frame.put("event", event);
        frame.put("data", data == null ? Map.of() : data);
        String payload = json(frame);
        if (payload == null) return 0;

        Set<String> wantedRoles = roles == null ? Set.of()
                : roles.stream().map(String::toUpperCase).collect(java.util.stream.Collectors.toSet());
        int reached = 0;
        for (Map.Entry<UUID, Set<WebSocketSession>> entry : userSessions.entrySet()) {
            boolean targeted = everyone || (userIds != null && userIds.contains(entry.getKey()));
            for (WebSocketSession open : entry.getValue()) {
                AuthenticatedUser owner = getUser(open);
                boolean byRole = owner != null && owner.role() != null && wantedRoles.contains(owner.role().toUpperCase());
                if ((targeted || byRole) && send(open, payload)) reached++;
            }
        }
        return reached;
    }

    public boolean isOnline(UUID userId) {
        Set<WebSocketSession> sessions = userSessions.get(userId);
        return sessions != null && !sessions.isEmpty();
    }

    private void broadcastPresence(UUID userId, boolean online, Set<UUID> peers) {
        if (peers.isEmpty()) return;
        String payload = json(Map.of("type", "presence", "userId", userId, "online", online));
        for (UUID peer : peers) sendToUser(peer, payload);
    }

    private Set<UUID> peersOf(UUID userId) {
        try {
            Set<UUID> peers = chat.peersOf(userId);
            return peers == null ? Set.of() : peers;
        } catch (Exception ex) {
            log.warn("Could not load chat peers of {}: {}", userId, ex.getMessage());
            return Set.of();
        }
    }

    private void sendToUser(UUID userId, String payload) {
        if (userId == null || payload == null) return;
        Set<WebSocketSession> openSessions = userSessions.get(userId);
        if (openSessions == null) return;
        for (WebSocketSession open : openSessions) send(open, payload);
    }

    private void sendTo(WebSocketSession session, Map<String, ?> frame) {
        String payload = json(frame);
        if (payload != null) send(session, payload);
    }

    private boolean send(WebSocketSession session, String payload) {
        if (!session.isOpen()) return false;
        try {
            synchronized (session) {
                session.sendMessage(new TextMessage(payload));
            }
            return true;
        } catch (Exception ex) {
            log.warn("Failed to send WebSocket frame to session {}: {}", session.getId(), ex.getMessage());
            return false;
        }
    }

    private String json(Object value) {
        try {
            return mapper.writeValueAsString(value);
        } catch (Exception ex) {
            log.warn("Could not serialise WebSocket frame: {}", ex.getMessage());
            return null;
        }
    }

    private static UUID parseUuid(String value) {
        try {
            return UUID.fromString(value);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private AuthenticatedUser getUser(WebSocketSession session) {
        return (AuthenticatedUser) session.getAttributes().get("user");
    }

    public Map<UUID, Set<WebSocketSession>> getUserSessions() {
        return userSessions;
    }
}
