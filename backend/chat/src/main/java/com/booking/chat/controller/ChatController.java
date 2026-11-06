package com.booking.chat.controller;

import com.booking.chat.dto.ChatDtos;
import com.booking.chat.entity.ChatMessage;
import com.booking.chat.entity.Conversation;
import com.booking.chat.security.*;
import com.booking.chat.service.*;
import com.booking.chat.websocket.ChatWebSocketHandler;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class ChatController {
    private final ChatService chat;
    private final WsTicketService tickets;
    private final CurrentUser currentUser;
    private final ChatWebSocketHandler sockets;
    public ChatController(ChatService chat, WsTicketService tickets, CurrentUser currentUser,
                          ChatWebSocketHandler sockets) {
        this.chat = chat; this.tickets = tickets; this.currentUser = currentUser;
        this.sockets = sockets;
    }

    @GetMapping("/conversations")
    public ChatDtos.Page<ChatDtos.Conversation> conversations(Authentication auth) {
        return chat.conversations(currentUser.id(auth));
    }

    @PostMapping("/conversations")
    public ChatDtos.Conversation createConversation(
            @RequestBody ChatDtos.CreateConversation request, Authentication auth) {
        return chat.createConversation(currentUser.id(auth), request.participantId(), request.propertyId());
    }

    @GetMapping("/conversations/{id}/messages")
    public ChatDtos.Page<ChatDtos.Message> messages(@PathVariable UUID id,
                                                     @RequestParam(defaultValue = "0") int page,
                                                     @RequestParam(defaultValue = "50") int size,
                                                     Authentication auth) {
        return chat.messages(id, currentUser.id(auth), Math.max(page, 0), Math.max(size, 1));
    }

    @PostMapping("/conversations/{id}/messages")
    public ChatDtos.Message send(@PathVariable UUID id,
                                 @RequestBody ChatDtos.SendMessage request,
                                 Authentication auth) {
        UUID userId = currentUser.id(auth);
        Conversation conversation = chat.requireConversation(id, userId);
        ChatMessage message = chat.saveMessage(
                id, userId, request.body(), request.clientMessageId());
        sockets.broadcast(message, conversation);
        return chat.message(message);
    }

    @PostMapping("/conversations/{id}/read")
    public void read(@PathVariable UUID id, Authentication auth) {
        chat.markRead(id, currentUser.id(auth));
    }

    @PostMapping("/chat/ws-ticket")
    public ChatDtos.WsTicket ticket(Authentication auth) {
        var ticket = tickets.issue((AuthenticatedUser) auth.getPrincipal());
        return new ChatDtos.WsTicket(ticket.value(), ticket.expiresIn());
    }
}
