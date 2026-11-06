package com.booking.booking.dto.request;

import jakarta.validation.constraints.FutureOrPresent;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.util.UUID;

/**
 * The price is intentionally absent: the booking service reads the nightly price
 * from the property service and computes the total itself, so a client cannot
 * book a stay for an arbitrary amount.
 */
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
        @Pattern(regexp = "MAD", message = "Bookings must use MAD currency")
        String currency
) {
}
