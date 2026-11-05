package com.micro_service.property.dto;

import com.micro_service.property.entity.Property;
import com.micro_service.property.entity.PropertyStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.Comparator;
import java.time.LocalTime;
import java.util.Set;

public final class PropertyResponses {
    private PropertyResponses() {}

    public record Image(UUID id, String imageUrl, int displayOrder) {}

    public record Availability(UUID id, LocalDate availableFrom, LocalDate availableTo) {}

    public record PropertyView(UUID id, UUID ownerId, String title, String description,
                               String address, BigDecimal pricePerNight, int maxGuests,
                               String propertyType, int bedrooms, BigDecimal bathrooms,
                               BigDecimal cleaningFee, String currency, LocalTime checkInTime,
                               LocalTime checkOutTime, boolean instantBooking,
                               String cancellationPolicy, Set<String> amenities,
                               PropertyStatus status, List<Image> images,
                               List<Availability> availability,
                               Instant createdAt, Instant updatedAt) {
        public static PropertyView from(Property property) {
            return new PropertyView(property.getId(), property.getOwnerId(), property.getTitle(),
                    property.getDescription(), property.getAddress(), property.getPricePerNight(),
                    property.getMaxGuests(), property.getPropertyType(), property.getBedrooms(),
                    property.getBathrooms(), property.getCleaningFee(), property.getCurrency(),
                    property.getCheckInTime(), property.getCheckOutTime(), property.isInstantBooking(),
                    property.getCancellationPolicy(), Set.copyOf(property.getAmenities()),
                    property.getStatus(),
                    property.getImages().stream()
                            .distinct()
                            .map(image -> new Image(image.getId(), image.getImageUrl(),
                                    image.getDisplayOrder()))
                            .toList(),
                    property.getAvailability().stream()
                            .map(range -> new Availability(range.getId(), range.getAvailableFrom(),
                                    range.getAvailableTo()))
                            .sorted(Comparator.comparing(Availability::availableFrom))
                            .toList(),
                    property.getCreatedAt(), property.getUpdatedAt());
        }
    }
}
