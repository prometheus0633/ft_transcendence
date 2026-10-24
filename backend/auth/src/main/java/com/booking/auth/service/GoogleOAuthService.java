package com.booking.auth.service;

import com.booking.auth.entity.User;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Maps a verified Google profile to an account and creates the token handoff. */
@Service
public class GoogleOAuthService {
    private final AuthService authService;
    public GoogleOAuthService(AuthService authService) { this.authService = authService; }

    @Transactional
    public String authenticate(OAuth2User profile) {
        String subject = required(profile, "sub");
        String email = required(profile, "email");
        if (!Boolean.TRUE.equals(profile.getAttribute("email_verified"))) {
            throw new IllegalArgumentException("Google email is not verified");
        }
        return authService.googleLogin(subject, email,
                profile.getAttribute("name"), profile.getAttribute("picture"));
    }

    private String required(OAuth2User user, String key) {
        String value = user.getAttribute(key);
        if (value == null || value.isBlank()) throw new IllegalArgumentException("Missing Google " + key);
        return value;
    }
}
