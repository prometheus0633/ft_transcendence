package com.booking.chat.repository;

import com.booking.chat.entity.ChatMessage;
import java.time.Instant;
import java.util.*;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, UUID> {
    Page<ChatMessage> findByConversationIdOrderByCreatedAtDesc(UUID conversationId, Pageable pageable);
    Optional<ChatMessage> findByConversationIdAndSenderIdAndClientMessageId(UUID conversationId, UUID senderId,
                                                                              String clientMessageId);
    Optional<ChatMessage> findTopByConversationIdOrderByCreatedAtDesc(UUID conversationId);
    long countByConversationIdAndSenderIdNotAndCreatedAtAfter(UUID conversationId, UUID senderId, Instant after);
    long countByConversationIdAndSenderIdNot(UUID conversationId, UUID senderId);

    java.util.List<ChatMessage> findBySenderIdOrderByCreatedAtAsc(UUID senderId);

    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.data.jpa.repository.Query("delete from ChatMessage m where m.senderId = :senderId")
    int deleteBySender(UUID senderId);
}
