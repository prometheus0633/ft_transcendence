package com.micro_service.property.dto;

import com.micro_service.property.entity.Property;
import com.micro_service.property.entity.PropertyBookingBlock;
import com.micro_service.property.entity.PropertyAvailability;
import com.micro_service.property.entity.PropertyStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

public final class PropertyResponses {
    private PropertyResponses() {}

    public record Image(UUID id, String imageUrl, int displayOrder) {}

    public record Availability(UUID id, LocalDate availableFrom, LocalDate availableTo) {}

    public record Review(UUID id, UUID bookingId, UUID guestId, String guestName,
                         int rating, String comment, Instant createdAt) {
        public static Review from(com.micro_service.property.entity.PropertyReview review) {
            return new Review(review.getId(), review.getBookingId(), review.getGuestId(),
                    review.getGuestName(), review.getRating(), review.getComment(),
                    review.getCreatedAt());
        }
    }

    /** A posted review plus the listing score it produced, so the card can update. */
    public record ReviewResult(Review review, BigDecimal ratingAverage, long reviewCount) {}

    public record PropertyView(UUID id, UUID ownerId, String title, String description,
                               String address, BigDecimal pricePerNight, int maxGuests,
                               PropertyStatus status, List<Image> images,
                               List<Availability> availability,
                               Instant createdAt, Instant updatedAt,
                               BigDecimal ratingAverage, int reviewCount,
                               String moderationNote, Instant submittedAt, Instant moderatedAt) {
        public static PropertyView from(Property property) {
            return new PropertyView(property.getId(), property.getOwnerId(), property.getTitle(),
                    property.getDescription(), property.getAddress(), property.getPricePerNight(),
                    property.getMaxGuests(), property.getStatus(),
                    property.getImages().stream()
                            .sorted(Comparator.comparingInt(
                                    com.micro_service.property.entity.PropertyImage::getDisplayOrder))
                            .map(image -> new Image(image.getId(), image.getImageUrl(),
                                    image.getDisplayOrder()))
                            .toList(),
                    openRanges(property),
                    property.getCreatedAt(), property.getUpdatedAt(),
                    property.getRatingAverage(), property.getReviewCount(),
                    property.getModerationNote(), property.getSubmittedAt(),
                    property.getModeratedAt());
        }

        /**
         * Host-opened ranges with the dates already sold removed. Guests and
         * hosts both see what is genuinely bookable right now.
         */
        private static List<Availability> openRanges(Property property) {
            List<Availability> open = new ArrayList<>();
            List<PropertyBookingBlock> blocks = property.getBookingBlocks().stream()
                    .sorted(Comparator.comparing(PropertyBookingBlock::getAvailableFrom))
                    .toList();

            for (PropertyAvailability range : property.getAvailability()) {
                LocalDate cursor = range.getAvailableFrom();
                for (PropertyBookingBlock block : blocks) {
                    if (!block.getAvailableFrom().isBefore(range.getAvailableTo())
                            || !block.getAvailableTo().isAfter(range.getAvailableFrom())) {
                        continue;
                    }
                    if (block.getAvailableFrom().isAfter(cursor)) {
                        open.add(new Availability(null, cursor, block.getAvailableFrom()));
                    }
                    if (block.getAvailableTo().isAfter(cursor)) {
                        cursor = block.getAvailableTo();
                    }
                    if (!cursor.isBefore(range.getAvailableTo())) {
                        break;
                    }
                }
                if (cursor.isBefore(range.getAvailableTo())) {
                    open.add(new Availability(null, cursor, range.getAvailableTo()));
                }
            }

            open.sort(Comparator.comparing(Availability::availableFrom));
            return open;
        }
    }

    public record SearchPage(List<PropertyView> items, long total, int page, int size, int totalPages) {
    }
}
