package com.booking.auth.service;

import com.booking.auth.config.AuthProperties;
import com.booking.auth.dto.AuthResponse;
import com.booking.auth.dto.LoginRequest;
import com.booking.auth.dto.RecoveryRequest;
import com.booking.auth.dto.RefreshResponse;
import com.booking.auth.dto.RegisterRequest;
import com.booking.auth.dto.ResetPasswordRequest;
import com.booking.auth.dto.UserResponse;
import com.booking.auth.entity.PasswordResetToken;
import com.booking.auth.entity.RefreshToken;
import com.booking.auth.entity.User;
import com.booking.auth.entity.AuthExchangeCode;
import com.booking.auth.exception.EmailAlreadyUsedException;
import com.booking.auth.exception.InvalidCredentialsException;
import com.booking.auth.exception.InvalidTokenException;
import com.booking.auth.repository.PasswordResetTokenRepository;
import com.booking.auth.repository.RefreshTokenRepository;
import com.booking.auth.repository.UserRepository;
import com.booking.auth.repository.AuthExchangeCodeRepository;
import com.booking.auth.security.JwtService;
import com.booking.auth.security.TokenHasher;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;
import com.booking.auth.notification.PasswordResetNotifier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Authentication use cases: registration, login, refresh-token rotation,
 * logout, and password-recovery initiation.
 *
 * <p>Refresh tokens are opaque, hashed at rest, and rotated on every refresh
 * so a stolen token is usable at most once before detection.
 */
@Service
public class AuthService {
    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    private static final long RESET_TTL_SECONDS = 3600;

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordResetTokenRepository passwordResetTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final TokenHasher tokenHasher;
    private final AuthProperties authProperties;
    private final PasswordResetNotifier passwordResetNotifier;
    private final AuthExchangeCodeRepository exchangeCodeRepository;

    public AuthService(UserRepository userRepository,
                       RefreshTokenRepository refreshTokenRepository,
                       PasswordResetTokenRepository passwordResetTokenRepository,
                       PasswordEncoder passwordEncoder,
                       JwtService jwtService,
                       TokenHasher tokenHasher,
                       AuthProperties authProperties) {
        this(userRepository, refreshTokenRepository, passwordResetTokenRepository,
                passwordEncoder, jwtService, tokenHasher, authProperties,
                (PasswordResetNotifier) null);
    }

    public AuthService(UserRepository userRepository,
                       RefreshTokenRepository refreshTokenRepository,
                       PasswordResetTokenRepository passwordResetTokenRepository,
                       PasswordEncoder passwordEncoder,
                       JwtService jwtService,
                       TokenHasher tokenHasher,
                       AuthProperties authProperties,
                       PasswordResetNotifier passwordResetNotifier) {
        this(userRepository, refreshTokenRepository, passwordResetTokenRepository,
                passwordEncoder, jwtService, tokenHasher, authProperties,
                passwordResetNotifier, null);
    }

    public AuthService(UserRepository userRepository,
                       RefreshTokenRepository refreshTokenRepository,
                       PasswordResetTokenRepository passwordResetTokenRepository,
                       PasswordEncoder passwordEncoder, JwtService jwtService,
                       TokenHasher tokenHasher, AuthProperties authProperties,
                       PasswordResetNotifier passwordResetNotifier,
                       AuthExchangeCodeRepository exchangeCodeRepository) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordResetTokenRepository = passwordResetTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.tokenHasher = tokenHasher;
        this.authProperties = authProperties;
        this.passwordResetNotifier = passwordResetNotifier;
        this.exchangeCodeRepository = exchangeCodeRepository;
    }

    @Autowired
    public AuthService(UserRepository userRepository,
                       RefreshTokenRepository refreshTokenRepository,
                       PasswordResetTokenRepository passwordResetTokenRepository,
                       PasswordEncoder passwordEncoder,
                       JwtService jwtService,
                       TokenHasher tokenHasher,
                       AuthProperties authProperties,
                       ObjectProvider<PasswordResetNotifier> passwordResetNotifier,
                       AuthExchangeCodeRepository exchangeCodeRepository) {
        this(userRepository, refreshTokenRepository, passwordResetTokenRepository,
                passwordEncoder, jwtService, tokenHasher, authProperties,
                passwordResetNotifier.getIfAvailable(), exchangeCodeRepository);
    }

    /** Result bundle: the API response plus the raw refresh token for the cookie. */
    public record AuthResult(AuthResponse response, String refreshToken) {
    }

    /** Finds by immutable Google subject, or links a verified Google email. */
    @Transactional
    public String googleLogin(String subject, String email, String name, String picture) {
        if (exchangeCodeRepository == null) throw new IllegalStateException("OAuth exchange storage unavailable");
        User user = userRepository.findByGoogleSubject(subject).orElseGet(() ->
                userRepository.findByEmailIgnoreCase(normalizeEmail(email)).orElseGet(() -> {
                    User created = new User(normalizeEmail(email),
                            name == null || name.isBlank() ? email : name.trim(),
                            passwordEncoder.encode(tokenHasher.generateToken()), com.booking.auth.entity.Role.CLIENT);
                    return userRepository.save(created);
                }));
        if (user.getGoogleSubject() == null) user.setGoogleSubject(subject);
        if (picture != null && !picture.isBlank()) user.setAvatarUrl(picture);
        String rawCode = tokenHasher.generateToken();
        exchangeCodeRepository.save(new AuthExchangeCode(user.getId(), tokenHasher.hash(rawCode),
                Instant.now().plusSeconds(120)));
        return rawCode;
    }

    @Transactional
    public AuthResult exchange(String rawCode) {
        if (exchangeCodeRepository == null || rawCode == null || rawCode.isBlank())
            throw new InvalidTokenException();
        AuthExchangeCode code = exchangeCodeRepository.findByCodeHash(tokenHasher.hash(rawCode))
                .orElseThrow(InvalidTokenException::new);
        if (!code.consume(Instant.now())) throw new InvalidTokenException();
        User user = userRepository.findById(code.getUserId()).orElseThrow(InvalidTokenException::new);
        return issueTokens(user);
    }

    @Transactional
    public AuthResult register(RegisterRequest request) {
        String email = normalizeEmail(request.email());
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new EmailAlreadyUsedException();
        }

        User user = new User(
                email,
                request.displayName().trim(),
                passwordEncoder.encode(request.password()),
                request.role()
        );
        user = userRepository.save(user);
        return issueTokens(user);
    }

    @Transactional
    public AuthResult login(LoginRequest request) {
        User user = userRepository.findByEmailIgnoreCase(normalizeEmail(request.email()))
                .orElseThrow(InvalidCredentialsException::new);

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new InvalidCredentialsException();
        }
        return issueTokens(user);
    }

    /**
     * Rotates a refresh token: the presented token is revoked and a new one is
     * issued alongside a fresh access token.
     */
    @Transactional
    public AuthResult refresh(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw new InvalidTokenException();
        }
        Instant now = Instant.now();
        RefreshToken stored = refreshTokenRepository.findByTokenHash(tokenHasher.hash(rawRefreshToken))
                .orElseThrow(InvalidTokenException::new);
        if (!stored.isActive(now)) {
            throw new InvalidTokenException();
        }
        User user = userRepository.findById(stored.getUserId())
                .orElseThrow(InvalidTokenException::new);

        stored.revoke(now);
        return issueTokens(user);
    }

    @Transactional
    public void logout(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            return;
        }
        refreshTokenRepository.findByTokenHash(tokenHasher.hash(rawRefreshToken))
                .ifPresent(token -> token.revoke(Instant.now()));
    }

    /**
     * Initiates password recovery. Always succeeds from the caller's point of
     * view to avoid leaking which emails are registered; a reset token is only
     * created when the account exists.
     */
    @Transactional
    public void requestPasswordRecovery(RecoveryRequest request) {
        String email = normalizeEmail(request.email());
        userRepository.findByEmailIgnoreCase(email).ifPresent(user -> {
            Instant now = Instant.now();
            passwordResetTokenRepository.invalidateAllForUser(user.getId(), now);
            String rawToken = tokenHasher.generateToken();
            passwordResetTokenRepository.save(new PasswordResetToken(
                    user.getId(),
                    tokenHasher.hash(rawToken),
                    now.plusSeconds(RESET_TTL_SECONDS)));
            deliverAfterCommit(user, rawToken);
        });
    }

    /**
     * Hands the mail off after the transaction commits: a slow or unavailable
     * mail server must not hold the database transaction open, roll back the
     * freshly created token, or turn the request into a 5xx that would reveal
     * whether the address is registered.
     */
    private void deliverAfterCommit(User user, String rawToken) {
        if (passwordResetNotifier == null) {
            log.warn("Password recovery requested but no mail provider is configured "
                    + "(set AUTH_MAIL_PROVIDER to smtp or gmail)");
            return;
        }
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            deliver(user, rawToken);
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                deliver(user, rawToken);
            }
        });
    }

    private void deliver(User user, String rawToken) {
        try {
            passwordResetNotifier.send(user, rawToken);
        } catch (RuntimeException ex) {
            // Logged without the recipient address: user ids are enough to
            // correlate with the mail provider's own logs.
            log.error("Password recovery email could not be delivered for user {}",
                    user.getId(), ex);
        }
    }

    /** Validates and consumes a recovery token while changing the password. */
    @Transactional
    public void resetPassword(ResetPasswordRequest request) {
        if (request.token() == null || request.token().isBlank()) {
            throw new InvalidTokenException();
        }
        Instant now = Instant.now();
        PasswordResetToken resetToken = passwordResetTokenRepository
                .findByTokenHash(tokenHasher.hash(request.token()))
                .orElseThrow(InvalidTokenException::new);
        if (!resetToken.isUsable(now)) {
            throw new InvalidTokenException();
        }
        User user = userRepository.findById(resetToken.getUserId())
                .orElseThrow(InvalidTokenException::new);
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        resetToken.markUsed(now);
        refreshTokenRepository.revokeAllForUser(user.getId(), now);
        log.info("Password reset completed for user {}", user.getId());
    }

    private AuthResult issueTokens(User user) {
        String accessToken = jwtService.generateAccessToken(user);
        String rawRefreshToken = tokenHasher.generateToken();
        Instant expiresAt = Instant.now().plusSeconds(authProperties.refreshTtlSeconds());
        refreshTokenRepository.save(new RefreshToken(
                user.getId(), tokenHasher.hash(rawRefreshToken), expiresAt));

        AuthResponse response = new AuthResponse(
                accessToken, jwtService.accessTtlSeconds(), UserResponse.from(user));
        return new AuthResult(response, rawRefreshToken);
    }

    public RefreshResponse toRefreshResponse(AuthResponse response) {
        return new RefreshResponse(response.accessToken(), response.expiresIn());
    }

    private String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
