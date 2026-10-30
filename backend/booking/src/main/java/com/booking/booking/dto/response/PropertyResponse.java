package com.booking.booking.dto.response;

import com.booking.booking.entity.PropertyStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record PropertyResponse(
        UUID id,
        UUID hostId,
        String title,
        String description,
        String address,
        BigDecimal pricePerNight,
        int maxGuests,
        PropertyStatus status,
        List<PropertyImageResponse> images,
        List<PropertyAvailabilityResponse> availability,
        Instant createdAt,
        Instant updatedAt
) {
}
