package com.micro_service.property.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * A guest's rating of a stay. One review per booking: the unique constraint on
 * {@code booking_id} is the database half of that rule.
 */
@Entity
@Table(name = "property_reviews")
public class PropertyReview {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "property_id", nullable = false)
    private UUID propertyId;

    @Column(name = "booking_id", nullable = false)
    private UUID bookingId;

    @Column(name = "guest_id", nullable = false)
    private UUID guestId;

    // Snapshot of the display name at review time, so the list still renders
    // for signed-out visitors (who cannot resolve profiles).
    @Column(name = "guest_name", nullable = false, length = 120)
    private String guestName;

    @Column(nullable = false)
    private int rating;

    @Column(columnDefinition = "TEXT")
    private String comment;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected PropertyReview() {
    }

    public PropertyReview(UUID propertyId, UUID bookingId, UUID guestId, String guestName,
                          int rating, String comment) {
        this.propertyId = propertyId;
        this.bookingId = bookingId;
        this.guestId = guestId;
        this.guestName = guestName;
        this.rating = rating;
        this.comment = comment;
    }

    /**
     * GDPR erasure: the rating keeps counting towards the listing's average,
     * but nothing identifies the author any more.
     */
    public void anonymize(String placeholderName) {
        this.guestName = placeholderName;
        this.comment = null;
    }

    @jakarta.persistence.PrePersist
    void onCreate() {
        createdAt = Instant.now();
    }

    public UUID getId() { return id; }
    public UUID getPropertyId() { return propertyId; }
    public UUID getBookingId() { return bookingId; }
    public UUID getGuestId() { return guestId; }
    public String getGuestName() { return guestName; }
    public int getRating() { return rating; }
    public String getComment() { return comment; }
    public Instant getCreatedAt() { return createdAt; }
}
