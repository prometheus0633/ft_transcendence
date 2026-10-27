package com.booking.auth.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

/** Single-use, short-lived handoff from the OAuth callback to the browser. */
@Entity
@Table(name = "auth_exchange_codes")
public class AuthExchangeCode {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @Column(name = "user_id", nullable = false)
    private UUID userId;
    @Column(name = "code_hash", nullable = false, unique = true, length = 64)
    private String codeHash;
    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;
    @Column(name = "used_at")
    private Instant usedAt;

    protected AuthExchangeCode() {}
    public AuthExchangeCode(UUID userId, String codeHash, Instant expiresAt) {
        this.userId = userId; this.codeHash = codeHash; this.expiresAt = expiresAt;
    }
    public UUID getUserId() { return userId; }
    public boolean consume(Instant now) {
        if (usedAt != null || !expiresAt.isAfter(now)) return false;
        usedAt = now; return true;
    }
}
