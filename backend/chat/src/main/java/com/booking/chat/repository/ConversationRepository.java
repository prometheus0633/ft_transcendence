package com.booking.chat.repository;

import com.booking.chat.entity.Conversation;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ConversationRepository extends JpaRepository<Conversation, UUID> {
    @Query("select c from Conversation c where c.participantOne = :user or c.participantTwo = :user order by c.createdAt desc")
    List<Conversation> findForUser(UUID user);
    @Query("select c from Conversation c where c.id = :id and (c.participantOne = :user or c.participantTwo = :user)")
    Optional<Conversation> findAccessible(UUID id, UUID user);
    @Query("""
            select c from Conversation c
            where ((c.participantOne = :first and c.participantTwo = :second)
                or (c.participantOne = :second and c.participantTwo = :first))
              and ((c.propertyId = :propertyId)
                or (c.propertyId is null and :propertyId is null))
            """)
    Optional<Conversation> findBetween(UUID first, UUID second, UUID propertyId);
}
