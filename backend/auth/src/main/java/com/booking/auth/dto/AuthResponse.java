package com.booking.auth.dto;

/**
 * Returned by login/register. Mirrors the frontend {@code AuthTokens} shape:
 * the refresh token is delivered separately as an httpOnly cookie, so it is
 * intentionally absent here.
 */
public record AuthResponse(String accessToken, long expiresIn, UserResponse user) {
}
