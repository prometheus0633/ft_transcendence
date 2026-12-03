package com.booking.auth.dto;

public record AuthResponse(String accessToken, long expiresIn, UserResponse user) {
}
