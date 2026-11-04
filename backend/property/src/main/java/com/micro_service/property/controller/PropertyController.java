package com.micro_service.property.controller;

import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.security.access.prepost.PreAuthorize;
import com.micro_service.property.dto.PropertyRequests;
import com.micro_service.property.dto.PropertyResponses;
import com.micro_service.property.security.UserIdentity;
import com.micro_service.property.service.PropertyService;

@RestController
@RequestMapping("/properties")
public class PropertyController {
    private final PropertyService service;

    public PropertyController(PropertyService service) {
        this.service = service;
    }

    @GetMapping
    public List<PropertyResponses.PublicPropertyView> listPublished() {
        return service.published().stream().map(PropertyResponses.PublicPropertyView::from).toList();
    }

    @GetMapping("/{propertyId}")
    public PropertyResponses.PublicPropertyView get(@PathVariable UUID propertyId) {
        return PropertyResponses.PublicPropertyView.from(service.getPublic(propertyId));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('OWNER', 'ADMIN')")
    public ResponseEntity<PropertyResponses.PropertyView> create(
            @Valid @RequestBody PropertyRequests.Create request,
            Principal principal, @RequestHeader(value = "X-User-Id", required = false) String userId) {
        UUID ownerId = UserIdentity.resolve(principal, userId);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(PropertyResponses.PropertyView.from(service.create(ownerId, request)));
    }

    @PatchMapping("/{propertyId}")
    @PreAuthorize("hasAnyRole('OWNER', 'ADMIN')")
    public PropertyResponses.PropertyView update(@PathVariable UUID propertyId,
            @Valid @RequestBody PropertyRequests.Update request, Principal principal,
            @RequestHeader(value = "X-User-Id", required = false) String userId) {
        return PropertyResponses.PropertyView.from(service.update(UserIdentity.resolve(principal, userId),
                propertyId, request));
    }

    @DeleteMapping("/{propertyId}")
    @PreAuthorize("hasAnyRole('OWNER', 'ADMIN')")
    public ResponseEntity<Void> delete(@PathVariable UUID propertyId, Principal principal,
            @RequestHeader(value = "X-User-Id", required = false) String userId) {
        service.archive(UserIdentity.resolve(principal, userId), propertyId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{propertyId}/images")
    @PreAuthorize("hasAnyRole('OWNER', 'ADMIN')")
    public PropertyResponses.PropertyView addImage(@PathVariable UUID propertyId,
            @Valid @RequestBody PropertyRequests.Image request, Principal principal,
            @RequestHeader(value = "X-User-Id", required = false) String userId) {
        return PropertyResponses.PropertyView.from(service.addImage(
                UserIdentity.resolve(principal, userId), propertyId, request));
    }

    @DeleteMapping("/{propertyId}/images/{imageId}")
    @PreAuthorize("hasAnyRole('OWNER', 'ADMIN')")
    public PropertyResponses.PropertyView removeImage(@PathVariable UUID propertyId,
            @PathVariable UUID imageId, Principal principal,
            @RequestHeader(value = "X-User-Id", required = false) String userId) {
        return PropertyResponses.PropertyView.from(service.removeImage(
                UserIdentity.resolve(principal, userId), propertyId, imageId));
    }

    @PostMapping("/{propertyId}/availability")
    @PreAuthorize("hasAnyRole('OWNER', 'ADMIN')")
    public PropertyResponses.PropertyView addAvailability(@PathVariable UUID propertyId,
            @Valid @RequestBody PropertyRequests.Availability request, Principal principal,
            @RequestHeader(value = "X-User-Id", required = false) String userId) {
        return PropertyResponses.PropertyView.from(service.addAvailability(
                UserIdentity.resolve(principal, userId), propertyId, request));
    }

    @DeleteMapping("/{propertyId}/availability/{availabilityId}")
    @PreAuthorize("hasAnyRole('OWNER', 'ADMIN')")
    public PropertyResponses.PropertyView removeAvailability(@PathVariable UUID propertyId,
            @PathVariable UUID availabilityId, Principal principal,
            @RequestHeader(value = "X-User-Id", required = false) String userId) {
        return PropertyResponses.PropertyView.from(service.removeAvailability(
                UserIdentity.resolve(principal, userId), propertyId, availabilityId));
    }

    @PostMapping("/{propertyId}/publish")
    @PreAuthorize("hasAnyRole('OWNER', 'ADMIN')")
    public PropertyResponses.PropertyView publish(@PathVariable UUID propertyId, Principal principal,
            @RequestHeader(value = "X-User-Id", required = false) String userId) {
        return PropertyResponses.PropertyView.from(service.changePublication(
                UserIdentity.resolve(principal, userId), propertyId, true));
    }

    @PostMapping("/{propertyId}/unpublish")
    @PreAuthorize("hasAnyRole('OWNER', 'ADMIN')")
    public PropertyResponses.PropertyView unpublish(@PathVariable UUID propertyId, Principal principal,
            @RequestHeader(value = "X-User-Id", required = false) String userId) {
        return PropertyResponses.PropertyView.from(service.changePublication(
                UserIdentity.resolve(principal, userId), propertyId, false));
    }
}
