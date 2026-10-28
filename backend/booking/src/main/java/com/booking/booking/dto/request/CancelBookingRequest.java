package com.booking.booking.dto.request;

import jakarta.validation.constraints.Size;

public record CancelBookingRequest(
        @Size(max = 500)
        String reason
) {
}
