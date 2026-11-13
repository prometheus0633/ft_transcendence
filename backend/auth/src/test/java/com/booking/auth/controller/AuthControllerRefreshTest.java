package com.booking.auth.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.booking.auth.exception.InvalidTokenException;
import com.booking.auth.security.AuthRateLimiter;
import com.booking.auth.security.RefreshCookieFactory;
import com.booking.auth.service.AuthService;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

class AuthControllerRefreshTest {
    private final AuthService authService = mock(AuthService.class);
    private final AuthController controller = new AuthController(
            authService, mock(RefreshCookieFactory.class), mock(AuthRateLimiter.class));

    @Test
    void noRefreshCookieMeansNoSessionNotAnError() {
        assertThat(controller.refresh(null).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(controller.refresh("  ").getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        verify(authService, never()).refresh(any());
    }

    @Test
    void invalidRefreshCookieIsStillRejected() {
        when(authService.refresh("stale")).thenThrow(new InvalidTokenException());
        assertThatThrownBy(() -> controller.refresh("stale")).isInstanceOf(InvalidTokenException.class);
    }
}
