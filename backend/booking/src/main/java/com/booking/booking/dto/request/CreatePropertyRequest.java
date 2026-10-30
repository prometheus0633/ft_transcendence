package com.booking.booking.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.util.List;

public record CreatePropertyRequest(
        @NotBlank
        @Size(max = 200)
        String title,

        @Size(max = 10_000)
        String description,

        @NotBlank
        @Size(max = 100)
        String address,

        @NotNull
        @DecimalMin(value = "0.00")
        BigDecimal pricePerNight,

        @Positive
        int maxGuests,

        @NotNull
        List<@Valid PropertyAvailabilityRequest> availability
) {
}
