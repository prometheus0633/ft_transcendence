package com.micro_service.property.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * A date range sold to a guest. Blocks are owned by the booking service and are
 * never merged into or removed by host availability edits.
 */
@Entity
@Table(name = "property_booking_blocks")
public class PropertyBookingBlock {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "property_id", nullable = false)
    private Property property;

    @Column(name = "booking_id", nullable = false)
    private UUID bookingId;

    @Column(name = "available_from", nullable = false)
    private LocalDate availableFrom;

    @Column(name = "available_to", nullable = false)
    private LocalDate availableTo;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected PropertyBookingBlock() {
    }

    public PropertyBookingBlock(Property property, UUID bookingId,
                                LocalDate availableFrom, LocalDate availableTo) {
        this.property = property;
        this.bookingId = bookingId;
        this.availableFrom = availableFrom;
        this.availableTo = availableTo;
    }

    @jakarta.persistence.PrePersist
    void onCreate() {
        createdAt = Instant.now();
    }

    public UUID getId() { return id; }
    public UUID getBookingId() { return bookingId; }
    public LocalDate getAvailableFrom() { return availableFrom; }
    public LocalDate getAvailableTo() { return availableTo; }
}
