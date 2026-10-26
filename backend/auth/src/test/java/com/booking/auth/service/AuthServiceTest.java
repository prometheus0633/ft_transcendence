package com.booking.auth.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.booking.auth.config.AuthProperties;
import com.booking.auth.dto.LoginRequest;
import com.booking.auth.dto.RecoveryRequest;
import com.booking.auth.dto.RegisterRequest;
import com.booking.auth.dto.ResetPasswordRequest;
import com.booking.auth.entity.RefreshToken;
import com.booking.auth.entity.PasswordResetToken;
import com.booking.auth.entity.Role;
import com.booking.auth.entity.User;
import com.booking.auth.exception.EmailAlreadyUsedException;
import com.booking.auth.exception.InvalidCredentialsException;
import com.booking.auth.exception.InvalidDisplayNameException;
import com.booking.auth.exception.InvalidTokenException;
import com.booking.auth.repository.PasswordResetTokenRepository;
import com.booking.auth.repository.RefreshTokenRepository;
import com.booking.auth.repository.UserRepository;
import com.booking.auth.notification.PasswordResetNotifier;
import com.booking.auth.security.JwtService;
import com.booking.auth.security.TokenHasher;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {
    @Mock private UserRepository userRepository;
    @Mock private RefreshTokenRepository refreshTokenRepository;
    @Mock private PasswordResetTokenRepository passwordResetTokenRepository;
    @Mock private JwtService jwtService;
    @Mock private PasswordResetNotifier passwordResetNotifier;

    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();
    private final TokenHasher tokenHasher = new TokenHasher();
    private AuthService authService;

    private AuthProperties properties() {
        return new AuthProperties("booking-auth", "secret", 900, 1209600,
                "refresh_token", false, "/api/v1/auth");
    }

    @BeforeEach
    void setUp() {
        authService = new AuthService(userRepository, refreshTokenRepository,
                passwordResetTokenRepository, passwordEncoder, jwtService, tokenHasher, properties(),
                passwordResetNotifier);
    }

    private User persistedUser(String rawPassword) {
        User user = new User("user@example.com", "User",
                passwordEncoder.encode(rawPassword), Role.CLIENT);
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
    void registerRejectsDuplicateEmail() {
        when(userRepository.existsByEmailIgnoreCase("user@example.com")).thenReturn(true);

        assertThatThrownBy(() -> authService.register(
                new RegisterRequest("User@Example.com", "password123", "User", Role.CLIENT)))
                .isInstanceOf(EmailAlreadyUsedException.class);
        verify(userRepository, never()).save(any());
    }

    @Test
    void registerRejectsDisplayNameThatBecomesTooShortAfterTrimming() {
        when(userRepository.existsByEmailIgnoreCase("new@example.com")).thenReturn(false);

        assertThatThrownBy(() -> authService.register(
                new RegisterRequest("new@example.com", "password123", "  A  ", Role.CLIENT)))
                .isInstanceOf(InvalidDisplayNameException.class);
        verify(userRepository, never()).existsByDisplayNameIgnoreCase(anyString());
        verify(userRepository, never()).save(any());
    }

    @Test
    void registerIssuesTokensForNewUser() {
        when(userRepository.existsByEmailIgnoreCase(anyString())).thenReturn(false);
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
        when(jwtService.generateAccessToken(any())).thenReturn("access-token");
        when(jwtService.accessTtlSeconds()).thenReturn(900L);

        var result = authService.register(
                new RegisterRequest("new@example.com", "password123", "New User", Role.OWNER));

        assertThat(result.response().accessToken()).isEqualTo("access-token");
        assertThat(result.response().user().email()).isEqualTo("new@example.com");
        assertThat(result.refreshToken()).isNotBlank();
        verify(refreshTokenRepository).save(any(RefreshToken.class));
    }

    @Test
    void loginRejectsWrongPassword() {
        when(userRepository.findByEmailIgnoreCase("user@example.com"))
                .thenReturn(Optional.of(persistedUser("correct-password")));

        assertThatThrownBy(() -> authService.login(
                new LoginRequest("user@example.com", "wrong-password")))
                .isInstanceOf(InvalidCredentialsException.class);
    }

    @Test
    void loginSucceedsWithCorrectPassword() {
        when(userRepository.findByEmailIgnoreCase("user@example.com"))
                .thenReturn(Optional.of(persistedUser("correct-password")));
        when(jwtService.generateAccessToken(any())).thenReturn("access-token");
        when(jwtService.accessTtlSeconds()).thenReturn(900L);

        var result = authService.login(new LoginRequest("user@example.com", "correct-password"));

        assertThat(result.response().accessToken()).isEqualTo("access-token");
        verify(refreshTokenRepository).save(any(RefreshToken.class));
    }

    @Test
    void refreshRotatesActiveToken() {
        User user = persistedUser("password123");
        String rawToken = "raw-refresh-token";
        RefreshToken stored = new RefreshToken(
                user.getId(), tokenHasher.hash(rawToken), Instant.now().plusSeconds(3600));
        when(refreshTokenRepository.findByTokenHash(tokenHasher.hash(rawToken)))
                .thenReturn(Optional.of(stored));
        when(userRepository.findById(user.getId())).thenReturn(Optional.of(user));
        when(jwtService.generateAccessToken(any())).thenReturn("new-access-token");
        when(jwtService.accessTtlSeconds()).thenReturn(900L);

        var result = authService.refresh(rawToken);

        assertThat(result.response().accessToken()).isEqualTo("new-access-token");
        assertThat(stored.getRevokedAt()).isNotNull();
        assertThat(result.refreshToken()).isNotEqualTo(rawToken);
    }

    @Test
    void refreshRejectsExpiredToken() {
        String rawToken = "expired-token";
        RefreshToken expired = new RefreshToken(
                UUID.randomUUID(), tokenHasher.hash(rawToken), Instant.now().minusSeconds(10));
        when(refreshTokenRepository.findByTokenHash(tokenHasher.hash(rawToken)))
                .thenReturn(Optional.of(expired));

        assertThatThrownBy(() -> authService.refresh(rawToken))
                .isInstanceOf(InvalidTokenException.class);
    }

    @Test
    void refreshRejectsMissingToken() {
        assertThatThrownBy(() -> authService.refresh(null))
                .isInstanceOf(InvalidTokenException.class);
    }

    @Test
    void recoveryIsSilentForUnknownEmail() {
        when(userRepository.findByEmailIgnoreCase("ghost@example.com"))
                .thenReturn(Optional.empty());

        authService.requestPasswordRecovery(new RecoveryRequest("ghost@example.com"));

        verify(passwordResetTokenRepository, never()).save(any());
    }

    @Test
    void resetPasswordChangesPasswordConsumesTokenAndRevokesRefreshTokens() {
        User user = persistedUser("old-password");
        String rawToken = "reset-token";
        PasswordResetToken resetToken = new PasswordResetToken(user.getId(),
                tokenHasher.hash(rawToken), Instant.now().plusSeconds(3600));
        when(passwordResetTokenRepository.findByTokenHash(tokenHasher.hash(rawToken)))
                .thenReturn(Optional.of(resetToken));
        when(userRepository.findById(user.getId())).thenReturn(Optional.of(user));

        authService.resetPassword(new ResetPasswordRequest(rawToken, "new-password"));

        assertThat(resetToken.getUsedAt()).isNotNull();
        assertThat(passwordEncoder.matches("new-password", user.getPasswordHash())).isTrue();
        verify(refreshTokenRepository).revokeAllForUser(any(UUID.class), any(Instant.class));
    }

    @Test
    void resetPasswordRejectsExpiredToken() {
        String rawToken = "expired-reset-token";
        PasswordResetToken resetToken = new PasswordResetToken(UUID.randomUUID(),
                tokenHasher.hash(rawToken), Instant.now().minusSeconds(1));
        when(passwordResetTokenRepository.findByTokenHash(tokenHasher.hash(rawToken)))
                .thenReturn(Optional.of(resetToken));

        assertThatThrownBy(() -> authService.resetPassword(
                new ResetPasswordRequest(rawToken, "new-password")))
                .isInstanceOf(InvalidTokenException.class);
        verify(userRepository, never()).findById(any(UUID.class));
    }
}
