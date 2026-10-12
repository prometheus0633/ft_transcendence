package com.booking.auth.dto;

import com.booking.auth.entity.User;
import java.time.Instant;

public record AuthResponse(Long id, String username, String email, Instant createdAt) {
    public static AuthResponse from(User user) {
        return new AuthResponse(user.getId(), user.getUsername(), user.getEmail(), user.getCreatedAt());
    }
}
