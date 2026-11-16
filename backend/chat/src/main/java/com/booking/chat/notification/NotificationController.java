package com.booking.chat.notification;

import com.booking.chat.security.CurrentUser;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

/** The signed-in user's notification centre. */
@RestController
@RequestMapping("/api/notifications")
public class NotificationController {
    private final NotificationService notifications;
    private final CurrentUser currentUser;

    public NotificationController(NotificationService notifications, CurrentUser currentUser) {
        this.notifications = notifications;
        this.currentUser = currentUser;
    }

    @GetMapping
    public NotificationService.PageView list(@RequestParam(defaultValue = "false") boolean unread,
                                             @RequestParam(defaultValue = "0") int page,
                                             @RequestParam(defaultValue = "20") int size,
                                             Authentication auth) {
        return notifications.list(currentUser.id(auth), unread, page, size);
    }

    @PostMapping("/{id}/read")
    public NotificationService.View read(@PathVariable UUID id, Authentication auth) {
        return notifications.markRead(currentUser.id(auth), id);
    }

    @PostMapping("/read-all")
    public Map<String, Integer> readAll(Authentication auth) {
        return Map.of("updated", notifications.markAllRead(currentUser.id(auth)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id, Authentication auth) {
        notifications.delete(currentUser.id(auth), id);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping
    public Map<String, Integer> clear(Authentication auth) {
        return Map.of("deleted", notifications.clear(currentUser.id(auth)));
    }
}
