package com.micro_service.property.controller;

import com.micro_service.property.dto.PropertyRequests;
import com.micro_service.property.dto.PropertyResponses;
import com.micro_service.property.service.PropertyService;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import java.util.List;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.beans.factory.annotation.Value;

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

    @PostMapping("/{propertyId}/availability/reserve")
    public PropertyResponses.PropertyView reserve(@PathVariable UUID propertyId,
            @Valid @RequestBody PropertyRequests.Availability request,
            @RequestHeader(value = "X-Service-Name", required = false) String serviceName,
            @RequestHeader(value = "X-Service-Secret", required = false) String suppliedSecret) {
        if (!"booking".equals(serviceName) || !serviceSecret.equals(suppliedSecret)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Only the booking service can reserve availability");
        }
        return PropertyResponses.PropertyView.from(service.reserveAvailability(propertyId, request));
    }

    @PostMapping("/{propertyId}/availability/release")
    public PropertyResponses.PropertyView release(@PathVariable UUID propertyId,
            @Valid @RequestBody PropertyRequests.Availability request,
            @RequestHeader(value = "X-Service-Name", required = false) String serviceName,
            @RequestHeader(value = "X-Service-Secret", required = false) String suppliedSecret) {
        verify(serviceName, suppliedSecret);
        return PropertyResponses.PropertyView.from(service.releaseAvailability(propertyId, request));
    }

    @GetMapping("/{propertyId}")
    public PropertyResponses.PropertyDetails details(@PathVariable UUID propertyId,
            @RequestHeader(value = "X-Service-Name", required = false) String serviceName,
            @RequestHeader(value = "X-Service-Secret", required = false) String suppliedSecret) {
        verify(serviceName, suppliedSecret);
        return PropertyResponses.PropertyDetails.from(service.getPublic(propertyId));
    }

    @GetMapping("/owner/{ownerId}/ids")
    public List<UUID> ownedPropertyIds(@PathVariable UUID ownerId,
            @RequestHeader(value = "X-Service-Name", required = false) String serviceName,
            @RequestHeader(value = "X-Service-Secret", required = false) String suppliedSecret) {
        verify(serviceName, suppliedSecret);
        return service.ownedBy(ownerId).stream().map(property -> property.getId()).toList();
    }

    private void verify(String serviceName, String suppliedSecret) {
        if (!"booking".equals(serviceName) || !serviceSecret.equals(suppliedSecret)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Only the booking service can access availability");
        }
    }
}
