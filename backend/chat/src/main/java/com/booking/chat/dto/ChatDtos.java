package com.booking.chat.dto;

import java.time.Instant;
import java.util.UUID;

public final class ChatDtos {
    private ChatDtos() {}
    public record Message(UUID id, UUID conversationId, UUID senderId, String body, Instant createdAt,
                          String clientMessageId) {}
    public record Conversation(UUID id, UUID propertyId, String peerName, String peerAvatarUrl,
                               String lastMessage, Instant lastMessageAt, long unreadCount) {}
    public record Page<T>(java.util.List<T> items, long total, int page, int pageSize) {}
    public record WsTicket(String ticket, long expiresIn) {}
    public record CreateConversation(UUID participantId, String displayName, UUID propertyId) {
        public CreateConversation(UUID participantId, UUID propertyId) {
            this(participantId, null, propertyId);
        }
    }
}
