package com.booking.chat.websocket;

import com.booking.chat.entity.ChatMessage;
import com.booking.chat.entity.Conversation;
import com.booking.chat.security.AuthenticatedUser;
import com.booking.chat.service.ChatService;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.socket.*;
import org.springframework.web.socket.handler.TextWebSocketHandler;

@Component
public class ChatWebSocketHandler extends TextWebSocketHandler {
    private static final Logger log = LoggerFactory.getLogger(ChatWebSocketHandler.class);
    private final ChatService chat;
    private final ObjectMapper mapper;
    private final Map<UUID, Set<WebSocketSession>> userSessions = new ConcurrentHashMap<>();

    public ChatWebSocketHandler(ChatService chat, ObjectMapper mapper) {
        this.chat = chat;
        this.mapper = mapper;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        AuthenticatedUser user = getUser(session);
        if (user != null) {
            userSessions.computeIfAbsent(user.id(), k -> ConcurrentHashMap.newKeySet()).add(session);
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        AuthenticatedUser user = getUser(session);
        if (user != null) {
            Set<WebSocketSession> set = userSessions.get(user.id());
            if (set != null) {
                set.remove(session);
                if (set.isEmpty()) {
                    userSessions.remove(user.id());
                }
            }
        }
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage text) throws Exception {
        AuthenticatedUser user = getUser(session);
        if (user == null) {
            session.close(CloseStatus.NOT_ACCEPTABLE);
            return;
        }

        JsonNode data;
        try {
            data = mapper.readTree(text.getPayload());
        } catch (JsonProcessingException ex) {
            sendError(session, null, "invalid_payload", "Message payload must be valid JSON");
            return;
        }
        if (!"message".equals(data.path("type").asText())) return;

        String clientId = data.hasNonNull("clientMessageId") ? data.get("clientMessageId").asText() : null;

        UUID conversationId;
        try {
            conversationId = UUID.fromString(data.path("conversationId").asText());
        } catch (IllegalArgumentException e) {
            log.warn("Invalid conversationId received via WebSocket: {}", data.path("conversationId").asText());
            sendError(session, clientId, "invalid_conversation", "conversationId must be a UUID");
            return;
        }

        Conversation conversation;
        try {
            conversation = chat.getConversation(conversationId);
        } catch (ResponseStatusException ex) {
            sendError(session, clientId, "conversation_not_found", "Conversation not found");
            return;
        }

        if (!conversation.hasParticipant(user.id())) {
            log.warn("User {} attempted to send message to unparticipated conversation {}", user.id(), conversationId);
            sendError(session, clientId, "not_a_participant", "You are not a participant in this conversation");
            return;
        }

        ChatMessage message;
        try {
            message = chat.saveMessage(conversationId, user.id(), data.path("body").asText(), clientId);
        } catch (ResponseStatusException ex) {
            sendError(session, clientId, "invalid_message",
                    ex.getReason() != null ? ex.getReason() : "Message rejected");
            return;
        }

        String payload = mapper.writeValueAsString(Map.of(
                "type", "message",
                "conversationId", conversationId,
                "message", chat.message(message)
        ));

        // Route exclusively to conversation participants
        sendToUser(conversation.getParticipantOne(), payload);
        sendToUser(conversation.getParticipantTwo(), payload);

        if (clientId != null && session.isOpen()) {
            synchronized (session) {
                session.sendMessage(new TextMessage(mapper.writeValueAsString(
                        Map.of("type", "ack", "clientMessageId", clientId))));
            }
        }
    }

    private void sendError(WebSocketSession session, String clientMessageId, String code, String message) {
        if (session == null || !session.isOpen()) return;
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("type", "error");
        payload.put("code", code);
        payload.put("message", message);
        if (clientMessageId != null) payload.put("clientMessageId", clientMessageId);
        try {
            synchronized (session) {
                session.sendMessage(new TextMessage(mapper.writeValueAsString(payload)));
            }
        } catch (Exception ex) {
            log.warn("Failed to send WebSocket error to session {}: {}", session.getId(), ex.getMessage());
        }
    }

    private void sendToUser(UUID userId, String payload) {
        if (userId == null) return;
        Set<WebSocketSession> openSessions = userSessions.get(userId);
        if (openSessions != null) {
            for (WebSocketSession open : openSessions) {
                if (open.isOpen()) {
                    try {
                        synchronized (open) {
                            open.sendMessage(new TextMessage(payload));
                        }
                    } catch (Exception ex) {
                        log.warn("Failed to send WebSocket message to user {}: {}", userId, ex.getMessage());
                    }
                }
            }
        }
    }

    private AuthenticatedUser getUser(WebSocketSession session) {
        return (AuthenticatedUser) session.getAttributes().get("user");
    }

    public Map<UUID, Set<WebSocketSession>> getUserSessions() {
        return userSessions;
    }
}
