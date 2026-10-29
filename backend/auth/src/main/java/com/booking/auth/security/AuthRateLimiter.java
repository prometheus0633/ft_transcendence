package com.booking.auth.security;

import com.booking.auth.exception.RateLimitExceededException;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.stereotype.Component;

/**
 * Small local guard for unauthenticated endpoints. A distributed deployment
 * should enforce the same limits at the gateway as well.
 */
@Component
public class AuthRateLimiter {
    private static final Duration WINDOW = Duration.ofMinutes(1);
    private static final int MAX_ATTEMPTS = 10;
    private final ConcurrentHashMap<String, Counter> counters = new ConcurrentHashMap<>();

    public void check(String operation, String clientKey) {
        String key = operation + ":" + clientKey;
        Instant now = Instant.now();
        Counter counter = counters.compute(key, (ignored, current) -> {
            if (current == null || now.isAfter(current.startedAt.plus(WINDOW))) {
                return new Counter(now);
            }
            current.attempts.incrementAndGet();
            return current;
        });
        if (counter.attempts.get() > MAX_ATTEMPTS) {
            throw new RateLimitExceededException();
        }
    }

    private static final class Counter {
        private final Instant startedAt;
        private final AtomicInteger attempts = new AtomicInteger(1);

        private Counter(Instant startedAt) {
            this.startedAt = startedAt;
        }
    }
}
