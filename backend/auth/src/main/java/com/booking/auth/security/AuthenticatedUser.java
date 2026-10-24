package com.booking.auth.security;

import java.util.UUID;

/** Minimal principal extracted from a verified access token. */
public record AuthenticatedUser(UUID id, String email, String role) {
}
