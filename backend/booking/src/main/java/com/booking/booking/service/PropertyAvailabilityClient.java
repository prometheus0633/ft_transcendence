package com.booking.booking.service;

import com.booking.booking.dto.request.CreateBookingRequest;
import com.booking.booking.exception.BookingConflictException;
import com.booking.booking.exception.BookingDependencyException;
import com.booking.booking.exception.ResourceNotFoundException;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Service;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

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
                throw new BookingConflictException(
                        "Property is not available for the requested dates");
            }
            throw new BookingDependencyException(
                    "Property service rejected the availability reservation: "
                            + exception.getStatusText(), exception);
        } catch (ResourceAccessException exception) {
            throw new BookingDependencyException("Property service is unavailable", exception);
        }
    }

    public PropertyDetails details(UUID propertyId) {
        try {
            return client.get()
                    .uri("/internal/properties/{propertyId}", propertyId)
                    .header("X-Service-Name", "booking")
                    .header("X-Service-Secret", serviceSecret)
                    .retrieve()
                    .body(PropertyDetails.class);
        } catch (RestClientResponseException exception) {
            if (exception.getStatusCode().value() == 404) {
                throw new ResourceNotFoundException("Property not found: " + propertyId);
            }
            throw new BookingDependencyException("Property service rejected the property lookup",
                    exception);
        } catch (ResourceAccessException exception) {
            throw new BookingDependencyException("Property service is unavailable", exception);
        }
    }

    public List<UUID> ownedPropertyIds(UUID ownerId) {
        try {
            return client.get()
                    .uri("/internal/properties/owner/{ownerId}/ids", ownerId)
                    .header("X-Service-Name", "booking")
                    .header("X-Service-Secret", serviceSecret)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});
        } catch (RestClientResponseException | ResourceAccessException exception) {
            throw new BookingDependencyException("Property service is unavailable", exception);
        }
    }

    public void release(UUID propertyId, LocalDate checkIn, LocalDate checkOut) {
        try {
            client.post()
                    .uri("/internal/properties/{propertyId}/availability/release", propertyId)
                    .header("X-Service-Name", "booking")
                    .header("X-Service-Secret", serviceSecret)
                    .body(new AvailabilityRequest(checkIn, checkOut))
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientResponseException | ResourceAccessException exception) {
            throw new BookingDependencyException("Property service could not restore availability",
                    exception);
        }
    }

    private record AvailabilityRequest(LocalDate availableFrom, LocalDate availableTo) {
    }

    public record PropertyDetails(java.math.BigDecimal pricePerNight, int maxGuests) {
    }
}
