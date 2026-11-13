package com.micro_service.property.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import com.micro_service.property.dto.PropertyRequests;
import com.micro_service.property.dto.PropertyResponses;
import com.micro_service.property.entity.Property;
import com.micro_service.property.entity.PropertyBookingBlock;
import com.micro_service.property.entity.PropertyImage;
import com.micro_service.property.entity.PropertyAvailability;
import com.micro_service.property.entity.PropertyReview;
import com.micro_service.property.entity.PropertyStatus;
import com.micro_service.property.repository.PropertyRepository;
import com.micro_service.property.repository.PropertyReviewRepository;
import com.micro_service.property.service.BookingStayClient.StayView;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

@Service
public class PropertyService {
    private static final String FALLBACK_GUEST_NAME = "Guest";
    private static final Logger log = LoggerFactory.getLogger(PropertyService.class);

    private final PropertyRepository repository;
    private final PropertyReviewRepository reviewRepository;
    private final BookingStayClient bookingStayClient;
    private final UserDirectoryClient userDirectoryClient;
    private final Counter submissions;
    private final Counter approvals;
    private final Counter rejections;
    private final Counter reviewsPosted;
    private final LiveEventPublisher liveEvents;

    public PropertyService(PropertyRepository repository,
            PropertyReviewRepository reviewRepository,
            BookingStayClient bookingStayClient,
            UserDirectoryClient userDirectoryClient,
            MeterRegistry meters,
            LiveEventPublisher liveEvents) {
        this.repository = repository;
        this.liveEvents = liveEvents;
        this.reviewRepository = reviewRepository;
        this.bookingStayClient = bookingStayClient;
        this.userDirectoryClient = userDirectoryClient;
        // Business metrics for the Grafana "Rent Right — Business" dashboard.
        this.submissions = Counter.builder("rentright_property_submissions")
                .description("Listings submitted for admin review").register(meters);
        this.approvals = Counter.builder("rentright_property_moderation")
                .tag("decision", "approved").description("Admin moderation decisions").register(meters);
        this.rejections = Counter.builder("rentright_property_moderation")
                .tag("decision", "rejected").description("Admin moderation decisions").register(meters);
        this.reviewsPosted = Counter.builder("rentright_reviews_posted")
                .description("Guest reviews posted").register(meters);
        for (PropertyStatus status : PropertyStatus.values()) {
            Gauge.builder("rentright_properties", repository, repo -> repo.countByStatus(status))
                    .tag("status", status.name())
                    .description("Listings by status")
                    .register(meters);
        }
    }

    @Transactional(readOnly = true)
    public List<Property> published() {
        return repository.findByStatusOrderByCreatedAtDesc(PropertyStatus.PUBLISHED);
    }

    @Transactional(readOnly = true)
    public Property getPublic(UUID id) {
        Property property = find(id);
        if (property.getStatus() != PropertyStatus.PUBLISHED) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Property not found");
        }
        return property;
    }

    /** Internal lookup used by the booking service; any status is visible. */
    @Transactional(readOnly = true)
    public Property getForService(UUID id) {
        return find(id);
    }

    @Transactional(readOnly = true)
    public List<Property> ownedBy(UUID ownerId) {
        return repository.findByOwnerIdAndStatusNotOrderByCreatedAtDesc(ownerId,
                PropertyStatus.SUSPENDED);
    }

    /** Ids of the listings a host still manages, for the booking service. */
    @Transactional(readOnly = true)
    public List<UUID> ownedPropertyIds(UUID ownerId) {
        return repository.findIdsByOwnerId(ownerId, PropertyStatus.SUSPENDED);
    }

    @Transactional
    public Property create(UUID ownerId, PropertyRequests.Create request) {
        Property property = new Property(ownerId, trimmed(request.title()),
                trimmed(request.description()), trimmed(request.address()),
                request.pricePerNight(), request.maxGuests());
        if (request.images() != null) {
            request.images().forEach(imageUrl ->
                    addImage(property, new PropertyRequests.Image(imageUrl, null)));
        }
        if (request.availability() != null) {
            request.availability().forEach(range -> addAvailabilityRange(property, range));
        }
        Property saved = repository.save(property);
        liveEvents.propertyEvent("created", saved, false, false);
        return saved;
    }

    @Transactional
    public Property update(UUID ownerId, UUID id, PropertyRequests.Update request) {
        Property property = owned(id, ownerId);
        property.update(trimmed(request.title()), trimmed(request.description()),
                trimmed(request.address()), request.pricePerNight(), request.maxGuests());
        Property saved = repository.save(property);
        liveEvents.propertyEvent("updated", saved, false, isLive(saved));
        return saved;
    }

    @Transactional
    public void archive(UUID ownerId, UUID id) {
        Property property = owned(id, ownerId);
        boolean wasLive = isLive(property);
        property.setStatus(PropertyStatus.SUSPENDED);
        repository.save(property);
        liveEvents.propertyEvent("deleted", property, true, wasLive);
    }

    @Transactional
    public Property changePublication(UUID ownerId, UUID id, boolean publish) {
        Property property = owned(id, ownerId);
        if (publish) {
            if (property.getImages().isEmpty()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Add at least one photo before publishing this property");
            }
            if (property.getAvailability().isEmpty()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Open at least one date range before publishing this property");
            }
        }
        if (!publish) {
            property.setStatus(PropertyStatus.DRAFT);
            log.info("property_unpublished propertyId={} ownerId={}", id, ownerId);
            Property saved = repository.save(property);
            liveEvents.propertyEvent("unpublished", saved, false, true);
            return saved;
        }
        if (property.getStatus() == PropertyStatus.PUBLISHED
                || property.getStatus() == PropertyStatus.PENDING_REVIEW) {
            return property;
        }
        // Hosts no longer publish directly: an admin approves or declines.
        property.submitForReview();
        submissions.increment();
        log.info("property_submitted propertyId={} ownerId={}", id, ownerId);
        Property submitted = repository.save(property);
        liveEvents.propertyEvent("submitted", submitted, true, false);
        return submitted;
    }

    private static boolean isLive(Property property) {
        return property.getStatus() == PropertyStatus.PUBLISHED;
    }

    // ---- Administration -------------------------------------------------

    /** Server-side catalogue search with filters, sorting and pagination. */
    @Transactional(readOnly = true)
    public PropertyResponses.SearchPage search(PropertySearch search, int page, int size) {
        int safeSize = Math.max(1, Math.min(size, 48));
        var result = repository.findAll(search.toSpecification(),
                org.springframework.data.domain.PageRequest.of(Math.max(page, 0), safeSize, search.toSort()));
        // Mapped inside the transaction: photos and calendars load lazily.
        return new PropertyResponses.SearchPage(
                result.getContent().stream().map(PropertyResponses.PropertyView::from).toList(),
                result.getTotalElements(), result.getNumber(), result.getSize(), result.getTotalPages());
    }

    @Transactional(readOnly = true)
    public List<Property> allForAdmin(PropertyStatus status) {
        return status == null
                ? repository.findAllByStatusNotOrderByCreatedAtDesc(PropertyStatus.SUSPENDED)
                : repository.findByStatusOrderByCreatedAtDesc(status);
    }

    /** Approves a submitted listing; it becomes visible and bookable. */
    @Transactional
    public Property approve(UUID adminId, UUID id) {
        Property property = find(id);
        if (property.getStatus() != PropertyStatus.PENDING_REVIEW) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Only listings waiting for review can be approved");
        }
        if (property.getImages().isEmpty() || property.getAvailability().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "This listing lost its photos or dates since it was submitted");
        }
        property.moderate(PropertyStatus.PUBLISHED, adminId, null);
        approvals.increment();
        log.info("property_approved propertyId={} adminId={}", id, adminId);
        Property approved = repository.save(property);
        liveEvents.propertyEvent("approved", approved, true, true);
        return approved;
    }

    /** Declines a submission, or takes a live listing down, with a reason for the host. */
    @Transactional
    public Property decline(UUID adminId, UUID id, String reason) {
        Property property = find(id);
        if (property.getStatus() != PropertyStatus.PENDING_REVIEW
                && property.getStatus() != PropertyStatus.PUBLISHED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Only submitted or live listings can be declined");
        }
        boolean wasLive = property.getStatus() == PropertyStatus.PUBLISHED;
        property.moderate(PropertyStatus.REJECTED, adminId, trimmed(reason));
        rejections.increment();
        log.info("property_rejected propertyId={} adminId={} wasLive={}", id, adminId, wasLive);
        Property rejected = repository.save(property);
        liveEvents.propertyEvent("rejected", rejected, true, wasLive);
        return rejected;
    }

    @Transactional
    public Property addImage(UUID ownerId, UUID id, PropertyRequests.Image request) {
        Property property = owned(id, ownerId);
        addImage(property, request);
        Property saved = repository.save(property);
        liveEvents.propertyEvent("image_added", saved, false, isLive(saved));
        return saved;
    }

    @Transactional
    public Property removeImage(UUID ownerId, UUID id, UUID imageId) {
        Property property = owned(id, ownerId);
        boolean removed = property.getImages().removeIf(image -> image.getId().equals(imageId));
        if (!removed) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Image not found");
        }
        Property saved = repository.save(property);
        liveEvents.propertyEvent("image_removed", saved, false, isLive(saved));
        return saved;
    }

    @Transactional
    public Property addAvailability(UUID ownerId, UUID id, PropertyRequests.Availability request) {
        Property property = owned(id, ownerId);
        addAvailabilityRange(property, request);
        Property saved = repository.save(property);
        liveEvents.propertyEvent("availability_added", saved, false, isLive(saved));
        return saved;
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
        Property saved = repository.save(property);
        liveEvents.propertyEvent("availability_removed", saved, false, isLive(saved));
        return saved;
    }

    /**
     * Holds the requested dates for a booking. Sold dates live in their own
     * collection, so host availability edits can never reopen a booked night.
     * The call is idempotent for the same booking id.
     */
    @Transactional
    public Property reserveAvailability(UUID id, PropertyRequests.Reservation request) {
        Property property = repository.findForUpdate(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Property not found"));
        if (property.getStatus() != PropertyStatus.PUBLISHED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "This stay is not available for booking");
        }

        LocalDate from = request.availableFrom();
        LocalDate to = request.availableTo();
        if (from == null || to == null || !to.isAfter(from)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "availableTo must be after availableFrom");
        }

        PropertyBookingBlock existingBlock = property.getBookingBlocks().stream()
                .filter(block -> block.getBookingId().equals(request.bookingId()))
                .findFirst()
                .orElse(null);
        if (existingBlock != null) {
            if (existingBlock.getAvailableFrom().equals(from)
                    && existingBlock.getAvailableTo().equals(to)) {
                return property;
            }
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "This booking already holds different dates");
        }

        if (!isOpenFor(property.getAvailability(), from, to)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Those dates are not open for booking");
        }

        boolean overlapsBlock = property.getBookingBlocks().stream()
                .anyMatch(block -> block.getAvailableFrom().isBefore(to)
                        && block.getAvailableTo().isAfter(from));
        if (overlapsBlock) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Those dates are already booked");
        }

        property.addBookingBlock(new PropertyBookingBlock(property, request.bookingId(), from, to));
        return repository.save(property);
    }

    /** Frees the dates of a cancelled booking. Idempotent. */
    @Transactional
    public void releaseAvailability(UUID id, UUID bookingId) {
        Property property = repository.findForUpdate(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Property not found"));
        boolean removed = property.getBookingBlocks()
                .removeIf(block -> block.getBookingId().equals(bookingId));
        if (removed) {
            repository.save(property);
        }
    }

    /**
     * Posts a review. A review is only accepted for the guest's own booking of
     * this listing, once the stay is over and the host had confirmed it.
     */
    @Transactional
    public PropertyResponses.ReviewResult addReview(UUID guestId, String authorization,
            UUID propertyId, PropertyRequests.Review request) {
        Property property = getPublic(propertyId);
        StayView stay = bookingStayClient.fetch(request.bookingId(), authorization);

        if (!propertyId.equals(stay.propertyId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "That booking is for another listing");
        }
        if (!guestId.equals(stay.guestId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "You can only review your own stays");
        }
        boolean confirmed = "CONFIRMED".equals(stay.status()) || "COMPLETED".equals(stay.status());
        boolean finished = stay.checkOut() != null
                && !stay.checkOut().isAfter(LocalDate.now());
        if (!confirmed || !finished) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "You can review this stay once it is over");
        }
        if (reviewRepository.existsByBookingId(request.bookingId())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "You have already reviewed this stay");
        }

        String guestName = userDirectoryClient.displayName(guestId, authorization);
        PropertyReview review = reviewRepository.save(new PropertyReview(propertyId,
                request.bookingId(), guestId,
                guestName == null || guestName.isBlank() ? FALLBACK_GUEST_NAME : guestName,
                request.rating(), trimmedComment(request.comment())));

        property.applyRating(averageOf(propertyId), (int) reviewRepository.countByPropertyId(propertyId));
        reviewsPosted.increment();
        log.info("review_posted propertyId={} rating={}", propertyId, request.rating());
        repository.save(property);
        liveEvents.reviewPosted(property, guestId, request.rating());

        return new PropertyResponses.ReviewResult(PropertyResponses.Review.from(review),
                property.getRatingAverage(), property.getReviewCount());
    }

    @Transactional(readOnly = true)
    public List<PropertyResponses.Review> reviews(UUID propertyId) {
        getPublic(propertyId);
        return reviewRepository.findByPropertyIdOrderByCreatedAtDesc(propertyId).stream()
                .map(PropertyResponses.Review::from)
                .toList();
    }

    private BigDecimal averageOf(UUID propertyId) {
        Double average = reviewRepository.averageRating(propertyId);
        return average == null ? null
                : BigDecimal.valueOf(average).setScale(2, RoundingMode.HALF_UP);
    }

    private static String trimmedComment(String comment) {
        if (comment == null) return null;
        String trimmed = comment.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private void addImage(Property property, PropertyRequests.Image request) {
        // Append after the highest existing position; size() would collide with
        // a surviving photo once an earlier one has been removed.
        int order = request.displayOrder() == null
                ? property.getImages().stream().mapToInt(PropertyImage::getDisplayOrder).max()
                        .orElse(-1) + 1
                : request.displayOrder();
        if (order < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "displayOrder must not be negative");
        }
        property.addImage(new PropertyImage(property, request.imageUrl(), order));
    }

    /**
     * Whether the requested stay fits inside the open ranges. Adjacent ranges
     * count as contiguous, so [from, to) is covered even when the host opened
     * the window in several steps.
     */
    private boolean isOpenFor(java.util.Collection<PropertyAvailability> ranges,
                              LocalDate from, LocalDate to) {
        LocalDate cursor = from;
        List<PropertyAvailability> candidates = new ArrayList<>(ranges);
        candidates.sort(Comparator.comparing(PropertyAvailability::getAvailableFrom));
        for (PropertyAvailability range : candidates) {
            if (!range.getAvailableTo().isAfter(from) || range.getAvailableFrom().isAfter(to)) {
                continue;
            }
            if (range.getAvailableFrom().isAfter(cursor)) {
                return false;
            }
            if (range.getAvailableTo().isAfter(cursor)) {
                cursor = range.getAvailableTo();
            }
            if (!cursor.isBefore(to)) {
                return true;
            }
        }
        return !cursor.isBefore(to);
    }

    private void addAvailabilityRange(Property property, PropertyRequests.Availability request) {
        if (!request.isValidRange()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "availableTo must be after availableFrom");
        }
        if (!request.availableTo().isAfter(LocalDate.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Availability must end after today");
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

    private static String trimmed(String value) {
        return value == null ? null : value.trim();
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
