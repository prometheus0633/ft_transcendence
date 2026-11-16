package com.booking.auth.security;

import com.booking.auth.config.AuthProperties;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

@Component
public class RefreshCookieFactory {
    private final AuthProperties properties;

    public RefreshCookieFactory(AuthProperties properties) {
        this.properties = properties;
    }

    public String create(String rawToken) {
        return baseCookie(rawToken, properties.refreshTtlSeconds()).toString();
    }

    public String clear() {
        return baseCookie("", 0).toString();
    }

    public String cookieName() {
        return properties.cookieName();
    }

    private ResponseCookie baseCookie(String value, long maxAgeSeconds) {
        return ResponseCookie.from(properties.cookieName(), value)
                .httpOnly(true)
                .secure(properties.cookieSecure())
                .path(properties.cookiePath())
                .maxAge(maxAgeSeconds)
                .sameSite("Strict")
                .build();
    }

    public static final String SET_COOKIE = HttpHeaders.SET_COOKIE;
}
