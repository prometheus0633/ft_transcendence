package com.booking.chat.websocket;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import com.booking.chat.dto.ChatDtos;
import com.booking.chat.entity.ChatMessage;
import com.booking.chat.entity.Conversation;
import com.booking.chat.security.AuthenticatedUser;
import com.booking.chat.service.ChatService;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Set;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

@ExtendWith(MockitoExtension.class)
class ChatWebSocketHandlerTest {
    @Mock private ChatService chat;
    @Mock private WebSocketSession sessionSender;
    @Mock private WebSocketSession sessionRecipient;
    @Mock private WebSocketSession sessionStranger;

    private ChatWebSocketHandler handler;
    private ObjectMapper mapper;
    private UUID senderId;
    private UUID recipientId;
    private UUID strangerId;
    private UUID conversationId;
    private Conversation conversation;

    @BeforeEach
    void setUp() {
        mapper = new ObjectMapper();
        mapper.registerModule(new JavaTimeModule());
        handler = new ChatWebSocketHandler(chat, mapper);

        senderId = UUID.randomUUID();
        recipientId = UUID.randomUUID();
        strangerId = UUID.randomUUID();
        conversationId = UUID.randomUUID();

        conversation = new Conversation(senderId, recipientId, null);

        Map<String, Object> senderAttrs = new HashMap<>();
        senderAttrs.put("user", new AuthenticatedUser(senderId, "sender@example.com", "CLIENT"));
        lenient().when(sessionSender.getAttributes()).thenReturn(senderAttrs);
        lenient().when(sessionSender.isOpen()).thenReturn(true);

        Map<String, Object> recipientAttrs = new HashMap<>();
        recipientAttrs.put("user", new AuthenticatedUser(recipientId, "recipient@example.com", "CLIENT"));
        lenient().when(sessionRecipient.getAttributes()).thenReturn(recipientAttrs);
        lenient().when(sessionRecipient.isOpen()).thenReturn(true);

        Map<String, Object> strangerAttrs = new HashMap<>();
        strangerAttrs.put("user", new AuthenticatedUser(strangerId, "stranger@example.com", "CLIENT"));
        lenient().when(sessionStranger.getAttributes()).thenReturn(strangerAttrs);
        lenient().when(sessionStranger.isOpen()).thenReturn(true);
    }

    @Test
    void establishesAndCleansUpSessions() {
        handler.afterConnectionEstablished(sessionSender);
        assertThat(handler.getUserSessions()).containsKey(senderId);

        handler.afterConnectionClosed(sessionSender, CloseStatus.NORMAL);
        assertThat(handler.getUserSessions()).doesNotContainKey(senderId);
    }

    @Test
    void routesMessageOnlyToParticipantsAndAcksSender() throws Exception {
        handler.afterConnectionEstablished(sessionSender);
        handler.afterConnectionEstablished(sessionRecipient);
        handler.afterConnectionEstablished(sessionStranger);

        when(chat.getConversation(conversationId)).thenReturn(conversation);
        ChatMessage msg = new ChatMessage(conversationId, senderId, "Hello", "client-123");
        when(chat.saveMessage(eq(conversationId), eq(senderId), eq("Hello"), eq("client-123"))).thenReturn(msg);
        when(chat.message(msg)).thenReturn(new ChatDtos.Message(msg.getId(), conversationId, senderId, "Hello", Instant.now(), "client-123"));

        String payload = "{\"type\":\"message\",\"conversationId\":\"" + conversationId + "\",\"body\":\"Hello\",\"clientMessageId\":\"client-123\"}";
        handler.handleTextMessage(sessionSender, new TextMessage(payload));

        // Sender receives message & ack
        verify(sessionSender, atLeastOnce()).sendMessage(any(TextMessage.class));
        // Recipient receives message
        verify(sessionRecipient).sendMessage(any(TextMessage.class));
        // Stranger MUST NOT receive any message!
        verify(sessionStranger, never()).sendMessage(any(TextMessage.class));
    }

    @Test
    void rejectsMessageWhenSenderNotParticipant() throws Exception {
        handler.afterConnectionEstablished(sessionStranger);
        when(chat.getConversation(conversationId)).thenReturn(conversation);

        String payload = "{\"type\":\"message\",\"conversationId\":\"" + conversationId + "\",\"body\":\"Sneaky message\"}";
        handler.handleTextMessage(sessionStranger, new TextMessage(payload));

        verify(chat, never()).saveMessage(any(), any(), any(), any());
        verify(sessionSender, never()).sendMessage(any());
        verify(sessionRecipient, never()).sendMessage(any());
    }

    private List<String> framesSentTo(WebSocketSession session) throws Exception {
        ArgumentCaptor<TextMessage> captor = ArgumentCaptor.forClass(TextMessage.class);
        verify(session, atLeast(0)).sendMessage(captor.capture());
        return captor.getAllValues().stream().map(TextMessage::getPayload).toList();
    }

    @Test
    void announcesPresenceToPeersOnFirstConnectAndLastDisconnect() throws Exception {
        when(chat.peersOf(senderId)).thenReturn(Set.of(recipientId));
        when(chat.peersOf(recipientId)).thenReturn(Set.of(senderId));
        handler.afterConnectionEstablished(sessionRecipient);

        handler.afterConnectionEstablished(sessionSender);
        assertThat(framesSentTo(sessionRecipient))
                .anyMatch(f -> f.contains("\"type\":\"presence\"") && f.contains(senderId.toString()) && f.contains("\"online\":true"));
        // The newcomer is told the recipient is already online.
        assertThat(framesSentTo(sessionSender))
                .anyMatch(f -> f.contains("presence-snapshot") && f.contains(recipientId.toString()));
        assertThat(handler.isOnline(senderId)).isTrue();

        handler.afterConnectionClosed(sessionSender, CloseStatus.GOING_AWAY);
        assertThat(handler.isOnline(senderId)).isFalse();
        assertThat(framesSentTo(sessionRecipient))
                .anyMatch(f -> f.contains("\"online\":false") && f.contains(senderId.toString()));
        verify(sessionStranger, never()).sendMessage(any());
    }

    @Test
    void relaysTypingToTheOtherParticipantOnlyAndThrottles() throws Exception {
        when(chat.getConversation(conversationId)).thenReturn(conversation);
        handler.afterConnectionEstablished(sessionSender);
        handler.afterConnectionEstablished(sessionRecipient);
        handler.afterConnectionEstablished(sessionStranger);

        String typing = "{\"type\":\"typing\",\"conversationId\":\"" + conversationId + "\"}";
        handler.handleTextMessage(sessionSender, new TextMessage(typing));
        handler.handleTextMessage(sessionSender, new TextMessage(typing)); // within 1s: dropped

        assertThat(framesSentTo(sessionRecipient).stream().filter(f -> f.contains("\"typing\""))).hasSize(1);
        assertThat(framesSentTo(sessionSender)).noneMatch(f -> f.contains("\"typing\""));
        verify(sessionStranger, never()).sendMessage(any());
        verify(chat, never()).saveMessage(any(), any(), any(), any());
    }

    @Test
    void answersPingWithPong() throws Exception {
        handler.afterConnectionEstablished(sessionSender);
        handler.handleTextMessage(sessionSender, new TextMessage("{\"type\":\"ping\"}"));
        assertThat(framesSentTo(sessionSender)).contains("{\"type\":\"pong\"}");
    }

    @Test
    void ignoresMalformedFramesWithoutClosing() throws Exception {
        handler.afterConnectionEstablished(sessionSender);
        handler.handleTextMessage(sessionSender, new TextMessage("not json"));
        verify(sessionSender, never()).close(any());
    }

    @Test
    void pushesEventsToTargetedUsersAndRolesOnly() throws Exception {
        Map<String, Object> adminAttrs = new HashMap<>();
        adminAttrs.put("user", new AuthenticatedUser(UUID.randomUUID(), "admin@example.com", "ADMIN"));
        WebSocketSession admin = mock(WebSocketSession.class);
        when(admin.getAttributes()).thenReturn(adminAttrs);
        when(admin.isOpen()).thenReturn(true);
        handler.afterConnectionEstablished(sessionSender);
        handler.afterConnectionEstablished(sessionStranger);
        handler.afterConnectionEstablished(admin);

        int reached = handler.pushEvent("booking.accepted", Map.of("bookingId", "b1"),
                List.of(senderId), List.of("ADMIN"), false);

        assertThat(reached).isEqualTo(2);
        assertThat(framesSentTo(sessionSender)).anyMatch(f -> f.contains("\"event\":\"booking.accepted\""));
        assertThat(framesSentTo(admin)).anyMatch(f -> f.contains("booking.accepted"));
        verify(sessionStranger, never()).sendMessage(any());

        assertThat(handler.pushEvent("property.approved", Map.of(), List.of(), List.of(), true)).isEqualTo(3);
    }
}
