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
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.time.LocalTime;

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

    @Column(name = "property_type", nullable = false, length = 30)
    private String propertyType = "APARTMENT";

    @Column(nullable = false)
    private int bedrooms = 1;

    @Column(nullable = false, precision = 4, scale = 1)
    private BigDecimal bathrooms = BigDecimal.ONE;

    @Column(name = "cleaning_fee", nullable = false, precision = 12, scale = 2)
    private BigDecimal cleaningFee = BigDecimal.ZERO;

    @Column(nullable = false, length = 3)
    private String currency = "USD";

    @Column(name = "check_in_time", nullable = false)
    private LocalTime checkInTime = LocalTime.of(15, 0);

    @Column(name = "check_out_time", nullable = false)
    private LocalTime checkOutTime = LocalTime.of(11, 0);

    @Column(name = "instant_booking", nullable = false)
    private boolean instantBooking = true;

    @Column(name = "cancellation_policy", nullable = false, length = 20)
    private String cancellationPolicy = "FLEXIBLE";

    @jakarta.persistence.ElementCollection(fetch = FetchType.LAZY)
    @jakarta.persistence.CollectionTable(name = "property_amenities",
            joinColumns = @jakarta.persistence.JoinColumn(name = "property_id"))
    @jakarta.persistence.Column(name = "amenity", nullable = false, length = 80)
    private final Set<String> amenities = new LinkedHashSet<>();

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private PropertyStatus status = PropertyStatus.DRAFT;

    @OneToMany(mappedBy = "property", cascade = CascadeType.ALL, orphanRemoval = true,
            fetch = FetchType.LAZY)
    private final List<PropertyImage> images = new ArrayList<>();

    @OneToMany(mappedBy = "property", cascade = CascadeType.ALL, orphanRemoval = true,
            fetch = FetchType.LAZY)
    private final Set<PropertyAvailability> availability = new LinkedHashSet<>();

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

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
    public String getPropertyType() { return propertyType; }
    public int getBedrooms() { return bedrooms; }
    public BigDecimal getBathrooms() { return bathrooms; }
    public BigDecimal getCleaningFee() { return cleaningFee; }
    public String getCurrency() { return currency; }
    public LocalTime getCheckInTime() { return checkInTime; }
    public LocalTime getCheckOutTime() { return checkOutTime; }
    public boolean isInstantBooking() { return instantBooking; }
    public String getCancellationPolicy() { return cancellationPolicy; }
    public Set<String> getAmenities() { return amenities; }
    public PropertyStatus getStatus() { return status; }
    public List<PropertyImage> getImages() { return images; }
    public Set<PropertyAvailability> getAvailability() { return availability; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }

    public void update(String title, String description, String address,
                       BigDecimal pricePerNight, Integer maxGuests, String propertyType,
                       Integer bedrooms, BigDecimal bathrooms, BigDecimal cleaningFee,
                       String currency, LocalTime checkInTime, LocalTime checkOutTime,
                       Boolean instantBooking, String cancellationPolicy, Set<String> amenities) {
        if (title != null) this.title = title;
        if (description != null) this.description = description;
        if (address != null) this.address = address;
        if (pricePerNight != null) this.pricePerNight = pricePerNight;
        if (maxGuests != null) this.maxGuests = maxGuests;
        if (propertyType != null) this.propertyType = propertyType;
        if (bedrooms != null) this.bedrooms = bedrooms;
        if (bathrooms != null) this.bathrooms = bathrooms;
        if (cleaningFee != null) this.cleaningFee = cleaningFee;
        if (currency != null) this.currency = currency;
        if (checkInTime != null) this.checkInTime = checkInTime;
        if (checkOutTime != null) this.checkOutTime = checkOutTime;
        if (instantBooking != null) this.instantBooking = instantBooking;
        if (cancellationPolicy != null) this.cancellationPolicy = cancellationPolicy;
        if (amenities != null) {
            this.amenities.clear();
            this.amenities.addAll(amenities);
        }
    }

    public void setStatus(PropertyStatus status) { this.status = status; }

    public void addImage(PropertyImage image) { images.add(image); }

    public void addAvailability(PropertyAvailability range) { availability.add(range); }
}
