package com.micro_service.property.dto;

import com.micro_service.property.entity.Property;
import com.micro_service.property.entity.PropertyStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.Comparator;

public final class PropertyResponses {
    private PropertyResponses() {}

    public record Image(UUID id, String imageUrl, int displayOrder) {}

    public record Availability(UUID id, LocalDate availableFrom, LocalDate availableTo) {}

    public record PropertyDetails(BigDecimal pricePerNight, int maxGuests) {
        public static PropertyDetails from(Property property) {
            return new PropertyDetails(property.getPricePerNight(), property.getMaxGuests());
        }
    }

    public record PublicPropertyView(UUID id, String title, String description,
                                     BigDecimal pricePerNight, int maxGuests, List<Image> images) {
        public static PublicPropertyView from(Property property) {
            return new PublicPropertyView(property.getId(), property.getTitle(),
                    property.getDescription(), property.getPricePerNight(), property.getMaxGuests(),
                    property.getImages().stream()
                            .map(image -> new Image(image.getId(), image.getImageUrl(),
                                    image.getDisplayOrder()))
                            .toList());
        }
    }

    public record PropertyView(UUID id, UUID ownerId, String title, String description,
                               String address, BigDecimal pricePerNight, int maxGuests,
                               PropertyStatus status, List<Image> images,
                               List<Availability> availability,
                               Instant createdAt, Instant updatedAt) {
        public static PropertyView from(Property property) {
            return new PropertyView(property.getId(), property.getOwnerId(), property.getTitle(),
                    property.getDescription(), property.getAddress(), property.getPricePerNight(),
                    property.getMaxGuests(), property.getStatus(),
                    property.getImages().stream()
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
