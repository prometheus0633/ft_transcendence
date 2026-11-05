package com.micro_service.property.controller;

import com.micro_service.property.dto.PropertyRequests;
import com.micro_service.property.dto.PropertyResponses;
import com.micro_service.property.service.PropertyService;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/internal/properties")
public class BookingAvailabilityController {
    private final PropertyService service;

    public BookingAvailabilityController(PropertyService service) {
        this.service = service;
    }

    @PostMapping("/{propertyId}/availability/reserve")
    public PropertyResponses.PropertyView reserve(@PathVariable UUID propertyId,
            @Valid @RequestBody PropertyRequests.Availability request,
            @RequestHeader(value = "X-Service-Name", required = false) String serviceName) {
        if (!"booking".equals(serviceName)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Only the booking service can reserve availability");
        }
        return PropertyResponses.PropertyView.from(service.reserveAvailability(propertyId, request));
    }
}
