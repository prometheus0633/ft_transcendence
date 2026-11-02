package com.booking.auth.config;

import jakarta.validation.constraints.NotBlank;
import java.util.Locale;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * Password-recovery delivery settings.
 *
 * @param provider      how recovery mail leaves the service: {@code none}
 *                      (disabled), {@code smtp} (SMTP relay + password, e.g. a
 *                      Gmail app password) or {@code gmail} (Gmail SMTP with an
 *                      OAuth2 XOAUTH2 access token)
 * @param from          envelope/From address shown to the recipient
 * @param resetUrlBase  frontend page that accepts {@code ?token=...}
 */
@Validated
@ConfigurationProperties(prefix = "auth.smtp")
public record SmtpProperties(
        String provider,
        @NotBlank String from,
        @NotBlank String resetUrlBase
) {
    public SmtpProperties {
        provider = provider == null || provider.isBlank()
                ? "none"
                : provider.trim().toLowerCase(Locale.ROOT);
    }
}
