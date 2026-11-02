package com.booking.auth.security;

import com.booking.auth.service.GoogleOAuthService;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.stereotype.Component;

/**
 * Bridges Spring Security's OAuth2 callback to the SPA: the validated Google
 * profile becomes a short-lived single-use code, and the browser is sent back
 * to the frontend, which exchanges the code for tokens.
 */
@Component
public class GoogleAuthenticationSuccessHandler implements AuthenticationSuccessHandler {
    private static final Logger log = LoggerFactory.getLogger(GoogleAuthenticationSuccessHandler.class);

    private final GoogleOAuthService googleOAuthService;
    private final String callbackUrl;

    public GoogleAuthenticationSuccessHandler(
            GoogleOAuthService googleOAuthService,
            @Value("${auth.google.callback-url:https://localhost:4430/auth/callback}") String callbackUrl) {
        this.googleOAuthService = googleOAuthService;
        this.callbackUrl = callbackUrl;
    }

    @Override
    public void onAuthenticationSuccess(HttpServletRequest request, HttpServletResponse response,
                                        Authentication authentication) throws IOException, ServletException {
        if (!(authentication instanceof OAuth2AuthenticationToken oauth)
                || !"google".equals(oauth.getAuthorizedClientRegistrationId())) {
            response.sendError(400, "Unsupported OAuth provider");
            return;
        }
        String code;
        try {
            code = googleOAuthService.authenticate(oauth.getPrincipal());
        } catch (RuntimeException ex) {
            log.warn("Google sign-in rejected: {}", ex.getMessage());
            response.sendRedirect(withQuery("error=google_sign_in_failed"));
            return;
        }
        response.sendRedirect(withQuery("code=" + URLEncoder.encode(code, StandardCharsets.UTF_8)));
    }

    private String withQuery(String query) {
        String separator = callbackUrl.contains("?") ? "&" : "?";
        return callbackUrl + separator + query;
    }
}
