package com.booking.chat.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.booking.chat.config.ChatProperties;
import com.booking.chat.security.AuthenticatedUser;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class WsTicketServiceTest {
    private WsTicketService service;
    private AuthenticatedUser user;

    @BeforeEach
    void setUp() {
        service = new WsTicketService(new ChatProperties("secret", "booking-auth", 60, "auth:9091"));
        user = new AuthenticatedUser(UUID.randomUUID(), "user@example.com", "CLIENT");
    }

    @Test
    void issuedTicketIsSingleUseAndPreservesUser() {
        var issued = service.issue(user);

        assertThat(issued.value()).isNotBlank();
        assertThat(issued.expiresIn()).isEqualTo(60);
        assertThat(service.consume(issued.value())).isEqualTo(user);
        assertThat(service.consume(issued.value())).isNull();
    }

    @Test
    void unknownAndMissingTicketsAreRejected() {
        assertThat(service.consume(null)).isNull();
        assertThat(service.consume("unknown")).isNull();
    }
}
