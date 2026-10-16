package com.booking.auth.security;

import static org.assertj.core.api.Assertions.assertThat;

import com.booking.auth.config.AuthProperties;
import org.junit.jupiter.api.Test;

class RefreshCookieFactoryTest {
    private RefreshCookieFactory factory(boolean secure) {
        return new RefreshCookieFactory(new AuthProperties(
                "issuer", "secret-that-is-at-least-32-characters-long",
                900, 3600, "refresh_token", secure, "/api/v1/auth"));
    }

    @Test
    void createSetsCookieNameAndValue() {
        assertThat(factory(false).create("raw-token"))
                .contains("refresh_token=raw-token");
    }

    @Test
    void createSetsHttpOnlyAndStrictSameSite() {
        assertThat(factory(false).create("raw-token"))
                .contains("HttpOnly")
                .contains("SameSite=Strict");
    }

    @Test
    void createUsesConfiguredPathAndMaxAge() {
        assertThat(factory(false).create("raw-token"))
                .contains("Path=/api/v1/auth")
                .contains("Max-Age=3600");
    }

    @Test
    void secureConfigurationAddsSecureFlag() {
        assertThat(factory(true).create("raw-token")).contains("Secure");
    }

    @Test
    void clearRemovesCookie() {
        assertThat(factory(false).clear())
                .contains("refresh_token=")
                .contains("Max-Age=0");
    }

    @Test
    void exposesConfiguredCookieName() {
        assertThat(factory(false).cookieName()).isEqualTo("refresh_token");
    }
}
