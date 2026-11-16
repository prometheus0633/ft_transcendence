package com.booking.auth.dto;

import jakarta.validation.constraints.Size;

public record UpdateProfileRequest(
        @Size(min = 3, max = 80) String displayName,
        @Size(max = 512) String avatarUrl
) {
}
