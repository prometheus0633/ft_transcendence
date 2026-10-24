package com.booking.auth.entity;

/**
 * Account role. {@code VISITOR} is the frontend's anonymous role and is never
 * persisted; registered users are {@code CLIENT}, {@code OWNER}, or {@code ADMIN}.
 */
public enum Role {
    VISITOR,
    CLIENT,
    OWNER,
    ADMIN
}
