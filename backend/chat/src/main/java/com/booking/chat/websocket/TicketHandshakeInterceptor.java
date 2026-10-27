package com.booking.chat.websocket;

import com.booking.chat.security.AuthenticatedUser;
import com.booking.chat.service.WsTicketService;
import java.util.Map;
import org.springframework.http.server.*;
import org.springframework.stereotype.Component;
import org.springframework.web.util.UriComponentsBuilder;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.server.HandshakeInterceptor;

@Component
public class TicketHandshakeInterceptor implements HandshakeInterceptor {
    private final WsTicketService tickets;
    public TicketHandshakeInterceptor(WsTicketService tickets) { this.tickets = tickets; }
    @Override
    public boolean beforeHandshake(ServerHttpRequest request, ServerHttpResponse response,
                                   WebSocketHandler handler, Map<String, Object> attributes) {
        String ticket = UriComponentsBuilder.fromUri(request.getURI())
                .build()
                .getQueryParams()
                .getFirst("ticket");
        if (ticket != null) {
            AuthenticatedUser user = tickets.consume(ticket);
            if (user != null) {
                attributes.put("user", user);
                return true;
            }
        }
        response.setStatusCode(org.springframework.http.HttpStatus.UNAUTHORIZED);
        return false;
    }
    @Override public void afterHandshake(ServerHttpRequest request, ServerHttpResponse response,
                                         WebSocketHandler handler, Exception exception) {}
}
