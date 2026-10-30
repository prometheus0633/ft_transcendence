package com.booking.chat.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "chat_conversations")
public class Conversation {
    @Id
    private UUID id;
    @Column(name = "participant_one", nullable = false)
    private UUID participantOne;
    @Column(name = "participant_two", nullable = false)
    private UUID participantTwo;
    @Column(name = "property_id")
    private UUID propertyId;
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected Conversation() {}

    public Conversation(UUID one, UUID two, UUID propertyId) {
        this.id = UUID.randomUUID();
        this.participantOne = one;
        this.participantTwo = two;
        this.propertyId = propertyId;
        this.createdAt = Instant.now();
    }
    public UUID getId() { return id; }
    public UUID getParticipantOne() { return participantOne; }
    public UUID getParticipantTwo() { return participantTwo; }
    public UUID getPropertyId() { return propertyId; }
    public Instant getCreatedAt() { return createdAt; }

    public boolean hasParticipant(UUID userId) {
        return userId != null && (userId.equals(participantOne) || userId.equals(participantTwo));
    }
}
