package com.booking.chat.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.booking.chat.entity.ChatMessage;
import com.booking.chat.entity.Conversation;
import com.booking.chat.repository.ChatMessageRepository;
import com.booking.chat.repository.ChatReadRepository;
import com.booking.chat.repository.ConversationRepository;
import com.booking.chat.security.IdentityGrpcClient;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

@ExtendWith(MockitoExtension.class)
class ChatServiceTest {
    @Mock private ConversationRepository conversations;
    @Mock private ChatMessageRepository messages;
    @Mock private ChatReadRepository reads;
    @Mock private IdentityGrpcClient identityClient;

    private ChatService service;
    private UUID user;
    private UUID other;
    private Conversation conversation;

    @BeforeEach
    void setUp() {
        service = new ChatService(conversations, messages, reads, identityClient);
        user = UUID.randomUUID();
        other = UUID.randomUUID();
        conversation = new Conversation(user, other, null);
    }

    @Test
    void savesTrimmedMessageForAccessibleConversation() {
        when(conversations.findAccessible(conversation.getId(), user))
                .thenReturn(Optional.of(conversation));
        when(messages.save(any(ChatMessage.class))).thenAnswer(invocation -> invocation.getArgument(0));

        ChatMessage saved = service.saveMessage(conversation.getId(), user, "  hello  ", "client-1");

        assertThat(saved.getBody()).isEqualTo("hello");
        assertThat(saved.getClientMessageId()).isEqualTo("client-1");
        verify(messages).save(saved);
    }

    @Test
    void rejectsBlankMessage() {
        when(conversations.findAccessible(conversation.getId(), user))
                .thenReturn(Optional.of(conversation));

        assertThatThrownBy(() -> service.saveMessage(conversation.getId(), user, "  ", null))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Message body must contain");
    }

    @Test
    void rejectsMessageFromNonParticipant() {
        when(conversations.findAccessible(conversation.getId(), user))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.saveMessage(conversation.getId(), user, "hello", null))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Conversation not found");
    }

    @Test
    void createsConversationAndReusesExistingThread() {
        when(conversations.findBetween(user, other, null)).thenReturn(Optional.of(conversation));
        when(messages.findTopByConversationIdOrderByCreatedAtDesc(conversation.getId()))
                .thenReturn(Optional.empty());

        var result = service.createConversation(user, other, null);

        assertThat(result.id()).isEqualTo(conversation.getId());
        verify(conversations, org.mockito.Mockito.never()).save(any(Conversation.class));
    }

    @Test
    void rejectsSelfConversation() {
        assertThatThrownBy(() -> service.createConversation(user, user, null))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("different participant");
    }

    @Test
    void createsConversationByDisplayNameResolvesUserViaGrpc() {
        when(identityClient.getUserByDisplayName("Bob"))
                .thenReturn(Optional.of(new IdentityGrpcClient.UserProfile(other, "bob@test.com", "Bob", null, "CLIENT")));
        when(conversations.findBetween(user, other, null)).thenReturn(Optional.of(conversation));
        when(messages.findTopByConversationIdOrderByCreatedAtDesc(conversation.getId()))
                .thenReturn(Optional.empty());

        var result = service.createConversation(user, null, "Bob", null);

        assertThat(result.id()).isEqualTo(conversation.getId());
        assertThat(result.peerName()).isEqualTo("Bob");
    }

    @Test
    void throwsNotFoundWhenDisplayNameDoesNotExist() {
        when(identityClient.getUserByDisplayName("NonExistent"))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.createConversation(user, null, "NonExistent", null))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("User with display name 'NonExistent' not found");
    }
}
