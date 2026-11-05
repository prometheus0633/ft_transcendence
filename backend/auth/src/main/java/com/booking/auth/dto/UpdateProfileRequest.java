package com.booking.auth.dto;

import jakarta.validation.constraints.Size;

/**
 * Partial profile update. Fields are optional; a null value leaves the
 * corresponding attribute unchanged.
 */
public record UpdateProfileRequest(
        @Size(min = 3, max = 80) String displayName,
        @Size(max = 512) String avatarUrl,
        @jakarta.validation.constraints.Pattern(
                regexp = "^\\+?[0-9]{9,15}$",
                message = "phoneNumber must contain 9 to 15 digits")
        String phoneNumber
) {
}
