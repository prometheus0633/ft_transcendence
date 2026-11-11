package com.micro_service.property.service;

import java.time.LocalDate;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

/**
 * Verifies a review against the booking service, which owns stays. The guest's
 * own access token is forwarded, so the booking service applies its normal
 * "this is my booking" check and no service secret is needed.
 */
@Service
public class BookingStayClient {

    private static final Logger log = LoggerFactory.getLogger(BookingStayClient.class);

    private final RestClient client;

    public BookingStayClient(@Value("${booking.service.base-url}") String baseUrl) {
        this.client = RestClient.create(baseUrl);
    }

    public StayView fetch(UUID bookingId, String authorization) {
        try {
            StayView stay = client.get()
                    .uri("/api/bookings/{bookingId}", bookingId)
                    .header(HttpHeaders.AUTHORIZATION, authorization)
                    .retrieve()
                    .body(StayView.class);
            if (stay == null) {
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                        "Could not verify this stay. Please try again in a moment.");
            }
            return stay;
        } catch (RestClientResponseException exception) {
            int status = exception.getStatusCode().value();
            if (status == 404) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Booking not found");
            }
            if (status == 401 || status == 403) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                        "You can only review your own stays");
            }
            log.warn("Booking service failed to load stay {}: {} {}", bookingId, status,
                    exception.getResponseBodyAsString());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Could not verify this stay. Please try again in a moment.");
        } catch (ResourceAccessException exception) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Could not verify this stay. Please try again in a moment.");
        }
    }

    /** The fields of a booking that decide whether a review is allowed. */
    public record StayView(UUID propertyId, UUID guestId, String status, LocalDate checkOut) {
    }
}
