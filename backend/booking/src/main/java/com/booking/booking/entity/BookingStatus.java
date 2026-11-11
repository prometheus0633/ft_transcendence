package com.booking.booking.entity;

/**
 * A stay starts as a request. {@code PENDING_HOST} holds the dates while the
 * host decides; only the host can move it to {@code CONFIRMED} or
 * {@code DECLINED}. Payment states remain deferred for now.
 */
public enum BookingStatus {
    PENDING_PAYMENT,
    PENDING_HOST,
    CONFIRMED,
    CANCELLED,
    DECLINED,
    COMPLETED,
    EXPIRED
}
