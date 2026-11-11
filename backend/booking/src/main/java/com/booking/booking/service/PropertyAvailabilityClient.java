package com.booking.booking.service;

import com.booking.booking.exception.BookingConflictException;
import com.booking.booking.exception.BookingDependencyException;
import com.booking.booking.exception.ResourceNotFoundException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Service;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

/**
 * Talks to the property service, which owns the catalog and the calendar.
 */
@Service
public class PropertyAvailabilityClient {

    private static final Logger log = LoggerFactory.getLogger(PropertyAvailabilityClient.class);

    private final RestClient client;
    private final String serviceSecret;
    private final ObjectMapper objectMapper;

    public PropertyAvailabilityClient(RestClient.Builder builder,
            @Value("${property.service.base-url}") String baseUrl,
            @Value("${property.service.secret}") String serviceSecret,
            ObjectMapper objectMapper) {
        this.client = builder.baseUrl(baseUrl).build();
        this.serviceSecret = serviceSecret;
        this.objectMapper = objectMapper;
    }

    public PropertySnapshot fetch(UUID propertyId) {
        try {
            PropertySnapshot snapshot = client.get()
                    .uri("/internal/properties/{propertyId}", propertyId)
                    .header("X-Service-Name", "booking")
                    .header("X-Service-Secret", serviceSecret)
                    .retrieve()
                    .body(PropertySnapshot.class);
            if (snapshot == null) {
                throw new BookingDependencyException("Property service returned an empty response");
            }
            return snapshot;
        } catch (RestClientResponseException exception) {
            if (exception.getStatusCode().value() == 404) {
                throw new ResourceNotFoundException("This stay no longer exists");
            }
            throw dependencyFailure("load the property", exception);
        } catch (ResourceAccessException exception) {
            throw new BookingDependencyException("Property service is unavailable", exception);
        }
    }

    /** Ids of the listings owned by a host, used for their reservations feed. */
    public List<UUID> ownedPropertyIds(UUID ownerId) {
        try {
            List<UUID> ids = client.get()
                    .uri("/internal/properties/owner/{ownerId}/ids", ownerId)
                    .header("X-Service-Name", "booking")
                    .header("X-Service-Secret", serviceSecret)
                    .retrieve()
                    .body(new ParameterizedTypeReference<List<UUID>>() { });
            return ids == null ? List.of() : ids;
        } catch (RestClientResponseException exception) {
            throw dependencyFailure("load the host's listings", exception);
        } catch (ResourceAccessException exception) {
            throw new BookingDependencyException("Property service is unavailable", exception);
        }
    }

    public void reserve(UUID propertyId, UUID bookingId, LocalDate from, LocalDate to) {
        try {
            client.post()
                    .uri("/internal/properties/{propertyId}/availability/reserve", propertyId)
                    .header("X-Service-Name", "booking")
                    .header("X-Service-Secret", serviceSecret)
                    .body(new ReservationRequest(bookingId, from, to))
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientResponseException exception) {
            int status = exception.getStatusCode().value();
            if (status == 409) {
                throw new BookingConflictException(
                        errorMessage(exception, "Those dates are no longer available"));
            }
            if (status == 404) {
                throw new ResourceNotFoundException("This stay no longer exists");
            }
            throw dependencyFailure("reserve the requested dates", exception);
        } catch (ResourceAccessException exception) {
            throw new BookingDependencyException("Property service is unavailable", exception);
        }
    }

    /**
     * Frees the dates of a cancelled booking. Safe to call more than once; a
     * property that no longer exists has nothing left to release.
     */
    public void release(UUID propertyId, UUID bookingId) {
        try {
            client.delete()
                    .uri("/internal/properties/{propertyId}/availability/blocks/{bookingId}",
                            propertyId, bookingId)
                    .header("X-Service-Name", "booking")
                    .header("X-Service-Secret", serviceSecret)
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientResponseException exception) {
            if (exception.getStatusCode().value() == 404) {
                return;
            }
            throw dependencyFailure("release the cancelled dates", exception);
        } catch (ResourceAccessException exception) {
            throw new BookingDependencyException("Property service is unavailable", exception);
        }
    }

    private BookingDependencyException dependencyFailure(String action,
                                                        RestClientResponseException exception) {
        log.warn("Property service failed to {}: {} {}", action,
                exception.getStatusCode().value(), exception.getResponseBodyAsString());
        return new BookingDependencyException("Could not " + action
                + ". Please try again in a moment.", exception);
    }

    private String errorMessage(RestClientResponseException exception, String fallback) {
        String body = exception.getResponseBodyAsString();
        if (body != null && !body.isBlank()) {
            try {
                Map<?, ?> parsed = objectMapper.readValue(body, Map.class);
                Object message = parsed.get("error");
                if (message instanceof String text && !text.isBlank()) {
                    return text;
                }
            } catch (Exception ignored) {
                // Fall back to the generic message below.
            }
        }
        return fallback;
    }

    private record ReservationRequest(UUID bookingId, LocalDate availableFrom, LocalDate availableTo) {
    }

    /** Minimal view of a property owned by the property service. */
    public record PropertySnapshot(UUID id, UUID ownerId, String title,
                                   BigDecimal pricePerNight, int maxGuests, String status) {
    }
}
