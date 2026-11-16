package com.booking.auth.gdpr;

import com.booking.auth.entity.AccountDeletionToken;
import com.booking.auth.entity.Role;
import com.booking.auth.entity.User;
import com.booking.auth.gdpr.GdprServicesClient.Target;
import com.booking.auth.repository.AccountDeletionTokenRepository;
import com.booking.auth.repository.UserRepository;
import com.booking.auth.security.TokenHasher;
import com.booking.auth.service.LiveEventPublisher;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * GDPR rights for the signed-in user:
 * <ul>
 *   <li><b>Access / portability</b> — {@link #export}: everything every
 *       service holds about the user, as one readable JSON document;</li>
 *   <li><b>Erasure</b> — {@link #requestDeletion} emails a single-use link,
 *       {@link #confirmDeletion} erases the data in every service and then
 *       the account itself;</li>
 *   <li><b>Confirmation emails</b> for the export, the deletion request and
 *       the completed deletion.</li>
 * </ul>
 */
@Service
public class GdprService {
    private static final Logger log = LoggerFactory.getLogger(GdprService.class);
    static final int LINK_MINUTES = 30;

    private final UserRepository users;
    private final AccountDeletionTokenRepository tokens;
    private final TokenHasher hasher;
    private final GdprServicesClient services;
    private final AccountMailer mailer;
    private final LiveEventPublisher liveEvents;

    public GdprService(UserRepository users, AccountDeletionTokenRepository tokens, TokenHasher hasher,
                       GdprServicesClient services, AccountMailer mailer, LiveEventPublisher liveEvents) {
        this.users = users;
        this.tokens = tokens;
        this.hasher = hasher;
        this.services = services;
        this.mailer = mailer;
        this.liveEvents = liveEvents;
    }

    public record DeletionRequested(String sentTo, int expiresInMinutes) {}

    @Transactional(readOnly = true)
    public Map<String, Object> export(UUID userId) {
        User user = require(userId);
        Map<String, Object> bookings = services.export(Target.BOOKING, userId);
        Map<String, Object> listings = services.export(Target.PROPERTY, userId);
        Map<String, Object> chat = services.export(Target.CHAT, userId);

        Map<String, Object> account = new LinkedHashMap<>();
        account.put("id", user.getId());
        account.put("email", user.getEmail());
        account.put("displayName", user.getDisplayName());
        account.put("role", user.getRole().name());
        account.put("avatarUrl", user.getAvatarUrl());
        account.put("signInMethods", user.getGoogleSubject() == null
                ? List.of("email and password") : List.of("email and password", "Google"));
        account.put("createdAt", String.valueOf(user.getCreatedAt()));
        account.put("updatedAt", String.valueOf(user.getUpdatedAt()));

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("about", "All personal data Rent Right holds about you, exported at your request (GDPR articles 15 and 20). "
                + "Passwords are never exported: only a one-way hash is stored.");
        out.put("exportedAt", Instant.now().toString());
        out.put("account", account);
        out.putAll(listings);
        out.putAll(bookings);
        out.putAll(chat);
        log.info("gdpr_export userId={}", userId);
        mailer.sendExportNotice(user.getEmail(), user.getDisplayName());
        return out;
    }

    @Transactional
    public DeletionRequested requestDeletion(UUID userId) {
        User user = require(userId);
        ensureDeletable(user);
        if (!mailer.available()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Email delivery is not configured, so the deletion cannot be confirmed.");
        }
        Instant now = Instant.now();
        tokens.invalidateAllForUser(userId, now);
        String raw = hasher.generateToken();
        tokens.save(new AccountDeletionToken(userId, hasher.hash(raw), now.plus(Duration.ofMinutes(LINK_MINUTES))));
        try {
            mailer.sendDeletionLink(user.getEmail(), user.getDisplayName(), raw, LINK_MINUTES);
        } catch (RuntimeException ex) {
            log.warn("gdpr_deletion_mail_failed userId={} reason={}", userId, ex.getMessage());
            // Rolls the token back too: no link exists that the user never received.
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "We could not send the confirmation email. Please try again in a few minutes.");
        }
        log.info("gdpr_deletion_requested userId={}", userId);
        return new DeletionRequested(mask(user.getEmail()), LINK_MINUTES);
    }

    @Transactional
    public void confirmDeletion(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The confirmation link is incomplete.");
        }
        AccountDeletionToken token = tokens.findByTokenHash(hasher.hash(rawToken.trim()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "This confirmation link is not valid."));
        if (!token.isUsable(Instant.now())) {
            throw new ResponseStatusException(HttpStatus.GONE,
                    "This confirmation link has expired or was already used. Request a new one from your profile.");
        }
        User user = users.findById(token.getUserId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.GONE, "This account no longer exists."));
        // Checked again: things may have changed since the email was sent.
        ensureDeletable(user);

        UUID userId = user.getId();
        String email = user.getEmail();
        String name = user.getDisplayName();
        // Bookings first (it frees dates in the property service), then listings,
        // then chat, and only then the account. Each step is idempotent, so a
        // failure part-way can simply be retried with the same link.
        Map<String, Object> summary = new LinkedHashMap<>();
        summary.putAll(services.erase(Target.BOOKING, userId));
        summary.putAll(services.erase(Target.PROPERTY, userId));
        summary.putAll(services.erase(Target.CHAT, userId));
        users.delete(user); // refresh, reset and deletion tokens cascade
        log.info("gdpr_account_erased userId={} summary={}", userId, summary);

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("userId", userId);
        data.put("name", name);
        data.put("selfService", true);
        liveEvents.publish("user.deleted", data, List.of(), List.of("ADMIN"));
        mailer.sendDeletedNotice(email, name);
    }

    private void ensureDeletable(User user) {
        if (user.getRole() == Role.ADMIN && users.countByRole(Role.ADMIN) <= 1) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "You are the only administrator. Make someone else an administrator before deleting your account.");
        }
        Map<String, Object> blockers = services.bookingBlockers(user.getId());
        if (Boolean.TRUE.equals(blockers.get("blocked"))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Guests have upcoming stays at your listings (" + blockers.get("upcomingReservationsAsHost")
                            + "). Decline the pending requests and wait until the confirmed stays are over, then try again.");
        }
    }

    private User require(UUID id) {
        return users.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Account not found"));
    }

    /** j•••@gmail.com — enough to recognise the address without exposing it. */
    static String mask(String email) {
        int at = email.indexOf('@');
        if (at <= 1) return "•••" + email.substring(Math.max(at, 0));
        return email.charAt(0) + "•••" + email.substring(at);
    }
}
