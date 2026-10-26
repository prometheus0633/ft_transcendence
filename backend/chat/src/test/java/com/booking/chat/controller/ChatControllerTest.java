package com.booking.chat.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.booking.chat.dto.ChatDtos;
import com.booking.chat.security.AuthenticatedUser;
import com.booking.chat.security.CurrentUser;
import com.booking.chat.service.ChatService;
import com.booking.chat.service.WsTicketService;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;

@ExtendWith(MockitoExtension.class)
class ChatControllerTest {
    @Mock private ChatService chat;
    @Mock private WsTicketService tickets;
    @Mock private CurrentUser currentUser;

    private ChatController controller;
    private UUID userId;
    private Authentication authentication;

    @BeforeEach
    void setUp() {
        controller = new ChatController(chat, tickets, currentUser);
        userId = UUID.randomUUID();
        authentication = new UsernamePasswordAuthenticationToken(
                new AuthenticatedUser(userId, "user@example.com", "CLIENT"), null);
    }

    @Test
    void listsConversationsForAuthenticatedUser() {
        when(currentUser.id(authentication)).thenReturn(userId);
        var page = new ChatDtos.Page<ChatDtos.Conversation>(List.of(), 0, 0, 0);
        when(chat.conversations(userId)).thenReturn(page);

        assertThat(controller.conversations(authentication)).isSameAs(page);
        verify(chat).conversations(userId);
    }

    @Test
    void createsConversationForAuthenticatedUser() {
        when(currentUser.id(authentication)).thenReturn(userId);
        UUID participantId = UUID.randomUUID();
        var created = new ChatDtos.Conversation(UUID.randomUUID(), null, "User " + participantId,
                null, null, null, 0);
        when(chat.createConversation(userId, participantId, null, null)).thenReturn(created);

        assertThat(controller.createConversation(
                new ChatDtos.CreateConversation(participantId, null), authentication)).isSameAs(created);
        verify(chat).createConversation(userId, participantId, null, null);
    }

    @Test
    void createsConversationByDisplayNameForAuthenticatedUser() {
        when(currentUser.id(authentication)).thenReturn(userId);
        var created = new ChatDtos.Conversation(UUID.randomUUID(), null, "Bob",
                null, null, null, 0);
        when(chat.createConversation(userId, null, "Bob", null)).thenReturn(created);

        assertThat(controller.createConversation(
                new ChatDtos.CreateConversation(null, "Bob", null), authentication)).isSameAs(created);
        verify(chat).createConversation(userId, null, "Bob", null);
    }

    @Test
    void clampsMessagePagingToSafeValues() {
        when(currentUser.id(authentication)).thenReturn(userId);
        UUID conversationId = UUID.randomUUID();
        var page = new ChatDtos.Page<ChatDtos.Message>(List.of(), 0, 0, 1);
        when(chat.messages(conversationId, userId, 0, 1)).thenReturn(page);

        assertThat(controller.messages(conversationId, -2, 0, authentication)).isSameAs(page);
        verify(chat).messages(conversationId, userId, 0, 1);
    }

    @Test
    void issuesOneTimeTicketForAuthenticatedPrincipal() {
        var principal = (AuthenticatedUser) authentication.getPrincipal();
        when(tickets.issue(principal)).thenReturn(new WsTicketService.IssuedTicket("ticket", 60));

        assertThat(controller.ticket(authentication))
                .isEqualTo(new ChatDtos.WsTicket("ticket", 60));
        verify(tickets).issue(principal);
    }
}
