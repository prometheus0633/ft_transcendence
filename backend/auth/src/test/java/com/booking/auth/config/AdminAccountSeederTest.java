package com.booking.auth.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.booking.auth.entity.Role;
import com.booking.auth.entity.User;
import com.booking.auth.repository.UserRepository;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

class AdminAccountSeederTest {
    private final UserRepository users = mock(UserRepository.class);
    private final PasswordEncoder encoder = new BCryptPasswordEncoder(4);

    private AdminAccountSeeder seeder(String email, String password) {
        return new AdminAccountSeeder(users, encoder, email, password, "Ops");
    }

    @Test
    void createsAdminWhenMissing() {
        when(users.findByEmailIgnoreCase("admin@example.test")).thenReturn(Optional.empty());

        seeder("admin@example.test", "a-long-admin-password").run(null);

        ArgumentCaptor<User> saved = ArgumentCaptor.forClass(User.class);
        verify(users).save(saved.capture());
        assertThat(saved.getValue().getRole()).isEqualTo(Role.ADMIN);
        assertThat(saved.getValue().getDisplayName()).isEqualTo("Ops");
        assertThat(encoder.matches("a-long-admin-password", saved.getValue().getPasswordHash())).isTrue();
    }

    @Test
    void promotesExistingAccountAndRotatesPassword() {
        User existing = new User("admin@example.test", "Someone", encoder.encode("old-password-123"), Role.CLIENT);
        when(users.findByEmailIgnoreCase("admin@example.test")).thenReturn(Optional.of(existing));

        seeder("admin@example.test", "a-long-admin-password").run(null);

        assertThat(existing.getRole()).isEqualTo(Role.ADMIN);
        assertThat(encoder.matches("a-long-admin-password", existing.getPasswordHash())).isTrue();
        verify(users).save(existing);
    }

    @Test
    void leavesMatchingAdminUntouched() {
        User existing = new User("admin@example.test", "Ops", encoder.encode("a-long-admin-password"), Role.ADMIN);
        when(users.findByEmailIgnoreCase("admin@example.test")).thenReturn(Optional.of(existing));

        seeder("admin@example.test", "a-long-admin-password").run(null);

        verify(users, never()).save(any());
    }

    @Test
    void skipsWhenNotConfiguredOrPasswordTooShort() {
        seeder("", "a-long-admin-password").run(null);
        seeder("admin@example.test", "short").run(null);

        verify(users, never()).findByEmailIgnoreCase(any());
        verify(users, never()).save(any());
    }
}
