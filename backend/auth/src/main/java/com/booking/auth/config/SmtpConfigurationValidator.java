package com.booking.auth.config;

import jakarta.annotation.PostConstruct;
import java.util.Set;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/**
 * Fails fast on an unusable mail configuration instead of surfacing a 500 the
 * first time a user asks for a password reset.
 */
@Component
public class SmtpConfigurationValidator {
    private static final Set<String> PROVIDERS = Set.of("none", "smtp", "gmail");
    private static final String UNSET = "unset";

    private final SmtpProperties properties;
    private final GmailOAuthProperties gmail;
    private final Environment environment;

    public SmtpConfigurationValidator(SmtpProperties properties,
                                      GmailOAuthProperties gmail,
                                      Environment environment) {
        this.properties = properties;
        this.gmail = gmail;
        this.environment = environment;
    }

    @PostConstruct
    void validate() {
        String provider = properties.provider();
        if (!PROVIDERS.contains(provider)) {
            throw new IllegalStateException(
                    "AUTH_MAIL_PROVIDER must be one of " + PROVIDERS + " but was '" + provider + "'");
        }
        if ("none".equals(provider)) {
            return;
        }
        if (!properties.resetUrlBase().startsWith("http")) {
            throw new IllegalStateException(
                    "AUTH_PASSWORD_RESET_URL must be an absolute HTTP(S) URL");
        }
        if ("smtp".equals(provider)) {
            requireSmtpCredentials();
        }
        if ("gmail".equals(provider)) {
            requireGmailCredentials();
        }
    }

    private void requireSmtpCredentials() {
        String host = environment.getProperty("spring.mail.host");
        String username = environment.getProperty("spring.mail.username");
        String password = environment.getProperty("spring.mail.password");
        if (blank(host) || blank(username) || blank(password)) {
            throw new IllegalStateException(
                    "AUTH_MAIL_PROVIDER=smtp requires SMTP_HOST, SMTP_USERNAME and SMTP_PASSWORD");
        }
    }

    private void requireGmailCredentials() {
        if (UNSET.equals(gmail.clientId())
                || UNSET.equals(gmail.clientSecret())
                || UNSET.equals(gmail.refreshToken())) {
            throw new IllegalStateException("AUTH_MAIL_PROVIDER=gmail requires GOOGLE_CLIENT_ID, "
                    + "GOOGLE_CLIENT_SECRET and GOOGLE_REFRESH_TOKEN");
        }
    }

    private static boolean blank(String value) {
        return value == null || value.isBlank();
    }
}
