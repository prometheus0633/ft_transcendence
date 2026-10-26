package com.booking.auth.service;

import com.booking.auth.dto.ChangePasswordRequest;
import com.booking.auth.dto.UpdateProfileRequest;
import com.booking.auth.dto.UserResponse;
import com.booking.auth.entity.User;
import com.booking.auth.exception.DisplayNameAlreadyUsedException;
import com.booking.auth.exception.InvalidCredentialsException;
import com.booking.auth.exception.InvalidDisplayNameException;
import com.booking.auth.repository.UserRepository;
import com.booking.auth.repository.RefreshTokenRepository;
import java.time.Instant;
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

    public UserService(UserRepository userRepository, PasswordEncoder passwordEncoder,
                       RefreshTokenRepository refreshTokenRepository) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.refreshTokenRepository = refreshTokenRepository;
    }

    @Transactional(readOnly = true)
    public UserResponse getById(UUID id) {
        return UserResponse.from(require(id));
    }

    @Transactional
    public UserResponse updateProfile(UUID id, UpdateProfileRequest request) {
        User user = require(id);
        if (request.displayName() != null) {
            String displayName = request.displayName().trim();
            if (displayName.length() < 3) {
                throw new InvalidDisplayNameException();
            }
            // A case-only change of the user's own name is allowed; any other
            // collision must stay a 409 instead of leaking a database error.
            if (!displayName.equalsIgnoreCase(user.getDisplayName())
                    && userRepository.existsByDisplayNameIgnoreCase(displayName)) {
                throw new DisplayNameAlreadyUsedException();
            }
            user.setDisplayName(displayName);
        }
        if (request.avatarUrl() != null) {
            user.setAvatarUrl(request.avatarUrl().isBlank() ? null : request.avatarUrl().trim());
        }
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
    }

    private User require(UUID id) {
        // A valid token whose subject no longer exists is treated as unauthenticated.
        return userRepository.findById(id).orElseThrow(InvalidCredentialsException::new);
    }
}
