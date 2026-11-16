package com.booking.chat.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.*;

import com.booking.chat.notification.AuthDirectoryClient;
import com.booking.chat.notification.NotificationService;
import com.booking.chat.websocket.ChatWebSocketHandler;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

class InternalEventControllerTest {
    private final ChatWebSocketHandler sockets = mock(ChatWebSocketHandler.class);
    private final NotificationService notifications = mock(NotificationService.class);
    private final AuthDirectoryClient directory = mock(AuthDirectoryClient.class);
    private final InternalEventController controller = new InternalEventController(sockets, notifications, directory, "s3cret");
    private final InternalEventController.LiveEvent event = new InternalEventController.LiveEvent(
            "booking.created", Map.of("bookingId", "b1"), List.of(UUID.randomUUID()), List.of("ADMIN"), false);

    @Test
    void rejectsMissingOrWrongSecret() {
        assertThatThrownBy(() -> controller.publish(null, event)).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> controller.publish("nope", event)).isInstanceOf(ResponseStatusException.class);
        verifyNoInteractions(sockets, notifications);
    }

    @Test
    void rejectsMalformedEventNames() {
        var bad = new InternalEventController.LiveEvent("<script>", Map.of(), List.of(), List.of(), true);
        assertThatThrownBy(() -> controller.publish("s3cret", bad)).isInstanceOf(ResponseStatusException.class);
    }

    @Test
    void forwardsValidEventsToTheSocketHub() {
        when(sockets.pushEvent(eq("booking.created"), any(), any(), any(), anyBoolean())).thenReturn(2);
        when(notifications.notify(eq("booking.created"), any(), any(), any(), isNull())).thenReturn(3);
        assertThat(controller.publish("s3cret", event)).containsEntry("reached", 2).containsEntry("stored", 3);
    }

    @Test
    void accountEventsRefreshTheRoleDirectory() {
        controller.publish("s3cret", new InternalEventController.LiveEvent(
                "user.role_changed", Map.of(), List.of(), List.of("ADMIN"), false));
        verify(directory).invalidate();
        controller.publish("s3cret", event);
        verify(directory, times(1)).invalidate();
    }
}
