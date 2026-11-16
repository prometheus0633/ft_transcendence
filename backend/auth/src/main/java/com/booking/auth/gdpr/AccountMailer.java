package com.booking.auth.gdpr;

import com.booking.auth.notification.MailTransport;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** The confirmation emails GDPR requires for every data operation. */
@Component
public class AccountMailer {
    private static final Logger log = LoggerFactory.getLogger(AccountMailer.class);
    private static final DateTimeFormatter WHEN = DateTimeFormatter.ofPattern("d MMM yyyy 'at' HH:mm 'UTC'");

    private final ObjectProvider<MailTransport> transports;
    private final String confirmUrlBase;

    public AccountMailer(ObjectProvider<MailTransport> transports,
                         @Value("${gdpr.deletion-confirm-url}") String confirmUrlBase) {
        this.transports = transports;
        this.confirmUrlBase = confirmUrlBase;
    }

    public boolean available() {
        return transports.orderedStream().findFirst().isPresent();
    }

    /**
     * RFC 2606/6761 reserve these top-level domains: no mailbox can ever exist
     * there, so sending only produces a bounce (test accounts use them).
     */
    static boolean deliverable(String to) {
        String domain = to == null ? "" : to.substring(to.lastIndexOf('@') + 1).toLowerCase();
        return !(domain.endsWith(".test") || domain.endsWith(".example") || domain.endsWith(".invalid")
                || domain.endsWith(".localhost") || domain.equals("localhost"));
    }

    /** Throws if the email cannot be sent: without it the user cannot confirm. */
    public void sendDeletionLink(String to, String name, String rawToken, int minutes) {
        if (!deliverable(to)) {
            log.info("gdpr_mail_skipped reason=reserved_domain kind=deletion_link");
            return;
        }
        String separator = confirmUrlBase.contains("?") ? "&" : "?";
        transport().send(to, "Confirm the deletion of your Rent Right account", """
                Hello %s,

                We received a request to permanently delete your Rent Right account.

                To confirm, open this link within %d minutes:
                %s%stoken=%s

                What happens when you confirm:
                - your profile, sign-in details and notifications are erased;
                - the messages you sent are deleted;
                - your upcoming bookings are cancelled and the hosts are told;
                - your listings are taken off the platform;
                - your reviews stay as anonymous star ratings, without your name or comment.

                This cannot be undone. If you did not ask for this, ignore this email:
                nothing will happen and the link will expire on its own.
                """.formatted(name, minutes, confirmUrlBase, separator, rawToken));
    }

    /** Best effort: the export itself already succeeded. */
    public void sendExportNotice(String to, String name) {
        quietly(to, "Your Rent Right data was exported", """
                Hello %s,

                A copy of all the personal data Rent Right holds about you was downloaded
                from your account on %s.

                If this was not you, change your password right away from your profile page.
                """.formatted(name, now()));
    }

    /** Best effort: the account no longer exists, so there is nothing left to roll back. */
    public void sendDeletedNotice(String to, String name) {
        quietly(to, "Your Rent Right account has been deleted", """
                Hello %s,

                Your Rent Right account was permanently deleted on %s, as you confirmed.

                Your personal data has been erased. Past bookings remain only as anonymous
                accounting records that no longer identify you.

                Thank you for using Rent Right.
                """.formatted(name, now()));
    }

    private MailTransport transport() {
        return transports.orderedStream().findFirst()
                .orElseThrow(() -> new IllegalStateException("No email delivery is configured"));
    }

    private void quietly(String to, String subject, String body) {
        if (!deliverable(to)) {
            log.info("gdpr_mail_skipped reason=reserved_domain subject=\"{}\"", subject);
            return;
        }
        try {
            transport().send(to, subject, body);
        } catch (RuntimeException ex) {
            log.warn("gdpr_mail_failed subject=\"{}\" reason={}", subject, ex.getMessage());
        }
    }

    private static String now() {
        return ZonedDateTime.now(ZoneOffset.UTC).format(WHEN);
    }
}
