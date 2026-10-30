package com.booking.booking.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

public record AddPropertyImageRequest(
        @NotBlank
        @Size(max = 2048)
        String imageUrl,

        @PositiveOrZero
        int displayOrder
) {
}
