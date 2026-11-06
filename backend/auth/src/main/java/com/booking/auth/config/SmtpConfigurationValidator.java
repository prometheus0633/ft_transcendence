package com.booking.auth.config;

import jakarta.annotation.PostConstruct;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

@Component
public class SmtpConfigurationValidator {
    private final SmtpProperties properties;
    private final Environment environment;

    public SmtpConfigurationValidator(SmtpProperties properties, Environment environment) {
        this.properties = properties;
        this.environment = environment;
    }

    @PostConstruct
    void validate() {
        String host = environment.getProperty("spring.mail.host");
        if (properties.enabled() && (host == null || host.isBlank())) {
            throw new IllegalStateException("SMTP is enabled but spring.mail.host is not configured");
        }
        if (properties.enabled() && !properties.resetUrlBase().startsWith("http")) {
            throw new IllegalStateException("auth.smtp.reset-url-base must be an absolute HTTP(S) URL");
        }
    }
}
