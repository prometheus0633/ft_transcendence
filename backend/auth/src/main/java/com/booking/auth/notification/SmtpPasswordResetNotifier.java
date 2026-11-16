package com.booking.auth.notification;

import com.booking.auth.config.SmtpProperties;
import com.booking.auth.entity.User;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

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
