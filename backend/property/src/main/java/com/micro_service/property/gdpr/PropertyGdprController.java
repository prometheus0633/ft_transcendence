package com.micro_service.property.gdpr;

import com.micro_service.property.entity.Property;
import com.micro_service.property.entity.PropertyReview;
import com.micro_service.property.entity.PropertyStatus;
import com.micro_service.property.repository.PropertyRepository;
import com.micro_service.property.repository.PropertyReviewRepository;
import com.micro_service.property.service.LiveEventPublisher;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/**
 * GDPR export and erasure of listing data, called by the auth service only
 * (not routed by nginx; requires the shared X-Service-Secret).
 *
 * <p>Erasure takes every listing the user owns off the platform and
 * anonymises the reviews they wrote: the star rating keeps counting towards
 * the listing's average, the name and comment are removed.
 */
@RestController
@RequestMapping("/internal/gdpr/users/{userId}")
public class PropertyGdprController {
    private static final Logger log = LoggerFactory.getLogger(PropertyGdprController.class);
    static final String DELETED_NAME = "Deleted user";

    private final PropertyRepository properties;
    private final PropertyReviewRepository reviews;
    private final LiveEventPublisher liveEvents;
    private final byte[] secret;

    public PropertyGdprController(PropertyRepository properties, PropertyReviewRepository reviews,
                                  LiveEventPublisher liveEvents, @Value("${live-events.secret}") String secret) {
        this.properties = properties;
        this.reviews = reviews;
        this.liveEvents = liveEvents;
        this.secret = secret.getBytes(StandardCharsets.UTF_8);
    }

    @GetMapping("/export")
    @Transactional(readOnly = true)
    public Map<String, Object> export(@RequestHeader(value = "X-Service-Secret", required = false) String s,
                                      @PathVariable UUID userId) {
        requireSecret(s);
        List<Map<String, Object>> listings = properties
                .findByOwnerIdAndStatusNotOrderByCreatedAtDesc(userId, PropertyStatus.SUSPENDED).stream()
                .map(this::describe).toList();
        List<Map<String, Object>> written = reviews.findByGuestIdOrderByCreatedAtDesc(userId).stream()
                .map(this::describe).toList();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("listings", listings);
        out.put("reviewsWritten", written);
        return out;
    }

    @PostMapping("/erase")
    @Transactional
    public Map<String, Object> erase(@RequestHeader(value = "X-Service-Secret", required = false) String s,
                                     @PathVariable UUID userId) {
        requireSecret(s);
        int removed = 0;
        for (Property property : properties.findByOwnerIdAndStatusNotOrderByCreatedAtDesc(userId, PropertyStatus.SUSPENDED)) {
            boolean wasLive = property.getStatus() == PropertyStatus.PUBLISHED;
            property.setStatus(PropertyStatus.SUSPENDED);
            properties.save(property);
            liveEvents.propertyEvent("deleted", property, true, wasLive);
            removed++;
        }
        int anonymised = 0;
        for (PropertyReview review : reviews.findByGuestIdOrderByCreatedAtDesc(userId)) {
            review.anonymize(DELETED_NAME);
            reviews.save(review);
            anonymised++;
        }
        log.info("gdpr_property_erasure userId={} listingsRemoved={} reviewsAnonymised={}", userId, removed, anonymised);
        return Map.of("listingsRemoved", removed, "reviewsAnonymised", anonymised);
    }

    private void requireSecret(String provided) {
        if (provided == null || !MessageDigest.isEqual(secret, provided.getBytes(StandardCharsets.UTF_8))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Invalid service secret");
        }
    }

    private Map<String, Object> describe(Property p) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("propertyId", p.getId());
        row.put("title", p.getTitle());
        row.put("description", p.getDescription());
        row.put("address", p.getAddress());
        row.put("pricePerNight", p.getPricePerNight());
        row.put("maxGuests", p.getMaxGuests());
        row.put("status", p.getStatus().name());
        // Photos are counted, not embedded: they are megabytes of image data.
        row.put("photos", p.getImages().size());
        row.put("openDates", p.getAvailability().stream()
                .map(a -> a.getAvailableFrom() + " to " + a.getAvailableTo()).toList());
        row.put("rating", p.getRatingAverage());
        row.put("reviews", p.getReviewCount());
        row.put("moderationNote", p.getModerationNote());
        row.put("createdAt", String.valueOf(p.getCreatedAt()));
        return row;
    }

    private Map<String, Object> describe(PropertyReview r) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("reviewId", r.getId());
        row.put("propertyId", r.getPropertyId());
        row.put("bookingId", r.getBookingId());
        row.put("rating", r.getRating());
        row.put("comment", r.getComment());
        row.put("publishedAs", r.getGuestName());
        row.put("createdAt", String.valueOf(r.getCreatedAt()));
        return row;
    }
}
