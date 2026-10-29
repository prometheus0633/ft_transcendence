package com.booking.chat.config;

import com.booking.chat.websocket.ChatWebSocketHandler;
import com.booking.chat.websocket.TicketHandshakeInterceptor;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.*;

@Configuration
@EnableWebSocket
public class WebSocketConfig implements WebSocketConfigurer {
    private final ChatWebSocketHandler handler;
    private final TicketHandshakeInterceptor interceptor;
    public WebSocketConfig(ChatWebSocketHandler handler, TicketHandshakeInterceptor interceptor) {
        this.handler = handler; this.interceptor = interceptor;
    }
    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(handler, "/api/v1/ws/chat", "/api/ws/chat")
                .addInterceptors(interceptor)
                .setAllowedOriginPatterns("*");
    }
}
