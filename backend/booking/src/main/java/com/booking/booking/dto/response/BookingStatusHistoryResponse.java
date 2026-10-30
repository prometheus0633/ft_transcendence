package com.booking.booking.dto.response;

import com.booking.booking.entity.BookingStatus;
import java.time.Instant;
import java.util.UUID;

public record BookingStatusHistoryResponse(
        UUID id,
        UUID bookingId,
        BookingStatus oldStatus,
        BookingStatus newStatus,
        UUID changedBy,
        Instant createdAt
) {
}
