package com.booking.auth.dto;

public record RefreshResponse(String accessToken, long expiresIn) {
}
