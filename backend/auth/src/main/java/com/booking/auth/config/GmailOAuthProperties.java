package com.booking.auth.config;

import jakarta.validation.constraints.NotBlank;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * OAuth2 credentials used to authenticate against Gmail SMTP when
 * {@code AUTH_MAIL_PROVIDER=gmail}.
 */
@Validated
@ConfigurationProperties(prefix = "auth.gmail")
public record GmailOAuthProperties(
        @NotBlank String clientId,
        @NotBlank String clientSecret,
        @NotBlank String refreshToken
) {
}
