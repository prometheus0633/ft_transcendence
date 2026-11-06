package com.micro_service.property.controller;

import com.micro_service.property.dto.PropertyRequests;
import com.micro_service.property.dto.PropertyResponses;
import com.micro_service.property.service.PropertyService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * Service-to-service endpoints. Every call must carry the shared service secret;
 * these routes are never exposed through the public gateway.
 */
@RestController
@RequestMapping("/internal/properties")
public class BookingAvailabilityController {
    private final PropertyService service;
    private final String serviceSecret;

    public BookingAvailabilityController(PropertyService service,
            @Value("${property.service.secret}") String serviceSecret) {
        this.service = service;
        this.serviceSecret = serviceSecret;
    }

    private void requireBookingService(String serviceName, String suppliedSecret) {
        if (!"booking".equals(serviceName) || !serviceSecret.equals(suppliedSecret)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Only the booking service can use this endpoint");
        }
    }

    @GetMapping("/{propertyId}")
    public PropertyResponses.PropertyView get(
            @PathVariable UUID propertyId,
            @RequestHeader(value = "X-Service-Name", required = false) String serviceName,
            @RequestHeader(value = "X-Service-Secret", required = false) String suppliedSecret) {
        requireBookingService(serviceName, suppliedSecret);
        return PropertyResponses.PropertyView.from(service.getForService(propertyId));
    }

    @GetMapping("/owner/{ownerId}/ids")
    public List<UUID> ownedIds(
            @PathVariable UUID ownerId,
            @RequestHeader(value = "X-Service-Name", required = false) String serviceName,
            @RequestHeader(value = "X-Service-Secret", required = false) String suppliedSecret) {
        requireBookingService(serviceName, suppliedSecret);
        return service.ownedPropertyIds(ownerId);
    }

    @PostMapping("/{propertyId}/availability/reserve")
    public PropertyResponses.PropertyView reserve(
            @PathVariable UUID propertyId,
            @Valid @RequestBody PropertyRequests.Reservation request,
            @RequestHeader(value = "X-Service-Name", required = false) String serviceName,
            @RequestHeader(value = "X-Service-Secret", required = false) String suppliedSecret) {
        requireBookingService(serviceName, suppliedSecret);
        return PropertyResponses.PropertyView.from(service.reserveAvailability(propertyId, request));
    }

    @DeleteMapping("/{propertyId}/availability/blocks/{bookingId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void release(
            @PathVariable UUID propertyId,
            @PathVariable UUID bookingId,
            @RequestHeader(value = "X-Service-Name", required = false) String serviceName,
            @RequestHeader(value = "X-Service-Secret", required = false) String suppliedSecret) {
        requireBookingService(serviceName, suppliedSecret);
        service.releaseAvailability(propertyId, bookingId);
    }
}
