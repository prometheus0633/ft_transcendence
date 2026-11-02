package com.booking.auth.notification;

import com.booking.auth.config.GmailOAuthProperties;
import com.booking.auth.config.SmtpProperties;
import com.booking.auth.entity.User;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

/**
 * Delivers recovery mail through Gmail SMTP authenticated with an OAuth2
 * access token (XOAUTH2) instead of a stored password. Enabled with
 * {@code AUTH_MAIL_PROVIDER=gmail}.
 */
@Component
@ConditionalOnProperty(name = "auth.smtp.provider", havingValue = "gmail")
public class GmailOAuth2PasswordResetNotifier implements PasswordResetNotifier {
    private static final String TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";

    private final GmailOAuthProperties oauth;
    private final SmtpProperties smtp;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient = HttpClient.newHttpClient();

    public GmailOAuth2PasswordResetNotifier(GmailOAuthProperties oauth,
                                            SmtpProperties smtp,
                                            ObjectMapper objectMapper) {
        this.oauth = oauth;
        this.smtp = smtp;
        this.objectMapper = objectMapper;
    }

    @Override
    public void send(User user, String rawToken) {
        String accessToken = accessToken();
        JavaMailSenderImpl sender = new JavaMailSenderImpl();
        sender.setHost("smtp.gmail.com");
        sender.setPort(587);
        sender.setUsername(smtp.from());
        sender.setPassword(accessToken);
        sender.getJavaMailProperties().put("mail.smtp.auth", "true");
        sender.getJavaMailProperties().put("mail.smtp.auth.mechanisms", "XOAUTH2");
        sender.getJavaMailProperties().put("mail.smtp.starttls.enable", "true");
        sender.getJavaMailProperties().put("mail.smtp.starttls.required", "true");
        sender.getJavaMailProperties().put("mail.smtp.connectiontimeout", "5000");
        sender.getJavaMailProperties().put("mail.smtp.timeout", "5000");
        sender.getJavaMailProperties().put("mail.smtp.writetimeout", "5000");

        MimeMessage message = sender.createMimeMessage();
        try {
            MimeMessageHelper helper = new MimeMessageHelper(
                    message, StandardCharsets.UTF_8.name());
            helper.setFrom(smtp.from());
            helper.setTo(user.getEmail());
            helper.setSubject(PasswordResetEmail.SUBJECT);
            helper.setText(PasswordResetEmail.body(smtp.resetUrlBase(), rawToken));
            sender.send(message);
        } catch (MessagingException ex) {
            throw new IllegalStateException("Unable to compose password reset email", ex);
        }
    }

    private String accessToken() {
        String body = "client_id=" + encode(oauth.clientId())
                + "&client_secret=" + encode(oauth.clientSecret())
                + "&refresh_token=" + encode(oauth.refreshToken())
                + "&grant_type=refresh_token";
        HttpRequest request = HttpRequest.newBuilder(URI.create(TOKEN_ENDPOINT))
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build();
        try {
            HttpResponse<String> response = httpClient.send(
                    request, HttpResponse.BodyHandlers.ofString());
            JsonNode json = objectMapper.readTree(response.body());
            if (response.statusCode() / 100 != 2 || json.path("access_token").isMissingNode()) {
                throw new IllegalStateException("Gmail OAuth2 token exchange failed");
            }
            return json.get("access_token").asText();
        } catch (Exception ex) {
            if (ex instanceof IllegalStateException) {
                throw (IllegalStateException) ex;
            }
            throw new IllegalStateException("Gmail OAuth2 token exchange failed", ex);
        }
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }
}
