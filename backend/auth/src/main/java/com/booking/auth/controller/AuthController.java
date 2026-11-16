package com.booking.auth.controller;

import com.booking.auth.dto.AuthResponse;
import com.booking.auth.dto.LoginRequest;
import com.booking.auth.dto.RecoveryRequest;
import com.booking.auth.dto.RefreshResponse;
import com.booking.auth.dto.RegisterRequest;
import com.booking.auth.dto.ResetPasswordRequest;
import com.booking.auth.security.RefreshCookieFactory;
import com.booking.auth.security.AuthRateLimiter;
import com.booking.auth.service.AuthService;
import com.booking.auth.service.AuthService.AuthResult;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.servlet.view.RedirectView;
import jakarta.servlet.http.HttpServletRequest;

/**
 * Authentication endpoints. The access token travels in the JSON body; the
 * refresh token is set/cleared as an httpOnly cookie and never exposed to JS.
 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthService authService;
    private final RefreshCookieFactory cookieFactory;
    private final AuthRateLimiter rateLimiter;

    public AuthController(AuthService authService, RefreshCookieFactory cookieFactory,
                          AuthRateLimiter rateLimiter) {
        this.authService = authService;
        this.cookieFactory = cookieFactory;
        this.rateLimiter = rateLimiter;
    }

    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request,
                                                 HttpServletRequest httpRequest) {
        rateLimiter.check("register", httpRequest.getRemoteAddr());
        AuthResult result = authService.register(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .header(RefreshCookieFactory.SET_COOKIE, cookieFactory.create(result.refreshToken()))
                .body(result.response());
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request,
                                              HttpServletRequest httpRequest) {
        rateLimiter.check("login", httpRequest.getRemoteAddr());
        AuthResult result = authService.login(request);
        return ResponseEntity.ok()
                .header(RefreshCookieFactory.SET_COOKIE, cookieFactory.create(result.refreshToken()))
                .body(result.response());
    }

    @PostMapping("/refresh")
    public ResponseEntity<RefreshResponse> refresh(
            @CookieValue(name = "${auth.cookie-name}", required = false) String refreshToken) {
        // No cookie at all is not an error: the visitor simply has no session
        // to restore. Answering 204 keeps the browser console clean on every
        // logged-out page load. An invalid or expired cookie still gets 401.
        if (refreshToken == null || refreshToken.isBlank()) {
            return ResponseEntity.noContent().build();
        }
        AuthResult result = authService.refresh(refreshToken);
        return ResponseEntity.ok()
                .header(RefreshCookieFactory.SET_COOKIE, cookieFactory.create(result.refreshToken()))
                .body(authService.toRefreshResponse(result.response()));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(
            @CookieValue(name = "${auth.cookie-name}", required = false) String refreshToken) {
        authService.logout(refreshToken);
        return ResponseEntity.noContent()
                .header(RefreshCookieFactory.SET_COOKIE, cookieFactory.clear())
                .build();
    }

    @PostMapping("/recovery")
    public ResponseEntity<Void> recovery(@Valid @RequestBody RecoveryRequest request,
                                         HttpServletRequest httpRequest) {
        rateLimiter.check("recovery", httpRequest.getRemoteAddr());
        authService.requestPasswordRecovery(request);
        // 202: accepted regardless of whether the email exists (no enumeration).
        return ResponseEntity.accepted().build();
    }

    @PostMapping("/reset-password")
    public ResponseEntity<Void> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        authService.resetPassword(request);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/google/authorize")
    public RedirectView googleAuthorize() {
        return new RedirectView("/oauth2/authorization/google");
    }

    @PostMapping("/google/exchange")
    public ResponseEntity<AuthResponse> googleExchange(@RequestBody java.util.Map<String, String> body) {
        AuthResult result = authService.exchange(body.get("code"));
        return ResponseEntity.ok()
                .header(RefreshCookieFactory.SET_COOKIE, cookieFactory.create(result.refreshToken()))
                .body(result.response());
    }
}
