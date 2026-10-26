package com.booking.chat.service;

import com.booking.chat.dto.ChatDtos;
import com.booking.chat.entity.*;
import com.booking.chat.repository.*;
import com.booking.chat.security.IdentityGrpcClient;
import java.time.Instant;
import java.util.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ChatService {
    private final ConversationRepository conversations;
    private final ChatMessageRepository messages;
    private final ChatReadRepository reads;
    private final IdentityGrpcClient identityClient;

    public ChatService(ConversationRepository conversations,
                       ChatMessageRepository messages,
                       ChatReadRepository reads) {
        this(conversations, messages, reads, null);
    }

    @Autowired
    public ChatService(ConversationRepository conversations,
                       ChatMessageRepository messages,
                       ChatReadRepository reads,
                       @Autowired(required = false) IdentityGrpcClient identityClient) {
        this.conversations = conversations;
        this.messages = messages;
        this.reads = reads;
        this.identityClient = identityClient;
    }

    @Transactional(readOnly = true)
    public ChatDtos.Page<ChatDtos.Conversation> conversations(UUID user) {
        var items = conversations.findForUser(user).stream().map(c -> {
            var last = messages.findTopByConversationIdOrderByCreatedAtDesc(c.getId()).orElse(null);
            long unread = calculateUnread(c.getId(), user);
            UUID peerId = peer(c, user);
            var peerProfile = identityClient != null ? identityClient.getUserById(peerId).orElse(null) : null;
            String peerName = (peerProfile != null && peerProfile.displayName() != null && !peerProfile.displayName().isBlank())
                    ? peerProfile.displayName()
                    : "User " + peerId;
            String peerAvatar = peerProfile != null ? peerProfile.avatarUrl() : null;
            return new ChatDtos.Conversation(c.getId(), c.getPropertyId(), peerName,
                    peerAvatar, last == null ? null : last.getBody(), last == null ? null : last.getCreatedAt(), unread);
        }).toList();
        return new ChatDtos.Page<>(items, items.size(), 0, items.size());
    }

    @Transactional
    public ChatDtos.Conversation createConversation(UUID user, UUID participant, UUID propertyId) {
        return createConversation(user, participant, null, propertyId);
    }

    @Transactional
    public ChatDtos.Conversation createConversation(UUID user, UUID participant, String displayName, UUID propertyId) {
        UUID targetParticipant = participant;
        String resolvedPeerName = null;
        String resolvedAvatarUrl = null;

        if (displayName != null && !displayName.isBlank()) {
            if (identityClient == null) {
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Auth identity service unavailable");
            }
            var profile = identityClient.getUserByDisplayName(displayName.trim())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                            "User with display name '" + displayName + "' not found"));
            targetParticipant = profile.id();
            resolvedPeerName = profile.displayName();
            resolvedAvatarUrl = profile.avatarUrl();
        }

        if (targetParticipant == null || targetParticipant.equals(user)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "A conversation requires a different participant");
        }

        final UUID finalParticipant = targetParticipant;
        var conversation = conversations.findBetween(user, finalParticipant, propertyId)
                .orElseGet(() -> conversations.save(new Conversation(user, finalParticipant, propertyId)));
        var last = messages.findTopByConversationIdOrderByCreatedAtDesc(conversation.getId()).orElse(null);
        long unread = calculateUnread(conversation.getId(), user);

        if (resolvedPeerName == null) {
            UUID peerId = peer(conversation, user);
            var peerProfile = identityClient != null ? identityClient.getUserById(peerId).orElse(null) : null;
            resolvedPeerName = (peerProfile != null && peerProfile.displayName() != null && !peerProfile.displayName().isBlank())
                    ? peerProfile.displayName()
                    : "User " + peerId;
            resolvedAvatarUrl = peerProfile != null ? peerProfile.avatarUrl() : null;
        }

        return new ChatDtos.Conversation(conversation.getId(), conversation.getPropertyId(),
                resolvedPeerName, resolvedAvatarUrl,
                last == null ? null : last.getBody(),
                last == null ? null : last.getCreatedAt(), unread);
    }

    @Transactional(readOnly = true)
    public ChatDtos.Page<ChatDtos.Message> messages(UUID id, UUID user, int page, int size) {
        requireConversation(id, user);
        var result = messages.findByConversationIdOrderByCreatedAtDesc(id, PageRequest.of(page, Math.min(size, 100)));
        var items = result.getContent().stream().sorted(Comparator.comparing(ChatMessage::getCreatedAt))
                .map(this::message).toList();
        return new ChatDtos.Page<>(items, result.getTotalElements(), result.getNumber(), result.getSize());
    }

    @Transactional
    public ChatMessage saveMessage(UUID conversationId, UUID user, String body, String clientMessageId) {
        requireConversation(conversationId, user);
        if (body == null || body.isBlank() || body.length() > 4000)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Message body must contain 1-4000 characters");
        if (clientMessageId != null) {
            var existing = messages.findByConversationIdAndSenderIdAndClientMessageId(conversationId, user, clientMessageId);
            if (existing.isPresent()) return existing.get();
        }
        return messages.save(new ChatMessage(conversationId, user, body.trim(), clientMessageId));
    }

    @Transactional
    public void markRead(UUID conversationId, UUID user) {
        requireConversation(conversationId, user);
        var id = new ChatRead.ChatReadId(conversationId, user);
        var read = reads.findById(id).orElseGet(() -> new ChatRead(conversationId, user));
        read.touch();
        reads.save(read);
    }

    @Transactional(readOnly = true)
    public Conversation getConversation(UUID id) {
        return conversations.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Conversation not found"));
    }

    public Conversation requireConversation(UUID id, UUID user) {
        return conversations.findAccessible(id, user)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Conversation not found"));
    }

    private long calculateUnread(UUID conversationId, UUID user) {
        var id = new ChatRead.ChatReadId(conversationId, user);
        var readOpt = reads.findById(id);
        if (readOpt.isPresent()) {
            return messages.countByConversationIdAndSenderIdNotAndCreatedAtAfter(
                    conversationId, user, readOpt.get().getReadAt());
        }
        return messages.countByConversationIdAndSenderIdNot(conversationId, user);
    }

    private UUID peer(Conversation c, UUID user) {
        return user.equals(c.getParticipantOne()) ? c.getParticipantTwo() : c.getParticipantOne();
    }

    public ChatDtos.Message message(ChatMessage m) {
        return new ChatDtos.Message(m.getId(), m.getConversationId(), m.getSenderId(), m.getBody(),
                m.getCreatedAt(), m.getClientMessageId());
    }
}
