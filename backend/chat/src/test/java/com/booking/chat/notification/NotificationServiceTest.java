package com.booking.chat.notification;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import com.booking.chat.websocket.ChatWebSocketHandler;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

class NotificationServiceTest {
    private final NotificationRepository repository = mock(NotificationRepository.class);
    private final AuthDirectoryClient directory = mock(AuthDirectoryClient.class);
    private final ChatWebSocketHandler sockets = mock(ChatWebSocketHandler.class);
    private final NotificationService service =
            new NotificationService(repository, directory, sockets, new ObjectMapper());

    {
        when(repository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));
    }

    @Test
    void storesOnePerRecipientIncludingRoleMembersWithoutDuplicates() {
        UUID owner = UUID.randomUUID(), admin = UUID.randomUUID();
        when(directory.idsWithRoles(List.of("ADMIN"))).thenReturn(List.of(admin, owner));

        int stored = service.notify("property.approved", Map.of("title", "Riad"), List.of(owner), List.of("ADMIN"), null);

        assertThat(stored).isEqualTo(2);
        verify(repository, times(2)).save(any(Notification.class));
        verify(sockets).pushToUser(eq(owner), anyMap());
        verify(sockets).pushToUser(eq(admin), anyMap());
    }

    @Test
    void groupedNotificationsAreRefreshedNotDuplicated() {
        UUID user = UUID.randomUUID();
        Notification existing = new Notification(user, "message.created", "{\"snippet\":\"old\"}", "conversation:1");
        when(repository.findFirstByUserIdAndGroupKeyAndReadAtIsNull(user, "conversation:1")).thenReturn(Optional.of(existing));

        service.notify("message.created", Map.of("snippet", "new"), List.of(user), List.of(), "conversation:1");

        assertThat(existing.getData()).contains("new");
        verify(repository).save(existing);
    }

    @Test
    void nothingStoredWithoutTargets() {
        assertThat(service.notify("availability.changed", Map.of(), List.of(), List.of(), null)).isZero();
        verifyNoInteractions(sockets);
    }

    @Test
    void usersCanOnlyTouchTheirOwnNotifications() {
        UUID me = UUID.randomUUID(), someoneElses = UUID.randomUUID();
        when(repository.findByIdAndUserId(someoneElses, me)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.markRead(me, someoneElses)).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> service.delete(me, someoneElses)).isInstanceOf(ResponseStatusException.class);
        verify(repository, never()).delete(any());
    }
}
