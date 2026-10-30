package com.booking.chat.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "chat_messages")
public class ChatMessage {
    @Id
    private UUID id;
    @Column(name = "conversation_id", nullable = false)
    private UUID conversationId;
    @Column(name = "sender_id", nullable = false)
    private UUID senderId;
    @Column(nullable = false, length = 4000)
    private String body;
    @Column(name = "client_message_id", length = 100)
    private String clientMessageId;
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected ChatMessage() {}
    public ChatMessage(UUID conversationId, UUID senderId, String body, String clientMessageId) {
        this.id = UUID.randomUUID();
        this.conversationId = conversationId;
        this.senderId = senderId;
        this.body = body;
        this.clientMessageId = clientMessageId;
        this.createdAt = Instant.now();
    }
    public UUID getId() { return id; }
    public UUID getConversationId() { return conversationId; }
    public UUID getSenderId() { return senderId; }
    public String getBody() { return body; }
    public String getClientMessageId() { return clientMessageId; }
    public Instant getCreatedAt() { return createdAt; }
}
