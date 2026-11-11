package com.micro_service.property.controller;

import com.micro_service.property.dto.PropertyRequests;
import com.micro_service.property.dto.PropertyResponses;
import com.micro_service.property.security.UserIdentity;
import com.micro_service.property.service.PropertyService;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Reviews belong to a listing. Reading them is public, like the listing itself;
 * writing one requires the guest's session because the review is checked
 * against their own finished booking.
 */
@RestController
@RequestMapping("/properties/{propertyId}/reviews")
public class ReviewController {

    private final PropertyService service;

    public ReviewController(PropertyService service) {
        this.service = service;
    }

    @GetMapping
    public List<PropertyResponses.Review> list(@PathVariable UUID propertyId) {
        return service.reviews(propertyId);
    }

    @PostMapping
    public ResponseEntity<PropertyResponses.ReviewResult> create(
            @PathVariable UUID propertyId,
            @Valid @RequestBody PropertyRequests.Review request,
            Principal principal,
            @RequestHeader(value = "Authorization", required = false) String authorization) {
        if (authorization == null || authorization.isBlank()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        UUID guestId = UserIdentity.resolve(principal);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(service.addReview(guestId, authorization, propertyId, request));
    }
}
