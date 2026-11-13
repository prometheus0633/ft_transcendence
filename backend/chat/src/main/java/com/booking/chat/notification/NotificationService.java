package com.booking.chat.notification;

import com.booking.chat.websocket.ChatWebSocketHandler;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Lazy;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

/**
 * Stores one notification per recipient and pushes it live over the user's
 * WebSocket sessions. The text is rendered by the frontend from {@code type}
 * and {@code data}, so it is translated into the reader's language.
 */
@Service
public class NotificationService {
    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);
    private static final TypeReference<Map<String, Object>> MAP = new TypeReference<>() {};

    private final NotificationRepository repository;
    private final AuthDirectoryClient directory;
    private final ChatWebSocketHandler sockets;
    private final ObjectMapper mapper;

    public NotificationService(NotificationRepository repository, AuthDirectoryClient directory,
                               @Lazy ChatWebSocketHandler sockets, ObjectMapper mapper) {
        this.repository = repository;
        this.directory = directory;
        this.sockets = sockets;
        this.mapper = mapper;
    }

    public record View(UUID id, String type, Map<String, Object> data, Instant createdAt, boolean read) {}

    public record PageView(List<View> items, long total, long unreadCount, int page, int size) {}

    /** Recipients are the listed users plus everyone holding one of the roles. */
    @Transactional
    public int notify(String type, Map<String, Object> data, Collection<UUID> userIds,
                      Collection<String> roles, String groupKey) {
        Set<UUID> recipients = new LinkedHashSet<>();
        if (userIds != null) userIds.stream().filter(java.util.Objects::nonNull).forEach(recipients::add);
        recipients.addAll(directory.idsWithRoles(roles));
        if (recipients.isEmpty()) return 0;

        String json = toJson(data);
        List<Notification> saved = new ArrayList<>();
        for (UUID userId : recipients) {
            Notification notification = groupKey == null ? null
                    : repository.findFirstByUserIdAndGroupKeyAndReadAtIsNull(userId, groupKey).orElse(null);
            if (notification != null) {
                notification.refresh(json);
            } else {
                notification = new Notification(userId, type, json, groupKey);
            }
            saved.add(repository.save(notification));
        }
        afterCommit(() -> saved.forEach(n -> sockets.pushToUser(n.getUserId(),
                Map.of("type", "notification", "notification", view(n)))));
        log.info("notification_created type={} recipients={}", type, saved.size());
        return saved.size();
    }

    @Transactional(readOnly = true)
    public PageView list(UUID userId, boolean unreadOnly, int page, int size) {
        PageRequest request = PageRequest.of(Math.max(page, 0), Math.max(1, Math.min(size, 50)));
        Page<Notification> result = unreadOnly
                ? repository.findByUserIdAndReadAtIsNullOrderByCreatedAtDesc(userId, request)
                : repository.findByUserIdOrderByCreatedAtDesc(userId, request);
        return new PageView(result.getContent().stream().map(this::view).toList(), result.getTotalElements(),
                repository.countByUserIdAndReadAtIsNull(userId), result.getNumber(), result.getSize());
    }

    @Transactional
    public View markRead(UUID userId, UUID id) {
        Notification notification = own(userId, id);
        notification.markRead();
        return view(notification);
    }

    @Transactional
    public int markAllRead(UUID userId) {
        return repository.markAllRead(userId, Instant.now());
    }

    @Transactional
    public void delete(UUID userId, UUID id) {
        repository.delete(own(userId, id));
    }

    @Transactional
    public int clear(UUID userId) {
        return repository.deleteAllForUser(userId);
    }

    private Notification own(UUID userId, UUID id) {
        return repository.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Notification not found"));
    }

    View view(Notification n) {
        Map<String, Object> data;
        try {
            data = mapper.readValue(n.getData(), MAP);
        } catch (Exception ex) {
            data = Map.of();
        }
        return new View(n.getId(), n.getType(), data, n.getCreatedAt(), n.getReadAt() != null);
    }

    private String toJson(Map<String, Object> data) {
        try {
            return mapper.writeValueAsString(data == null ? Map.of() : data);
        } catch (Exception ex) {
            return "{}";
        }
    }

    private static void afterCommit(Runnable action) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    action.run();
                }
            });
        } else {
            action.run();
        }
    }
}
