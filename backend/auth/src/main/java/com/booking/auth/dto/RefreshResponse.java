package com.booking.auth.dto;

/** Returned by the refresh endpoint; carries only a new access token. */
public record RefreshResponse(String accessToken, long expiresIn) {
}
