package com.booking.auth.security;

import com.booking.auth.service.GoogleOAuthService;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.*;
import java.io.IOException;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.stereotype.Component;

@Component
public class GoogleAuthenticationSuccessHandler implements AuthenticationSuccessHandler {
    private final GoogleOAuthService googleOAuthService;
    public GoogleAuthenticationSuccessHandler(GoogleOAuthService googleOAuthService) {
        this.googleOAuthService = googleOAuthService;
    }
    @Override
    public void onAuthenticationSuccess(HttpServletRequest request, HttpServletResponse response,
                                        Authentication authentication) throws IOException, ServletException {
        if (!(authentication instanceof OAuth2AuthenticationToken oauth)
                || !"google".equals(oauth.getAuthorizedClientRegistrationId())) {
            response.sendError(400, "Unsupported OAuth provider");
            return;
        }
        String code = googleOAuthService.authenticate(oauth.getPrincipal());
        response.sendRedirect("https://localhost:4430/auth/callback?code=" + code);
    }
}
