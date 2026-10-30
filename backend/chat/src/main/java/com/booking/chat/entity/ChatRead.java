package com.booking.chat.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.io.Serializable;
import java.util.UUID;

@Entity
@Table(name = "chat_reads")
public class ChatRead {
    @EmbeddedId
    private ChatReadId id;
    @Column(name = "read_at", nullable = false)
    private Instant readAt;
    protected ChatRead() {}
    public ChatRead(UUID conversationId, UUID userId) {
        this.id = new ChatReadId(conversationId, userId);
        this.readAt = Instant.now();
    }
    public Instant getReadAt() { return readAt; }
    public void touch() { readAt = Instant.now(); }

    @Embeddable
    public record ChatReadId(UUID conversationId, UUID userId) implements Serializable {}
}
