package com.booking.auth.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.booking.auth.config.AuthProperties;
import com.booking.auth.entity.Role;
import com.booking.auth.entity.User;
import io.jsonwebtoken.JwtException;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class JwtServiceTest {
    private JwtService jwtService;

    private AuthProperties properties(long accessTtl) {
        return new AuthProperties(
                "booking-auth",
                "test-secret-that-is-at-least-32-bytes-long-xx",
                accessTtl,
                1209600,
                "refresh_token",
                false,
                "/api/v1/auth");
    }

    @BeforeEach
    void setUp() {
        jwtService = new JwtService(properties(900));
    }

    private User newUser() {
        User user = new User("user@example.com", "User", "hash", Role.CLIENT);
        // Entity ids are DB-generated; set one reflectively for the token subject.
        try {
            var field = User.class.getDeclaredField("id");
            field.setAccessible(true);
            field.set(user, UUID.randomUUID());
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
        return user;
    }

    @Test
    void generatesAndParsesRoundTrip() {
        User user = newUser();

        String token = jwtService.generateAccessToken(user);
        AuthenticatedUser principal = jwtService.parse(token);

        assertThat(principal.id()).isEqualTo(user.getId());
        assertThat(principal.email()).isEqualTo("user@example.com");
        assertThat(principal.role()).isEqualTo("CLIENT");
    }

    @Test
    void rejectsTokenSignedWithDifferentSecret() {
        String token = new JwtService(new AuthProperties(
                "booking-auth",
                "another-secret-that-is-at-least-32-bytes-ok",
                900, 1209600, "refresh_token", false, "/api/v1/auth"))
                .generateAccessToken(newUser());

        assertThatThrownBy(() -> jwtService.parse(token)).isInstanceOf(JwtException.class);
    }

    @Test
    void rejectsExpiredToken() throws InterruptedException {
        JwtService shortLived = new JwtService(properties(0));
        String token = shortLived.generateAccessToken(newUser());
        Thread.sleep(1000);

        assertThatThrownBy(() -> shortLived.parse(token)).isInstanceOf(JwtException.class);
    }
}
