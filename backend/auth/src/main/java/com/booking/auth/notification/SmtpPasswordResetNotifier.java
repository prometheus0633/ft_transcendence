package com.booking.auth.notification;

import com.booking.auth.config.SmtpProperties;
import com.booking.auth.entity.User;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

/**
 * Delivers recovery mail through the SMTP server configured by
 * {@code spring.mail.*} (host, port, username, password).
 *
 * <p>For Gmail this is {@code smtp.gmail.com:587} with STARTTLS and a Google
 * account <em>app password</em> — the setup that needs no Google Cloud
 * project. Use the {@code gmail} provider instead when app passwords are not
 * available and an OAuth2 refresh token is.
 */
@Component
@ConditionalOnProperty(name = "auth.smtp.provider", havingValue = "smtp")
public class SmtpPasswordResetNotifier implements PasswordResetNotifier, MailTransport {
    private final JavaMailSender mailSender;
    private final SmtpProperties smtp;

    public SmtpPasswordResetNotifier(JavaMailSender mailSender, SmtpProperties smtp) {
        this.mailSender = mailSender;
        this.smtp = smtp;
    }

    @Override
    public void send(User user, String rawToken) {
        send(user.getEmail(), PasswordResetEmail.SUBJECT, PasswordResetEmail.body(smtp.resetUrlBase(), rawToken));
    }

    @Override
    public void send(String to, String subject, String body) {
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(smtp.from());
        message.setTo(to);
        message.setSubject(subject);
        message.setText(body);
        mailSender.send(message);
    }
}
