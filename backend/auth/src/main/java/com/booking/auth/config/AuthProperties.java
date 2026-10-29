package com.booking.auth.config;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * Externalised JWT / cookie settings. Bound from the {@code auth.*} namespace
 * in application.yml (overridable via environment variables).
 *
 * @param issuer           token issuer claim
 * @param secret           HMAC-SHA signing secret (min 32 bytes); must be set
 *                         via environment in any real deployment
 * @param accessTtlSeconds access-token lifetime in seconds
 * @param refreshTtlSeconds refresh-token lifetime in seconds
 * @param cookieName       name of the httpOnly refresh cookie
 * @param cookieSecure     whether the refresh cookie carries the Secure flag
 * @param cookiePath       path scope of the refresh cookie
 */
@ConfigurationProperties(prefix = "auth")
@Validated
public record AuthProperties(
        @NotBlank
        String issuer,
        @NotBlank
        @Size(min = 32)
        String secret,
        @Min(1)
        long accessTtlSeconds,
        @Min(1)
        long refreshTtlSeconds,
        @NotBlank
        String cookieName,
        boolean cookieSecure,
        @NotBlank
        String cookiePath
) {
}
