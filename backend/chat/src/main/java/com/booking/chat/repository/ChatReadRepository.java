package com.booking.chat.repository;

import com.booking.chat.entity.ChatRead;
import com.booking.chat.entity.ChatRead.ChatReadId;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ChatReadRepository extends JpaRepository<ChatRead, ChatReadId> {}
