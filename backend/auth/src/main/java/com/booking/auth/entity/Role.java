package com.booking.auth.entity;

/**
 * Account role. {@code VISITOR} is the frontend's anonymous role and is never
 * persisted; registered users are always {@code CLIENT} or {@code OWNER}.
 */
public enum Role {
    VISITOR,
    CLIENT,
    OWNER
}
