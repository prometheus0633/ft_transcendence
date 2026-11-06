package com.booking.auth.config;

import jakarta.validation.constraints.NotBlank;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties(prefix = "auth.gmail")
public record GmailOAuthProperties(
        boolean enabled,
        @NotBlank String clientId,
        @NotBlank String clientSecret,
        @NotBlank String refreshToken
) {
}
