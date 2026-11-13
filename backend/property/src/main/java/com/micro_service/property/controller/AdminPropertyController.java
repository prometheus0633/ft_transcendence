package com.micro_service.property.controller;

import com.micro_service.property.dto.PropertyRequests;
import com.micro_service.property.dto.PropertyResponses;
import com.micro_service.property.entity.PropertyStatus;
import com.micro_service.property.security.UserIdentity;
import com.micro_service.property.service.PropertyService;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Listing moderation for platform administrators. Every route here requires
 * the ADMIN role (see SecurityConfig).
 */
@RestController
@RequestMapping("/admin/properties")
public class AdminPropertyController {
    private final PropertyService service;

    public AdminPropertyController(PropertyService service) {
        this.service = service;
    }

    /** All listings (removed ones excluded), optionally filtered by status. */
    @GetMapping
    public List<PropertyResponses.PropertyView> list(
            @RequestParam(required = false) PropertyStatus status) {
        return service.allForAdmin(status).stream().map(PropertyResponses.PropertyView::from).toList();
    }

    @PostMapping("/{propertyId}/approve")
    public PropertyResponses.PropertyView approve(@PathVariable UUID propertyId, Principal principal) {
        return PropertyResponses.PropertyView.from(
                service.approve(UserIdentity.resolve(principal), propertyId));
    }

    @PostMapping("/{propertyId}/decline")
    public PropertyResponses.PropertyView decline(@PathVariable UUID propertyId,
            @Valid @RequestBody PropertyRequests.Decline request, Principal principal) {
        return PropertyResponses.PropertyView.from(
                service.decline(UserIdentity.resolve(principal), propertyId, request.reason()));
    }
}
