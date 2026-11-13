package com.micro_service.property.controller;

import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.security.Principal;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import com.micro_service.property.dto.PropertyRequests;
import com.micro_service.property.dto.PropertyResponses;
import com.micro_service.property.security.UserIdentity;
import com.micro_service.property.service.PropertySearch;
import com.micro_service.property.service.PropertyService;

@RestController
@RequestMapping("/properties")
public class PropertyController {
    private final PropertyService service;

    public PropertyController(PropertyService service) {
        this.service = service;
    }

    @GetMapping
    public List<PropertyResponses.PropertyView> listPublished() {
        return service.published().stream().map(PropertyResponses.PropertyView::from).toList();
    }

    /**
     * Advanced search: GET /properties/search?q=riad&minPrice=200&maxPrice=600&guests=2
     * &checkIn=2026-12-01&checkOut=2026-12-04&sort=price_asc&page=0&size=12
     * (or availableOn=YYYY-MM-DD instead of a stay). Sorts: newest, price_asc,
     * price_desc, rating, guests.
     */
    @GetMapping("/search")
    public PropertyResponses.SearchPage search(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) BigDecimal minPrice,
            @RequestParam(required = false) BigDecimal maxPrice,
            @RequestParam(required = false) Integer guests,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate checkIn,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate checkOut,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate availableOn,
            @RequestParam(defaultValue = "newest") String sort,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int size) {
        if (q != null && q.length() > 100) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "q must be at most 100 characters");
        }
        if (minPrice != null && maxPrice != null && minPrice.compareTo(maxPrice) > 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "minPrice must not exceed maxPrice");
        }
        if ((checkIn == null) != (checkOut == null) || (checkIn != null && !checkOut.isAfter(checkIn))) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "checkIn and checkOut go together, checkOut after checkIn");
        }
        if (!PropertySearch.SORTS.contains(sort)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "sort must be one of " + PropertySearch.SORTS);
        }
        return service.search(new PropertySearch(
                q, minPrice, maxPrice, guests, checkIn, checkOut, availableOn, sort), page, size);
    }

    @GetMapping("/{propertyId}")
    public PropertyResponses.PropertyView get(@PathVariable UUID propertyId) {
        return PropertyResponses.PropertyView.from(service.getPublic(propertyId));
    }

    @PostMapping
    public ResponseEntity<PropertyResponses.PropertyView> create(
            @Valid @RequestBody PropertyRequests.Create request,
            Principal principal) {
        UUID ownerId = UserIdentity.resolve(principal);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(PropertyResponses.PropertyView.from(service.create(ownerId, request)));
    }

    @PatchMapping("/{propertyId}")
    public PropertyResponses.PropertyView update(@PathVariable UUID propertyId,
            @Valid @RequestBody PropertyRequests.Update request, Principal principal) {
        return PropertyResponses.PropertyView.from(service.update(UserIdentity.resolve(principal),
                propertyId, request));
    }

    @DeleteMapping("/{propertyId}")
    public ResponseEntity<Void> delete(@PathVariable UUID propertyId, Principal principal) {
        service.archive(UserIdentity.resolve(principal), propertyId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{propertyId}/images")
    public PropertyResponses.PropertyView addImage(@PathVariable UUID propertyId,
            @Valid @RequestBody PropertyRequests.Image request, Principal principal) {
        return PropertyResponses.PropertyView.from(service.addImage(
                UserIdentity.resolve(principal), propertyId, request));
    }

    @DeleteMapping("/{propertyId}/images/{imageId}")
    public PropertyResponses.PropertyView removeImage(@PathVariable UUID propertyId,
            @PathVariable UUID imageId, Principal principal) {
        return PropertyResponses.PropertyView.from(service.removeImage(
                UserIdentity.resolve(principal), propertyId, imageId));
    }

    @PostMapping("/{propertyId}/availability")
    public PropertyResponses.PropertyView addAvailability(@PathVariable UUID propertyId,
            @Valid @RequestBody PropertyRequests.Availability request, Principal principal) {
        return PropertyResponses.PropertyView.from(service.addAvailability(
                UserIdentity.resolve(principal), propertyId, request));
    }

    @DeleteMapping("/{propertyId}/availability/{availabilityId}")
    public PropertyResponses.PropertyView removeAvailability(@PathVariable UUID propertyId,
            @PathVariable UUID availabilityId, Principal principal) {
        return PropertyResponses.PropertyView.from(service.removeAvailability(
                UserIdentity.resolve(principal), propertyId, availabilityId));
    }

    @PostMapping("/{propertyId}/publish")
    public PropertyResponses.PropertyView publish(@PathVariable UUID propertyId, Principal principal) {
        return PropertyResponses.PropertyView.from(service.changePublication(
                UserIdentity.resolve(principal), propertyId, true));
    }

    @PostMapping("/{propertyId}/unpublish")
    public PropertyResponses.PropertyView unpublish(@PathVariable UUID propertyId, Principal principal) {
        return PropertyResponses.PropertyView.from(service.changePublication(
                UserIdentity.resolve(principal), propertyId, false));
    }
}
