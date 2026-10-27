package com.booking.chat.service;

import com.booking.chat.config.ChatProperties;
import com.booking.chat.security.AuthenticatedUser;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Service;

@Service
public class WsTicketService {
    private final ChatProperties properties;
    private final SecureRandom random = new SecureRandom();
    private final Map<String, Ticket> tickets = new ConcurrentHashMap<>();
    public WsTicketService(ChatProperties properties) { this.properties = properties; }

    public IssuedTicket issue(AuthenticatedUser user) {
        byte[] bytes = new byte[32]; random.nextBytes(bytes);
        String value = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        tickets.put(value, new Ticket(user, Instant.now().plusSeconds(properties.ticketTtlSeconds())));
        return new IssuedTicket(value, properties.ticketTtlSeconds());
    }
    public AuthenticatedUser consume(String value) {
        if (value == null) return null;
        Ticket ticket = tickets.remove(value);
        return ticket != null && ticket.expiresAt().isAfter(Instant.now()) ? ticket.user() : null;
    }
    public record IssuedTicket(String value, long expiresIn) {}
    public record Ticket(AuthenticatedUser user, Instant expiresAt) {}
}
