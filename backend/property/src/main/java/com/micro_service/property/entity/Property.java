package com.micro_service.property.entity;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.UUID;

@Entity
@Table(name = "properties")
public class Property {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "owner_id", nullable = false)
    private UUID ownerId;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(nullable = false, length = 200)
    private String address;

    @Column(name = "price_per_night", nullable = false, precision = 12, scale = 2)
    private BigDecimal pricePerNight;

    @Column(name = "max_guests", nullable = false)
    private int maxGuests;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private PropertyStatus status = PropertyStatus.DRAFT;

    /** Why an admin declined or took down the listing; shown to the host. */
    @Column(name = "moderation_note", length = 500)
    private String moderationNote;

    @Column(name = "moderated_at")
    private Instant moderatedAt;

    @Column(name = "moderated_by")
    private UUID moderatedBy;

    @Column(name = "submitted_at")
    private Instant submittedAt;

    @OneToMany(mappedBy = "property", cascade = CascadeType.ALL, orphanRemoval = true,
            fetch = FetchType.LAZY)
    @jakarta.persistence.OrderBy("displayOrder ASC")
    private final Set<PropertyImage> images = new LinkedHashSet<>();

    @OneToMany(mappedBy = "property", cascade = CascadeType.ALL, orphanRemoval = true,
            fetch = FetchType.LAZY)
    private final Set<PropertyAvailability> availability = new LinkedHashSet<>();

    @OneToMany(mappedBy = "property", cascade = CascadeType.ALL, orphanRemoval = true,
            fetch = FetchType.LAZY)
    private final Set<PropertyBookingBlock> bookingBlocks = new LinkedHashSet<>();

    // Kept in step with property_reviews on every new review, so listing lists
    // can show a score without touching the reviews table.
    @Column(name = "rating_average", precision = 3, scale = 2)
    private BigDecimal ratingAverage;

    @Column(name = "review_count", nullable = false)
    private int reviewCount;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @jakarta.persistence.Version
    @Column(nullable = false)
    private long version;

    protected Property() {
    }

    public Property(UUID ownerId, String title, String description, String address,
                    BigDecimal pricePerNight, int maxGuests) {
        this.ownerId = ownerId;
        this.title = title;
        this.description = description;
        this.address = address;
        this.pricePerNight = pricePerNight;
        this.maxGuests = maxGuests;
    }

    @jakarta.persistence.PrePersist
    void onCreate() {
        Instant now = Instant.now();
        createdAt = now;
        updatedAt = now;
    }

    @jakarta.persistence.PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public UUID getId() { return id; }
    public UUID getOwnerId() { return ownerId; }
    public String getTitle() { return title; }
    public String getDescription() { return description; }
    public String getAddress() { return address; }
    public BigDecimal getPricePerNight() { return pricePerNight; }
    public int getMaxGuests() { return maxGuests; }
    public PropertyStatus getStatus() { return status; }
    public Set<PropertyImage> getImages() { return images; }
    public Set<PropertyAvailability> getAvailability() { return availability; }
    public Set<PropertyBookingBlock> getBookingBlocks() { return bookingBlocks; }
    public BigDecimal getRatingAverage() { return ratingAverage; }
    public int getReviewCount() { return reviewCount; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }

    public void update(String title, String description, String address,
                       BigDecimal pricePerNight, Integer maxGuests) {
        if (title != null) this.title = title;
        if (description != null) this.description = description;
        if (address != null) this.address = address;
        if (pricePerNight != null) this.pricePerNight = pricePerNight;
        if (maxGuests != null) this.maxGuests = maxGuests;
    }

    public void setStatus(PropertyStatus status) { this.status = status; }

    public String getModerationNote() { return moderationNote; }
    public Instant getModeratedAt() { return moderatedAt; }
    public UUID getModeratedBy() { return moderatedBy; }
    public Instant getSubmittedAt() { return submittedAt; }

    /** The host asks for (re)publication; any earlier decision is cleared. */
    public void submitForReview() {
        this.status = PropertyStatus.PENDING_REVIEW;
        this.submittedAt = Instant.now();
        this.moderationNote = null;
    }

    /** An admin's decision: PUBLISHED, or REJECTED with a note for the host. */
    public void moderate(PropertyStatus decision, UUID adminId, String note) {
        this.status = decision;
        this.moderatedBy = adminId;
        this.moderatedAt = Instant.now();
        this.moderationNote = note;
    }

    public void applyRating(BigDecimal average, int count) {
        this.ratingAverage = average;
        this.reviewCount = count;
    }

    public void addImage(PropertyImage image) { images.add(image); }

    public void addAvailability(PropertyAvailability range) { availability.add(range); }

    public void addBookingBlock(PropertyBookingBlock block) { bookingBlocks.add(block); }
}
