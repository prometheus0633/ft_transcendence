package com.booking.auth.dto;

import com.booking.auth.entity.Role;
import com.booking.auth.entity.User;
import java.time.Instant;
import java.util.UUID;

/** Public user projection. Never includes the password hash. */
public record UserResponse(
        UUID id,
        String email,
        String displayName,
        Role role,
        String avatarUrl,
        String phoneNumber,
        Instant createdAt
) {
    public static UserResponse from(User user) {
        return new UserResponse(
                user.getId(),
                user.getEmail(),
                user.getDisplayName(),
                user.getRole(),
                user.getAvatarUrl(),
                user.getPhoneNumber(),
                user.getCreatedAt()
        );
    }
}
