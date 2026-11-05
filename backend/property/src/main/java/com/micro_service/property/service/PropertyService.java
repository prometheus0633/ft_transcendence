package com.micro_service.property.service;

import java.util.List;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import com.micro_service.property.dto.PropertyRequests;
import com.micro_service.property.entity.Property;
import com.micro_service.property.entity.PropertyImage;
import com.micro_service.property.entity.PropertyAvailability;
import com.micro_service.property.entity.PropertyStatus;
import com.micro_service.property.repository.PropertyRepository;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PropertyService {
    private final PropertyRepository repository;

    public PropertyService(PropertyRepository repository) {
        this.repository = repository;
    }

    public List<Property> published() {
        return repository.findByStatusOrderByCreatedAtDesc(PropertyStatus.PUBLISHED);
    }

    public Property getPublic(UUID id) {
        Property property = find(id);
        if (property.getStatus() != PropertyStatus.PUBLISHED) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Property not found");
        }
        return property;
    }

    public List<Property> ownedBy(UUID ownerId) {
        return repository.findByOwnerIdOrderByCreatedAtDesc(ownerId);
    }

    @Transactional
    public Property create(UUID ownerId, PropertyRequests.Create request) {
        validateHostingDetails(request.propertyType(), request.bedrooms(), request.bathrooms(),
                request.cleaningFee(), request.currency(), request.checkInTime(),
                request.checkOutTime(), request.cancellationPolicy(), request.amenities());
        Property property = new Property(ownerId, request.title(), request.description(),
                request.address(), request.pricePerNight(), request.maxGuests());
        property.update(null, null, null, null, null, request.propertyType(), request.bedrooms(),
                request.bathrooms(), request.cleaningFee(), request.currency(), request.checkInTime(),
                request.checkOutTime(), request.instantBooking(), request.cancellationPolicy(),
                request.amenities());
        property.setStatus(PropertyStatus.PUBLISHED);
        if (request.images() != null) {
            for (int index = 0; index < request.images().size(); index++) {
                property.addImage(new PropertyImage(property, request.images().get(index), index));
            }
        }
        if (request.availability() != null) {
            request.availability().forEach(range -> addAvailabilityRange(property, range));
        }
        return repository.save(property);
    }

    public Property update(UUID ownerId, UUID id, PropertyRequests.Update request) {
        validateHostingDetails(request.propertyType(), request.bedrooms(), request.bathrooms(),
                request.cleaningFee(), request.currency(), request.checkInTime(),
                request.checkOutTime(), request.cancellationPolicy(), request.amenities());
        Property property = owned(id, ownerId);
        property.update(request.title(), request.description(), request.address(),
                request.pricePerNight(), request.maxGuests(), request.propertyType(),
                request.bedrooms(), request.bathrooms(), request.cleaningFee(), request.currency(),
                request.checkInTime(), request.checkOutTime(), request.instantBooking(),
                request.cancellationPolicy(), request.amenities());
        return repository.save(property);
    }

    public void archive(UUID ownerId, UUID id) {
        Property property = owned(id, ownerId);
        property.setStatus(PropertyStatus.SUSPENDED);
        repository.save(property);
    }

    public Property changePublication(UUID ownerId, UUID id, boolean publish) {
        Property property = owned(id, ownerId);
        property.setStatus(publish ? PropertyStatus.PUBLISHED : PropertyStatus.DRAFT);
        return repository.save(property);
    }

    @Transactional
    public Property addImage(UUID ownerId, UUID id, PropertyRequests.Image request) {
        Property property = owned(id, ownerId);
        int order = request.displayOrder() == null ? property.getImages().size()
                : request.displayOrder();
        property.addImage(new PropertyImage(property, request.imageUrl(), order));
        return repository.save(property);
    }

    public Property removeImage(UUID ownerId, UUID id, UUID imageId) {
        Property property = owned(id, ownerId);
        boolean removed = property.getImages().removeIf(image -> image.getId().equals(imageId));
        if (!removed) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Image not found");
        }
        return repository.save(property);
    }

    @Transactional
    public Property addAvailability(UUID ownerId, UUID id, PropertyRequests.Availability request) {
        Property property = owned(id, ownerId);
        addAvailabilityRange(property, request);
        return repository.save(property);
    }

    @Transactional
    public Property removeAvailability(UUID ownerId, UUID id, UUID availabilityId) {
        Property property = owned(id, ownerId);
        boolean removed = property.getAvailability()
                .removeIf(range -> range.getId().equals(availabilityId));
        if (!removed) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND,
                    "Availability range not found");
        }
        return repository.save(property);
    }

    @Transactional
    public Property reserveAvailability(UUID id, PropertyRequests.Availability request) {
        Property property = find(id);
        PropertyAvailability matchingRange = property.getAvailability().stream()
                .filter(range -> !request.availableFrom().isBefore(range.getAvailableFrom())
                        && !request.availableTo().isAfter(range.getAvailableTo()))
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT,
                        "Requested dates are not available"));

        property.getAvailability().remove(matchingRange);
        if (matchingRange.getAvailableFrom().isBefore(request.availableFrom())) {
            addAvailabilityRange(property, new PropertyRequests.Availability(
                    matchingRange.getAvailableFrom(), request.availableFrom()));
        }
        if (request.availableTo().isBefore(matchingRange.getAvailableTo())) {
            addAvailabilityRange(property, new PropertyRequests.Availability(
                    request.availableTo(), matchingRange.getAvailableTo()));
        }
        return repository.save(property);
    }

    private void addAvailabilityRange(Property property, PropertyRequests.Availability request) {
        if (!request.isValidRange()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "availableTo must be after availableFrom");
        }

        LocalDate mergedFrom = request.availableFrom();
        LocalDate mergedTo = request.availableTo();
        List<PropertyAvailability> touchingRanges = new java.util.ArrayList<>();
        boolean expanded;
        do {
            expanded = false;
            for (PropertyAvailability existing : property.getAvailability()) {
                if (!touchingRanges.contains(existing)
                        && touchesOrOverlaps(existing, mergedFrom, mergedTo)) {
                    touchingRanges.add(existing);
                    mergedFrom = mergedFrom.isBefore(existing.getAvailableFrom())
                            ? mergedFrom : existing.getAvailableFrom();
                    mergedTo = mergedTo.isAfter(existing.getAvailableTo())
                            ? mergedTo : existing.getAvailableTo();
                    expanded = true;
                }
            }
        } while (expanded);

        touchingRanges.forEach(property.getAvailability()::remove);
        property.addAvailability(new PropertyAvailability(property, mergedFrom, mergedTo));
    }

    private boolean touchesOrOverlaps(PropertyAvailability existing, LocalDate from, LocalDate to) {
        return !existing.getAvailableTo().isBefore(from)
                && !existing.getAvailableFrom().isAfter(to);
    }

    private void validateHostingDetails(String propertyType, Integer bedrooms,
            java.math.BigDecimal bathrooms, java.math.BigDecimal cleaningFee, String currency,
            LocalTime checkInTime, LocalTime checkOutTime, String cancellationPolicy,
            Set<String> amenities) {
        if (propertyType != null && propertyType.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "propertyType must not be blank");
        }
        if (bedrooms != null && bedrooms < 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "bedrooms must be greater than zero");
        }
        if (bathrooms != null && bathrooms.signum() <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "bathrooms must be greater than zero");
        }
        if (cleaningFee != null && cleaningFee.signum() < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "cleaningFee must not be negative");
        }
        if (currency != null && !currency.matches("[A-Z]{3}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "currency must be a three-letter uppercase code");
        }
        if (checkInTime != null && checkOutTime != null && checkInTime.equals(checkOutTime)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "check-in and check-out times must be different");
        }
        if (cancellationPolicy != null
                && !Set.of("FLEXIBLE", "MODERATE", "STRICT").contains(cancellationPolicy)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Unsupported cancellation policy");
        }
        if (amenities != null && amenities.stream().anyMatch(amenity -> amenity == null
                || amenity.isBlank())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "amenities must not contain blank values");
        }
    }

    private Property owned(UUID id, UUID ownerId) {
        Property property = find(id);
        if (!property.getOwnerId().equals(ownerId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not own this property");
        }
        return property;
    }

    private Property find(UUID id) {
        return repository.findWithImagesById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Property not found"));
    }
}
