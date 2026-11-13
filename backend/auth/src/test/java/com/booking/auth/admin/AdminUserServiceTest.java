package com.booking.auth.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import com.booking.auth.dto.AdminUpdateUserRequest;
import com.booking.auth.entity.Role;
import com.booking.auth.entity.User;
import com.booking.auth.repository.RefreshTokenRepository;
import com.booking.auth.repository.UserRepository;
import com.booking.auth.service.LiveEventPublisher;
import java.lang.reflect.Field;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

class AdminUserServiceTest {
    private final UserRepository users = mock(UserRepository.class);
    private final RefreshTokenRepository tokens = mock(RefreshTokenRepository.class);
    private final LiveEventPublisher events = mock(LiveEventPublisher.class);
    private final AdminUserService service = new AdminUserService(users, tokens, events);
    private final UUID adminId = UUID.randomUUID();

    private User user(Role role) throws Exception {
        User u = new User(UUID.randomUUID() + "@example.test", "Some User", "hash", role);
        Field id = User.class.getDeclaredField("id");
        id.setAccessible(true);
        id.set(u, UUID.randomUUID());
        when(users.findById(u.getId())).thenReturn(Optional.of(u));
        return u;
    }

    @Test
    void changesRoleRevokesSessionsAndNotifies() throws Exception {
        User target = user(Role.CLIENT);
        var result = service.update(adminId, target.getId(), new AdminUpdateUserRequest(null, Role.MODERATOR));
        assertThat(result.role()).isEqualTo(Role.MODERATOR);
        verify(tokens).revokeAllForUser(eq(target.getId()), any());
        verify(events).publish(eq("user.role_changed"), any(), anyList(), anyList());
    }

    @Test
    void adminCannotChangeOwnRole() throws Exception {
        User self = user(Role.ADMIN);
        assertThatThrownBy(() -> service.update(self.getId(), self.getId(), new AdminUpdateUserRequest(null, Role.CLIENT)))
                .isInstanceOf(ResponseStatusException.class).hasMessageContaining("own role");
    }

    @Test
    void lastAdminCannotBeDemotedOrDeleted() throws Exception {
        User onlyAdmin = user(Role.ADMIN);
        when(users.countByRole(Role.ADMIN)).thenReturn(1L);
        assertThatThrownBy(() -> service.update(adminId, onlyAdmin.getId(), new AdminUpdateUserRequest(null, Role.CLIENT)))
                .hasMessageContaining("at least one administrator");
        assertThatThrownBy(() -> service.delete(adminId, onlyAdmin.getId()))
                .hasMessageContaining("at least one administrator");
        verify(users, never()).delete(any());
    }

    @Test
    void adminCannotDeleteThemselves() {
        assertThatThrownBy(() -> service.delete(adminId, adminId)).hasMessageContaining("own account");
    }

    @Test
    void deletesOtherUsersAndNotifies() throws Exception {
        User target = user(Role.OWNER);
        service.delete(adminId, target.getId());
        verify(users).delete(target);
        verify(events).publish(eq("user.deleted"), any(), anyList(), anyList());
    }

    @Test
    void renamesWithoutTouchingSessions() throws Exception {
        User target = user(Role.CLIENT);
        var result = service.update(adminId, target.getId(), new AdminUpdateUserRequest("  New Name ", null));
        assertThat(result.displayName()).isEqualTo("New Name");
        verify(tokens, never()).revokeAllForUser(any(), any());
    }
}
