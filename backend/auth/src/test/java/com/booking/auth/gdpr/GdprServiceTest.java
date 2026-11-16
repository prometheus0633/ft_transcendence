package com.booking.auth.gdpr;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.booking.auth.entity.AccountDeletionToken;
import com.booking.auth.entity.Role;
import com.booking.auth.entity.User;
import com.booking.auth.gdpr.GdprServicesClient.Target;
import com.booking.auth.repository.AccountDeletionTokenRepository;
import com.booking.auth.repository.UserRepository;
import com.booking.auth.security.TokenHasher;
import com.booking.auth.service.LiveEventPublisher;
import java.lang.reflect.Field;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.web.server.ResponseStatusException;

class GdprServiceTest {
    private final UserRepository users = mock(UserRepository.class);
    private final AccountDeletionTokenRepository tokens = mock(AccountDeletionTokenRepository.class);
    private final TokenHasher hasher = mock(TokenHasher.class);
    private final GdprServicesClient services = mock(GdprServicesClient.class);
    private final AccountMailer mailer = mock(AccountMailer.class);
    private final LiveEventPublisher events = mock(LiveEventPublisher.class);
    private final GdprService gdpr = new GdprService(users, tokens, hasher, services, mailer, events);

    {
        when(hasher.generateToken()).thenReturn("raw-token");
        when(hasher.hash(anyString())).thenAnswer(inv -> "hash:" + inv.getArgument(0));
        when(mailer.available()).thenReturn(true);
        when(services.bookingBlockers(any())).thenReturn(Map.of("blocked", false));
        when(services.export(any(), any())).thenReturn(Map.of());
        when(services.erase(any(), any())).thenReturn(Map.of());
    }

    private User user(Role role) throws Exception {
        User u = new User("someone@example.test", "Some One", "hash", role);
        Field id = User.class.getDeclaredField("id");
        id.setAccessible(true);
        id.set(u, UUID.randomUUID());
        when(users.findById(u.getId())).thenReturn(Optional.of(u));
        return u;
    }

    private AccountDeletionToken token(UUID userId, Instant expires) {
        AccountDeletionToken t = new AccountDeletionToken(userId, "hash:raw-token", expires);
        when(tokens.findByTokenHash("hash:raw-token")).thenReturn(Optional.of(t));
        return t;
    }

    @Test
    void exportGathersEveryServiceAndEmailsANotice() throws Exception {
        User u = user(Role.CLIENT);
        when(services.export(Target.BOOKING, u.getId())).thenReturn(Map.of("bookingsAsGuest", java.util.List.of()));
        Map<String, Object> out = gdpr.export(u.getId());
        assertThat(out).containsKeys("account", "exportedAt", "bookingsAsGuest");
        assertThat(((Map<?, ?>) out.get("account")).get("email")).isEqualTo("someone@example.test");
        verify(services).export(Target.PROPERTY, u.getId());
        verify(services).export(Target.CHAT, u.getId());
        verify(mailer).sendExportNotice("someone@example.test", "Some One");
    }

    @Test
    void deletionRequestEmailsASingleUseLinkAndMasksTheAddress() throws Exception {
        User u = user(Role.CLIENT);
        GdprService.DeletionRequested result = gdpr.requestDeletion(u.getId());
        assertThat(result.sentTo()).isEqualTo("s•••@example.test");
        verify(tokens).invalidateAllForUser(eq(u.getId()), any());
        verify(tokens).save(any(AccountDeletionToken.class));
        verify(mailer).sendDeletionLink("someone@example.test", "Some One", "raw-token", 30);
    }

    @Test
    void failedEmailMeansNoDeletionLink() throws Exception {
        User u = user(Role.CLIENT);
        doThrow(new IllegalStateException("smtp down")).when(mailer).sendDeletionLink(any(), any(), any(), anyInt());
        assertThatThrownBy(() -> gdpr.requestDeletion(u.getId())).isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("could not send");
    }

    @Test
    void lastAdministratorCannotDeleteTheirAccount() throws Exception {
        User admin = user(Role.ADMIN);
        when(users.countByRole(Role.ADMIN)).thenReturn(1L);
        assertThatThrownBy(() -> gdpr.requestDeletion(admin.getId())).hasMessageContaining("only administrator");
        verify(mailer, never()).sendDeletionLink(any(), any(), any(), anyInt());
    }

    @Test
    void hostWithUpcomingGuestsIsBlocked() throws Exception {
        User host = user(Role.OWNER);
        when(services.bookingBlockers(host.getId())).thenReturn(Map.of("blocked", true, "upcomingReservationsAsHost", 2));
        assertThatThrownBy(() -> gdpr.requestDeletion(host.getId())).hasMessageContaining("upcoming stays");
    }

    @Test
    void confirmingErasesEveryServiceBeforeTheAccountThenEmails() throws Exception {
        User u = user(Role.CLIENT);
        token(u.getId(), Instant.now().plusSeconds(600));
        gdpr.confirmDeletion("raw-token");
        InOrder order = inOrder(services, users, mailer);
        order.verify(services).erase(Target.BOOKING, u.getId());
        order.verify(services).erase(Target.PROPERTY, u.getId());
        order.verify(services).erase(Target.CHAT, u.getId());
        order.verify(users).delete(u);
        order.verify(mailer).sendDeletedNotice("someone@example.test", "Some One");
    }

    @Test
    void aServiceFailureLeavesTheAccountInPlace() throws Exception {
        User u = user(Role.CLIENT);
        token(u.getId(), Instant.now().plusSeconds(600));
        when(services.erase(Target.PROPERTY, u.getId())).thenThrow(new ResponseStatusException(
                org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE, "property down"));
        assertThatThrownBy(() -> gdpr.confirmDeletion("raw-token")).isInstanceOf(ResponseStatusException.class);
        verify(users, never()).delete(any());
    }

    @Test
    void expiredOrUnknownLinksAreRefused() throws Exception {
        User u = user(Role.CLIENT);
        token(u.getId(), Instant.now().minusSeconds(1));
        assertThatThrownBy(() -> gdpr.confirmDeletion("raw-token")).hasMessageContaining("expired");
        assertThatThrownBy(() -> gdpr.confirmDeletion("something-else")).hasMessageContaining("not valid");
        assertThatThrownBy(() -> gdpr.confirmDeletion(" ")).hasMessageContaining("incomplete");
        verify(users, never()).delete(any());
    }

    @Test
    void masksShortAddresses() {
        assertThat(GdprService.mask("a@b.c")).isEqualTo("•••@b.c");
    }
}
