package com.booking.booking.service;

import com.booking.booking.dto.request.CreateBookingRequest;
import com.booking.booking.exception.BookingConflictException;
import com.booking.booking.exception.BookingDependencyException;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.client.ResourceAccessException;

@Service
public class PropertyAvailabilityClient {
    private final RestClient client;
    private final String serviceSecret;

    public PropertyAvailabilityClient(RestClient.Builder builder,
            @Value("${property.service.base-url}") String baseUrl,
            @Value("${property.service.secret}") String serviceSecret) {
        this.client = builder.baseUrl(baseUrl).build();
        this.serviceSecret = serviceSecret;
    }

    public void reserve(UUID propertyId, CreateBookingRequest request) {
        try {
            client.post()
                    .uri("/internal/properties/{propertyId}/availability/reserve", propertyId)
                    .header("X-Service-Name", "booking")
                    .header("X-Service-Secret", serviceSecret)
                    .body(new AvailabilityRequest(request.checkIn(), request.checkOut()))
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientResponseException exception) {
            if (exception.getStatusCode().value() == 409) {
                throw new BookingConflictException("Property is not available for the requested dates");
            }
            throw new BookingDependencyException(
                    "Property service rejected the availability reservation: "
                            + exception.getStatusText(), exception);
        } catch (ResourceAccessException exception) {
            throw new BookingDependencyException("Property service is unavailable", exception);
        }
    }

    private record AvailabilityRequest(java.time.LocalDate availableFrom,
                                       java.time.LocalDate availableTo) {
    }
}
