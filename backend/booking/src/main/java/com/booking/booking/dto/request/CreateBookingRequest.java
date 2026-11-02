package com.booking.booking.dto.request;

import jakarta.validation.constraints.FutureOrPresent;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Pattern;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record CreateBookingRequest(
        @NotNull
        UUID propertyId,

        @NotNull
        @FutureOrPresent
        LocalDate checkIn,

        @NotNull
        LocalDate checkOut,

        @Positive
        int guestCount,

        @NotNull
        @PositiveOrZero
        BigDecimal totalAmount,

        @NotNull
        @Pattern(regexp = "[A-Z]{3}")
        String currency
) {
}
