package com.booking.booking.dto.response;

import java.time.LocalDate;
import java.util.UUID;

public record PropertyAvailabilityResponse(
        UUID id,
        LocalDate availableFrom,
        LocalDate availableTo
) {
}
