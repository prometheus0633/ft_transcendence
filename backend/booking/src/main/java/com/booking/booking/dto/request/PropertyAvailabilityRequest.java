package com.booking.booking.dto.request;

import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;

public record PropertyAvailabilityRequest(
        @NotNull
        LocalDate availableFrom,

        @NotNull
        LocalDate availableTo
) {
}
