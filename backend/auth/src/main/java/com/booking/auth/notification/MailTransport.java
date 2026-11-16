package com.booking.auth.notification;

/**
 * Sends one plain-text email. Implemented by whichever delivery provider is
 * configured (SMTP with an app password, or Gmail with an OAuth2 refresh
 * token), so every kind of account email shares the same transport.
 */
public interface MailTransport {
    void send(String to, String subject, String body);
}
