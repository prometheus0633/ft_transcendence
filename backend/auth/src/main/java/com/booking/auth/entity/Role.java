package com.booking.auth.entity;

/**
 * Account role. {@code VISITOR} is the frontend's anonymous (guest) role and
 * is never persisted. Registered users are {@code CLIENT} (books stays),
 * {@code OWNER} (hosts stays), {@code MODERATOR} (reviews listings, no user or
 * booking administration) or {@code ADMIN} (everything, including users).
 */
public enum Role {
    VISITOR,
    CLIENT,
    OWNER,
    MODERATOR,
    ADMIN
}
