package com.booking.auth.config;

import jakarta.annotation.PostConstruct;
import java.nio.charset.StandardCharsets;
import org.springframework.stereotype.Component;

@Component
public class AuthConfigurationValidator {
    private static final int MIN_SECRET_BYTES = 32;

    private final AuthProperties properties;

    public AuthConfigurationValidator(AuthProperties properties) {
        this.properties = properties;
    }

    @PostConstruct
    void validateDeploymentSecret() {
        String secret = properties.secret();
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException("AUTH_JWT_SECRET must be set");
        }
        if (secret.startsWith("replace-with")) {
            throw new IllegalStateException("AUTH_JWT_SECRET still holds the .env.example placeholder");
        }
        if (secret.getBytes(StandardCharsets.UTF_8).length < MIN_SECRET_BYTES) {
            throw new IllegalStateException("AUTH_JWT_SECRET must be at least 32 bytes");
        }
    }
}
