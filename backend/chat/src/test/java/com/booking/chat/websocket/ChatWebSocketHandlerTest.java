package com.booking.chat.websocket;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.*;

import com.booking.chat.dto.ChatDtos;
import com.booking.chat.entity.ChatMessage;
import com.booking.chat.entity.Conversation;
import com.booking.chat.security.AuthenticatedUser;
import com.booking.chat.service.ChatService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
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

        JsonNode error = mapper.readTree(lastSentPayload(sessionStranger));
        assertThat(error.path("type").asText()).isEqualTo("error");
        assertThat(error.path("code").asText()).isEqualTo("not_a_participant");
        verify(sessionStranger, never()).close(any(CloseStatus.class));
    }

    @Test
    void malformedJsonReturnsErrorAndKeepsSessionOpen() throws Exception {
        handler.handleTextMessage(sessionSender, new TextMessage("{not json"));

        JsonNode error = mapper.readTree(lastSentPayload(sessionSender));
        assertThat(error.path("type").asText()).isEqualTo("error");
        assertThat(error.path("code").asText()).isEqualTo("invalid_payload");
        verify(sessionSender, never()).close(any(CloseStatus.class));
        verify(chat, never()).getConversation(any());
    }

    @Test
    void invalidConversationIdReturnsErrorAndKeepsSessionOpen() throws Exception {
        String payload = "{\"type\":\"message\",\"conversationId\":\"not-a-uuid\",\"body\":\"hi\"}";
        handler.handleTextMessage(sessionSender, new TextMessage(payload));

        JsonNode error = mapper.readTree(lastSentPayload(sessionSender));
        assertThat(error.path("code").asText()).isEqualTo("invalid_conversation");
        verify(sessionSender, never()).close(any(CloseStatus.class));
    }

    @Test
    void rejectedMessageBodyReturnsErrorAndKeepsSessionOpen() throws Exception {
        when(chat.getConversation(conversationId)).thenReturn(conversation);
        when(chat.saveMessage(eq(conversationId), eq(senderId), eq("   "), isNull()))
                .thenThrow(new ResponseStatusException(
                        HttpStatus.BAD_REQUEST, "Message body must contain 1-4000 characters"));

        String payload = "{\"type\":\"message\",\"conversationId\":\"" + conversationId + "\",\"body\":\"   \"}";
        handler.handleTextMessage(sessionSender, new TextMessage(payload));

        JsonNode error = mapper.readTree(lastSentPayload(sessionSender));
        assertThat(error.path("type").asText()).isEqualTo("error");
        assertThat(error.path("code").asText()).isEqualTo("invalid_message");
        assertThat(error.path("message").asText()).contains("1-4000 characters");
        verify(sessionSender, never()).close(any(CloseStatus.class));
    }

    @Test
    void unknownConversationReturnsErrorAndKeepsSessionOpen() throws Exception {
        when(chat.getConversation(conversationId))
                .thenThrow(new ResponseStatusException(HttpStatus.NOT_FOUND, "Conversation not found"));

        String payload = "{\"type\":\"message\",\"conversationId\":\"" + conversationId + "\",\"body\":\"hi\"}";
        handler.handleTextMessage(sessionSender, new TextMessage(payload));

        JsonNode error = mapper.readTree(lastSentPayload(sessionSender));
        assertThat(error.path("code").asText()).isEqualTo("conversation_not_found");
        verify(sessionSender, never()).close(any(CloseStatus.class));
    }

    private String lastSentPayload(WebSocketSession session) throws Exception {
        ArgumentCaptor<TextMessage> captor = ArgumentCaptor.forClass(TextMessage.class);
        verify(session, atLeastOnce()).sendMessage(captor.capture());
        var sent = captor.getAllValues();
        return sent.get(sent.size() - 1).getPayload();
    }
}

