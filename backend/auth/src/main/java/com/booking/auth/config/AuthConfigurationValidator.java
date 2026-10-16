package com.booking.auth.config;

import jakarta.annotation.PostConstruct;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/** Rejects the development JWT secret outside an explicitly local profile. */
@Component
public class AuthConfigurationValidator {
    private static final String INSECURE_SECRET = "dev-only-insecure-secret-change-me-32bytes-min";

    private final AuthProperties properties;
    private final Environment environment;

    public AuthConfigurationValidator(AuthProperties properties, Environment environment) {
        this.properties = properties;
        this.environment = environment;
    }

    @PostConstruct
    void validateDeploymentSecret() {
        boolean local = "local".equalsIgnoreCase(
                environment.getProperty("auth.environment", "local"));
        if (!local && INSECURE_SECRET.equals(properties.secret())) {
            throw new IllegalStateException("AUTH_JWT_SECRET must be replaced outside local development");
        }
    }
}
