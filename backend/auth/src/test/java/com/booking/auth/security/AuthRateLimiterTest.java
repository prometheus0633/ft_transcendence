package com.booking.auth.security;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.booking.auth.exception.RateLimitExceededException;
import org.junit.jupiter.api.Test;

class AuthRateLimiterTest {
    @Test
    void allowsTenAttemptsPerOperationAndClient() {
        AuthRateLimiter limiter = new AuthRateLimiter();
        for (int i = 0; i < 10; i++) {
            limiter.check("login", "client");
        }
    }

    @Test
    void rejectsEleventhAttempt() {
        AuthRateLimiter limiter = new AuthRateLimiter();
        for (int i = 0; i < 10; i++) {
            limiter.check("login", "client");
        }

        assertThatThrownBy(() -> limiter.check("login", "client"))
                .isInstanceOf(RateLimitExceededException.class);
    }

    @Test
    void separatesOperations() {
        AuthRateLimiter limiter = new AuthRateLimiter();
        for (int i = 0; i < 10; i++) {
            limiter.check("login", "client");
        }

        limiter.check("recovery", "client");
    }

    @Test
    void separatesClients() {
        AuthRateLimiter limiter = new AuthRateLimiter();
        for (int i = 0; i < 10; i++) {
            limiter.check("login", "client-a");
        }

        limiter.check("login", "client-b");
    }
}
