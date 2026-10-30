package com.booking.booking.dto.response;

import java.util.UUID;

public record PropertyImageResponse(
        UUID id,
        String imageUrl,
        int displayOrder
) {
}
