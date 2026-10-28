package com.booking.booking.controller;

import com.booking.booking.dto.request.AddPropertyImageRequest;
import com.booking.booking.dto.request.CreatePropertyRequest;
import com.booking.booking.dto.request.PropertyAvailabilityRequest;
import com.booking.booking.dto.response.PropertyResponse;
import com.booking.booking.security.AuthenticatedUser;
import com.booking.booking.service.BookingService;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/properties")
public class PropertyController {

    private final BookingService bookingService;
    private final AuthenticatedUser authenticatedUser;

    public PropertyController(BookingService bookingService, AuthenticatedUser authenticatedUser) {
        this.bookingService = bookingService;
        this.authenticatedUser = authenticatedUser;
    }

    @GetMapping
    public List<PropertyResponse> listPublishedProperties() {
        return bookingService.listPublishedProperties();
    }

    @GetMapping("/{propertyId}")
    public PropertyResponse getProperty(@PathVariable UUID propertyId) {
        return bookingService.getProperty(propertyId);
    }

    @PostMapping
    public ResponseEntity<PropertyResponse> createProperty(
            Authentication authentication,
            @Valid @RequestBody CreatePropertyRequest request
    ) {
        PropertyResponse response = bookingService.createProperty(
                authenticatedUser.id(authentication), request
        );
        return ResponseEntity.created(URI.create("/api/properties/" + response.id())).body(response);
    }

    @PostMapping("/{propertyId}/images")
    public PropertyResponse addImage(
            Authentication authentication,
            @PathVariable UUID propertyId,
            @Valid @RequestBody AddPropertyImageRequest request
    ) {
        return bookingService.addPropertyImage(
                authenticatedUser.id(authentication), propertyId, request
        );
    }

    @PostMapping("/{propertyId}/availability")
    public PropertyResponse addAvailability(
            Authentication authentication,
            @PathVariable UUID propertyId,
            @Valid @RequestBody PropertyAvailabilityRequest request
    ) {
        return bookingService.addPropertyAvailability(
                authenticatedUser.id(authentication), propertyId, request
        );
    }

    @PutMapping("/{propertyId}/availability/{availabilityId}")
    public PropertyResponse updateAvailability(
            Authentication authentication,
            @PathVariable UUID propertyId,
            @PathVariable UUID availabilityId,
            @Valid @RequestBody PropertyAvailabilityRequest request
    ) {
        return bookingService.updatePropertyAvailability(
                authenticatedUser.id(authentication), propertyId, availabilityId, request
        );
    }

    @DeleteMapping("/{propertyId}/availability/{availabilityId}")
    public ResponseEntity<Void> deleteAvailability(
            Authentication authentication,
            @PathVariable UUID propertyId,
            @PathVariable UUID availabilityId
    ) {
        bookingService.deletePropertyAvailability(
                authenticatedUser.id(authentication), propertyId, availabilityId
        );
        return ResponseEntity.noContent().build();
    }
}
