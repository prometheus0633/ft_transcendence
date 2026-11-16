package com.booking.chat.notification;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "notifications")
public class Notification {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(nullable = false, length = 60)
    private String type;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String data;

    @Column(name = "group_key", length = 120)
    private String groupKey;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "read_at")
    private Instant readAt;

    protected Notification() {
    }

    public Notification(UUID userId, String type, String data, String groupKey) {
        this.userId = userId;
        this.type = type;
        this.data = data;
        this.groupKey = groupKey;
        this.createdAt = Instant.now();
    }

    /** A newer event of the same group replaces the content and bumps it to the top. */
    public void refresh(String data) {
        this.data = data;
        this.createdAt = Instant.now();
    }

    public void markRead() {
        if (readAt == null) readAt = Instant.now();
    }

    public UUID getId() { return id; }
    public UUID getUserId() { return userId; }
    public String getType() { return type; }
    public String getData() { return data; }
    public String getGroupKey() { return groupKey; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getReadAt() { return readAt; }
}
