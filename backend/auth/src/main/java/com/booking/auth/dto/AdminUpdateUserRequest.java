package com.booking.auth.dto;

import com.booking.auth.entity.Role;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Partial update by an administrator; null fields are left unchanged. */
public record AdminUpdateUserRequest(
        @Size(min = 3, max = 80) @Pattern(regexp = ".*\\S.*", message = "must not be blank") String displayName,
        Role role
) {
}
