package com.booking.chat.gdpr;

import com.booking.chat.entity.ChatMessage;
import com.booking.chat.entity.Conversation;
import com.booking.chat.notification.NotificationRepository;
import com.booking.chat.notification.NotificationService;
import com.booking.chat.repository.ChatMessageRepository;
import com.booking.chat.repository.ChatReadRepository;
import com.booking.chat.repository.ConversationRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/**
 * GDPR export and erasure of chat data, called by the auth service only
 * (not routed by nginx; requires the shared X-Service-Secret).
 *
 * <p>Export contains the user's conversations, every message they sent and
 * their notifications. Messages written by the other person are theirs, so
 * they are neither exported nor erased here.
 */
@RestController
@RequestMapping("/internal/gdpr/users/{userId}")
public class ChatGdprController {
    private static final Logger log = LoggerFactory.getLogger(ChatGdprController.class);

    private final ConversationRepository conversations;
    private final ChatMessageRepository messages;
    private final ChatReadRepository reads;
    private final NotificationRepository notificationRepository;
    private final NotificationService notifications;
    private final byte[] secret;

    public ChatGdprController(ConversationRepository conversations, ChatMessageRepository messages,
                              ChatReadRepository reads, NotificationRepository notificationRepository,
                              NotificationService notifications,
                              @Value("${chat.internal-events-secret}") String secret) {
        this.conversations = conversations;
        this.messages = messages;
        this.reads = reads;
        this.notificationRepository = notificationRepository;
        this.notifications = notifications;
        this.secret = secret.getBytes(StandardCharsets.UTF_8);
    }

    @GetMapping("/export")
    @Transactional(readOnly = true)
    public Map<String, Object> export(@RequestHeader(value = "X-Service-Secret", required = false) String s,
                                      @PathVariable UUID userId) {
        requireSecret(s);
        List<Map<String, Object>> convs = conversations.findForUser(userId).stream()
                .map(c -> describe(c, userId)).toList();
        List<Map<String, Object>> sent = messages.findBySenderIdOrderByCreatedAtAsc(userId).stream()
                .map(this::describe).toList();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("conversations", convs);
        out.put("messagesSent", sent);
        // A "new message" notification carries a snippet of the other person's
        // words; those are theirs, so the export keeps the notification but not the text.
        out.put("notifications", notifications.list(userId, false, 0, 50).items().stream()
                .map(n -> {
                    Map<String, Object> data = new LinkedHashMap<>(n.data());
                    data.remove("snippet");
                    Map<String, Object> row = new LinkedHashMap<>();
                    row.put("type", n.type());
                    row.put("data", data);
                    row.put("createdAt", String.valueOf(n.createdAt()));
                    row.put("read", n.read());
                    return row;
                }).toList());
        return out;
    }

    @PostMapping("/erase")
    @Transactional
    public Map<String, Object> erase(@RequestHeader(value = "X-Service-Secret", required = false) String s,
                                     @PathVariable UUID userId) {
        requireSecret(s);
        int deletedMessages = messages.deleteBySender(userId);
        int deletedReads = reads.deleteForUser(userId);
        int deletedNotifications = notificationRepository.deleteAllForUser(userId);
        log.info("gdpr_chat_erasure userId={} messages={} reads={} notifications={}",
                userId, deletedMessages, deletedReads, deletedNotifications);
        return Map.of("messagesDeleted", deletedMessages, "notificationsDeleted", deletedNotifications);
    }

    private void requireSecret(String provided) {
        if (provided == null || !MessageDigest.isEqual(secret, provided.getBytes(StandardCharsets.UTF_8))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Invalid service secret");
        }
    }

    private Map<String, Object> describe(Conversation c, UUID userId) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("conversationId", c.getId());
        row.put("withUserId", userId.equals(c.getParticipantOne()) ? c.getParticipantTwo() : c.getParticipantOne());
        row.put("aboutPropertyId", c.getPropertyId());
        row.put("startedAt", String.valueOf(c.getCreatedAt()));
        return row;
    }

    private Map<String, Object> describe(ChatMessage m) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("conversationId", m.getConversationId());
        row.put("text", m.getBody());
        row.put("sentAt", String.valueOf(m.getCreatedAt()));
        return row;
    }
}
