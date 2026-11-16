package com.booking.auth.service;

import com.booking.auth.dto.ChangePasswordRequest;
import com.booking.auth.dto.PublicProfile;
import com.booking.auth.dto.UpdateProfileRequest;
import com.booking.auth.dto.UserResponse;
import com.booking.auth.entity.User;
import com.booking.auth.exception.InvalidCredentialsException;
import com.booking.auth.repository.UserRepository;
import com.booking.auth.repository.RefreshTokenRepository;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Profile and credential management for the currently authenticated user. */
@Service
public class UserService {
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final RefreshTokenRepository refreshTokenRepository;

    private final LiveEventPublisher liveEvents;

    public UserService(UserRepository userRepository, PasswordEncoder passwordEncoder,
                       RefreshTokenRepository refreshTokenRepository, LiveEventPublisher liveEvents) {
        this.liveEvents = liveEvents;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.refreshTokenRepository = refreshTokenRepository;
    }

    @Transactional(readOnly = true)
    public UserResponse getById(UUID id) {
        return UserResponse.from(require(id));
    }

    /**
     * Display names and avatars for a set of user ids, so screens like chat can
     * show who they are talking to without exposing email addresses.
     */
    @Transactional(readOnly = true)
    public List<PublicProfile> profiles(List<UUID> ids) {
        if (ids == null || ids.isEmpty()) {
            return List.of();
        }
        var unique = new LinkedHashSet<>(ids);
        unique.removeIf(java.util.Objects::isNull);
        if (unique.isEmpty()) {
            return List.of();
        }
        return userRepository.findAllById(unique).stream().map(PublicProfile::from).toList();
    }

    @Transactional
    public UserResponse updateProfile(UUID id, UpdateProfileRequest request) {
        User user = require(id);
        if (request.displayName() != null) {
            user.setDisplayName(request.displayName().trim());
        }
        if (request.avatarUrl() != null) {
            user.setAvatarUrl(request.avatarUrl().isBlank() ? null : request.avatarUrl().trim());
        }
        liveEvents.publish("user.updated", java.util.Map.of("userId", id, "name", user.getDisplayName()),
                java.util.List.of(id), java.util.List.of());
        return UserResponse.from(user);
    }

    @Transactional
    public void changePassword(UUID id, ChangePasswordRequest request) {
        User user = require(id);
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new InvalidCredentialsException();
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        refreshTokenRepository.revokeAllForUser(id, Instant.now());
        liveEvents.publish("user.password_changed", java.util.Map.of("userId", id),
                java.util.List.of(id), java.util.List.of());
    }

    private User require(UUID id) {
        // A valid token whose subject no longer exists is treated as unauthenticated.
        return userRepository.findById(id).orElseThrow(InvalidCredentialsException::new);
    }
}
