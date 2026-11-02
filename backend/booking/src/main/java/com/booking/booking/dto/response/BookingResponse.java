package com.booking.booking.dto.response;

import com.booking.booking.entity.BookingStatus;
import com.booking.booking.entity.PaymentStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record BookingResponse(
        UUID id,
        UUID propertyId,
        UUID guestId,
        LocalDate checkIn,
        LocalDate checkOut,
        int guestCount,
        long nights,
        BigDecimal totalAmount,
        String currency,
        BookingStatus status,
        PaymentStatus paymentStatus,
        Instant createdAt,
        Instant updatedAt
) {
}
