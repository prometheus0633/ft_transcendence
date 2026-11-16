package com.booking.chat.controller;

import com.booking.chat.websocket.ChatWebSocketHandler;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/**
 * Service-to-service entry point for real-time domain events. Booking and
 * property call it after a change commits; the event is pushed over the
 * WebSocket to the affected users. Not routed by the nginx gateway, and every
 * call must carry the shared {@code X-Service-Secret}.
 */
@RestController
@RequestMapping("/internal/events")
public class InternalEventController {
    private static final Logger log = LoggerFactory.getLogger(InternalEventController.class);

    private final ChatWebSocketHandler sockets;
    private final com.booking.chat.notification.NotificationService notifications;
    private final com.booking.chat.notification.AuthDirectoryClient directory;
    private final byte[] secret;

    public InternalEventController(ChatWebSocketHandler sockets,
                                   com.booking.chat.notification.NotificationService notifications,
                                   com.booking.chat.notification.AuthDirectoryClient directory,
                                   @Value("${chat.internal-events-secret}") String secret) {
        this.sockets = sockets;
        this.notifications = notifications;
        this.directory = directory;
        this.secret = secret.getBytes(StandardCharsets.UTF_8);
    }

    public record LiveEvent(String event, Map<String, Object> data, List<UUID> userIds,
                            List<String> roles, boolean everyone) {}

    @PostMapping
    public Map<String, Object> publish(@RequestHeader(value = "X-Service-Secret", required = false) String provided,
                                       @RequestBody LiveEvent body) {
        if (provided == null || !MessageDigest.isEqual(secret, provided.getBytes(StandardCharsets.UTF_8))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Invalid service secret");
        }
        if (body == null || body.event() == null || !body.event().matches("[a-z]+\\.[a-z_]+")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "event must look like 'booking.created'");
        }
        // Who holds which role may have just changed: never notify from a stale list.
        if (body.event().startsWith("user.")) directory.invalidate();
        int reached = sockets.pushEvent(body.event(), body.data(), body.userIds(), body.roles(), body.everyone());
        // Targeted events (users and/or roles) also become stored notifications;
        // "everyone" alone (catalogue refreshes) is live-only.
        int stored = notifications.notify(body.event(), body.data(), body.userIds(), body.roles(), null);
        log.info("live_event event={} reached={} stored={}", body.event(), reached, stored);
        return Map.of("reached", reached, "stored", stored);
    }
}
