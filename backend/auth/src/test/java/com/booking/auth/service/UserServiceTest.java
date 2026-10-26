package com.booking.auth.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.booking.auth.dto.UpdateProfileRequest;
import com.booking.auth.entity.Role;
import com.booking.auth.entity.User;
import com.booking.auth.exception.DisplayNameAlreadyUsedException;
import com.booking.auth.exception.InvalidDisplayNameException;
import com.booking.auth.repository.RefreshTokenRepository;
import com.booking.auth.repository.UserRepository;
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
class UserServiceTest {
    @Mock private UserRepository userRepository;
    @Mock private RefreshTokenRepository refreshTokenRepository;

    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();
    private UserService userService;
    private UUID userId;
    private User user;

    @BeforeEach
    void setUp() {
        userService = new UserService(userRepository, passwordEncoder, refreshTokenRepository);
        userId = UUID.randomUUID();
        user = new User("user@example.com", "Alice",
                passwordEncoder.encode("password123"), Role.CLIENT);
        setId(user, userId);
    }

    private void setId(User target, UUID id) {
        try {
            var field = User.class.getDeclaredField("id");
            field.setAccessible(true);
            field.set(target, id);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
    }

    private void givenUser() {
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
    }

    @Test
    void trimsDisplayNameAndAvatarUrl() {
        givenUser();
        when(userRepository.existsByDisplayNameIgnoreCase("Bob")).thenReturn(false);

        var result = userService.updateProfile(userId,
                new UpdateProfileRequest("  Bob  ", "  https://example.com/a.png  "));

        assertThat(result.displayName()).isEqualTo("Bob");
        assertThat(result.avatarUrl()).isEqualTo("https://example.com/a.png");
    }

    @Test
    void rejectsAnotherUsersDisplayName() {
        givenUser();
        when(userRepository.existsByDisplayNameIgnoreCase("Bob")).thenReturn(true);

        assertThatThrownBy(() -> userService.updateProfile(userId,
                new UpdateProfileRequest(" Bob ", null)))
                .isInstanceOf(DisplayNameAlreadyUsedException.class);
        assertThat(user.getDisplayName()).isEqualTo("Alice");
    }

    @Test
    void rejectsWhitespaceOnlyDisplayName() {
        givenUser();

        assertThatThrownBy(() -> userService.updateProfile(userId,
                new UpdateProfileRequest("   ", null)))
                .isInstanceOf(InvalidDisplayNameException.class);
        verify(userRepository, never()).existsByDisplayNameIgnoreCase(anyString());
    }

    @Test
    void rejectsDisplayNameThatIsTooShortAfterTrimming() {
        givenUser();

        assertThatThrownBy(() -> userService.updateProfile(userId,
                new UpdateProfileRequest(" ab ", null)))
                .isInstanceOf(InvalidDisplayNameException.class);
        assertThat(user.getDisplayName()).isEqualTo("Alice");
    }

    @Test
    void allowsCaseOnlyChangeOfOwnDisplayName() {
        givenUser();

        var result = userService.updateProfile(userId,
                new UpdateProfileRequest("ALICE", null));

        assertThat(result.displayName()).isEqualTo("ALICE");
        verify(userRepository, never()).existsByDisplayNameIgnoreCase(anyString());
    }

    @Test
    void clearsAvatarWhenBlank() {
        givenUser();
        user.setAvatarUrl("https://example.com/old.png");

        var result = userService.updateProfile(userId,
                new UpdateProfileRequest(null, "   "));

        assertThat(result.avatarUrl()).isNull();
    }
}
