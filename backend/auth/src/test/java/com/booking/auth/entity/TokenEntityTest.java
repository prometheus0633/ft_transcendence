package com.booking.auth.entity;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class TokenEntityTest {
    @Test
    void refreshTokenIsActiveBeforeExpiry() {
        RefreshToken token = new RefreshToken(
                UUID.randomUUID(), "hash", Instant.now().plusSeconds(60));

        assertThat(token.isActive(Instant.now())).isTrue();
    }

    @Test
    void refreshTokenIsInactiveAfterExpiry() {
        RefreshToken token = new RefreshToken(
                UUID.randomUUID(), "hash", Instant.now().minusSeconds(1));

        assertThat(token.isActive(Instant.now())).isFalse();
    }

    @Test
    void revokedRefreshTokenIsInactive() {
        RefreshToken token = new RefreshToken(
                UUID.randomUUID(), "hash", Instant.now().plusSeconds(60));
        token.revoke(Instant.now());

        assertThat(token.isActive(Instant.now())).isFalse();
        assertThat(token.getRevokedAt()).isNotNull();
    }

    @Test
    void resetTokenIsUsableBeforeExpiry() {
        PasswordResetToken token = new PasswordResetToken(
                UUID.randomUUID(), "hash", Instant.now().plusSeconds(60));

        assertThat(token.isUsable(Instant.now())).isTrue();
    }

    @Test
    void resetTokenIsNotUsableAfterExpiry() {
        PasswordResetToken token = new PasswordResetToken(
                UUID.randomUUID(), "hash", Instant.now().minusSeconds(1));

        assertThat(token.isUsable(Instant.now())).isFalse();
    }

    @Test
    void usedResetTokenIsNotUsable() {
        PasswordResetToken token = new PasswordResetToken(
                UUID.randomUUID(), "hash", Instant.now().plusSeconds(60));
        token.markUsed(Instant.now());

        assertThat(token.isUsable(Instant.now())).isFalse();
        assertThat(token.getUsedAt()).isNotNull();
    }
}
