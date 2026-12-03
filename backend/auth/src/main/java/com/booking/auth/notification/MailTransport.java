package com.booking.auth.notification;

public interface MailTransport {
    void send(String to, String subject, String body);
}
