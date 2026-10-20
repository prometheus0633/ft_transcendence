package com.booking.auth.config;

import jakarta.validation.constraints.NotBlank;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties(prefix = "auth.smtp")
public record SmtpProperties(
        boolean enabled,
        @NotBlank String from,
        @NotBlank String resetUrlBase
) {
}
