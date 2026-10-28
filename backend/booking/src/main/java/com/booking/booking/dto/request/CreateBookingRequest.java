package com.booking.booking.dto.request;

import jakarta.validation.constraints.FutureOrPresent;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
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
        int guestCount
) {
}
