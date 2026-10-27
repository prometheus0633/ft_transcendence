package com.booking.chat.websocket;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.booking.chat.security.AuthenticatedUser;
import com.booking.chat.service.WsTicketService;
import java.net.URI;
import java.util.HashMap;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.web.socket.WebSocketHandler;

class TicketHandshakeInterceptorTest {
    private WsTicketService tickets;
    private TicketHandshakeInterceptor interceptor;
    private WebSocketHandler handler;

    @BeforeEach
    void setUp() {
        tickets = mock(WsTicketService.class);
        interceptor = new TicketHandshakeInterceptor(tickets);
        handler = mock(WebSocketHandler.class);
    }

    @Test
    void acceptsTicketAlongsideOtherQueryParameters() {
        AuthenticatedUser user = new AuthenticatedUser(UUID.randomUUID(), "user@example.com", "CLIENT");
        when(tickets.consume("one-time")).thenReturn(user);
        ServerHttpRequest request = mock(ServerHttpRequest.class);
        when(request.getURI()).thenReturn(URI.create("/api/ws/chat?client=web&ticket=one-time"));
        ServerHttpResponse response = mock(ServerHttpResponse.class);
        var attributes = new HashMap<String, Object>();

        assertThat(interceptor.beforeHandshake(request, response, handler, attributes)).isTrue();
        assertThat(attributes).containsEntry("user", user);
    }

    @Test
    void rejectsMissingOrInvalidTicket() {
        ServerHttpRequest request = mock(ServerHttpRequest.class);
        when(request.getURI()).thenReturn(URI.create("/api/ws/chat"));
        ServerHttpResponse response = mock(ServerHttpResponse.class);

        assertThat(interceptor.beforeHandshake(request, response, handler, new HashMap<>()))
                .isFalse();
        verify(response).setStatusCode(HttpStatus.UNAUTHORIZED);
    }
}
