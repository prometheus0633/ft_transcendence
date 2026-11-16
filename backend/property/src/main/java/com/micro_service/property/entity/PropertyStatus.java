package com.micro_service.property.entity;

/**
 * DRAFT: only the host sees it. PENDING_REVIEW: submitted, waiting for an
 * admin. PUBLISHED: live in the catalog. REJECTED: an admin declined it (see
 * the moderation note); the host can edit and resubmit. SUSPENDED: removed by
 * the host.
 */
public enum PropertyStatus {
    DRAFT,
    PENDING_REVIEW,
    PUBLISHED,
    REJECTED,
    SUSPENDED
}
