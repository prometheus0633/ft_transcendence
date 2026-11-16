package com.booking.auth.gdpr;

import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

/**
 * Calls the GDPR endpoints the other services expose under
 * {@code /internal/gdpr/users/{id}} (export, blockers, erase), authenticated
 * with the shared service secret. Any failure stops the whole operation, so
 * an erasure never completes half-way without the user being told.
 */
@Component
public class GdprServicesClient {
    private static final ParameterizedTypeReference<Map<String, Object>> MAP = new ParameterizedTypeReference<>() {};

    public enum Target { BOOKING, PROPERTY, CHAT }

    private final RestClient booking;
    private final RestClient property;
    private final RestClient chat;
    private final String secret;

    public GdprServicesClient(RestClient.Builder builder,
                              @Value("${gdpr.booking-url}") String bookingUrl,
                              @Value("${gdpr.property-url}") String propertyUrl,
                              @Value("${gdpr.chat-url}") String chatUrl,
                              @Value("${live-events.secret}") String secret) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(2));
        factory.setReadTimeout(Duration.ofSeconds(15));
        this.booking = builder.clone().baseUrl(bookingUrl).requestFactory(factory).build();
        this.property = builder.clone().baseUrl(propertyUrl).requestFactory(factory).build();
        this.chat = builder.clone().baseUrl(chatUrl).requestFactory(factory).build();
        this.secret = secret;
    }

    public Map<String, Object> export(Target service, UUID userId) {
        return get(service, "/internal/gdpr/users/{id}/export", userId);
    }

    public Map<String, Object> bookingBlockers(UUID userId) {
        return get(Target.BOOKING, "/internal/gdpr/users/{id}/blockers", userId);
    }

    public Map<String, Object> erase(Target service, UUID userId) {
        try {
            Map<String, Object> body = client(service).post().uri("/internal/gdpr/users/{id}/erase", userId)
                    .header("X-Service-Secret", secret).retrieve().body(MAP);
            return body == null ? Map.of() : body;
        } catch (RuntimeException ex) {
            throw unavailable(service, ex);
        }
    }

    private Map<String, Object> get(Target service, String path, UUID userId) {
        try {
            Map<String, Object> body = client(service).get().uri(path, userId)
                    .header("X-Service-Secret", secret).retrieve().body(MAP);
            return body == null ? Map.of() : body;
        } catch (RuntimeException ex) {
            throw unavailable(service, ex);
        }
    }

    private RestClient client(Target service) {
        return switch (service) {
            case BOOKING -> booking;
            case PROPERTY -> property;
            case CHAT -> chat;
        };
    }

    private static ResponseStatusException unavailable(Target service, RuntimeException cause) {
        return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                "The " + service.name().toLowerCase() + " service is unavailable; nothing was changed for it. Please try again in a minute.",
                cause);
    }
}
