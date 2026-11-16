package com.micro_service.property.service;

import com.micro_service.property.entity.Property;
import com.micro_service.property.entity.PropertyAvailability;
import com.micro_service.property.entity.PropertyBookingBlock;
import com.micro_service.property.entity.PropertyStatus;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;

/**
 * Catalogue search, evaluated by the database: free text, price range, guest
 * count, stay dates (open for the whole stay and not already booked, the same
 * rules the booking flow enforces) or "available on a day", plus sorting.
 */
public record PropertySearch(String q, BigDecimal minPrice, BigDecimal maxPrice, Integer guests,
                             LocalDate checkIn, LocalDate checkOut, LocalDate availableOn, String sort) {

    public static final List<String> SORTS = List.of("newest", "price_asc", "price_desc", "rating", "guests");

    public Specification<Property> toSpecification() {
        return (root, query, cb) -> {
            List<Predicate> where = new ArrayList<>();
            where.add(cb.equal(root.get("status"), PropertyStatus.PUBLISHED));

            if (q != null && !q.isBlank()) {
                String like = "%" + q.trim().toLowerCase(Locale.ROOT)
                        .replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
                where.add(cb.or(
                        cb.like(cb.lower(root.get("title")), like, '\\'),
                        cb.like(cb.lower(root.get("address")), like, '\\'),
                        cb.like(cb.lower(cb.coalesce(root.get("description"), "")), like, '\\')));
            }
            if (minPrice != null) where.add(cb.greaterThanOrEqualTo(root.get("pricePerNight"), minPrice));
            if (maxPrice != null) where.add(cb.lessThanOrEqualTo(root.get("pricePerNight"), maxPrice));
            if (guests != null && guests > 0) where.add(cb.greaterThanOrEqualTo(root.get("maxGuests"), guests));

            LocalDate from = checkIn;
            LocalDate to = checkOut;
            if ((from == null || to == null) && availableOn != null) {
                from = availableOn;
                to = availableOn.plusDays(1);
            }
            if (from != null && to != null && to.isAfter(from)) {
                // An open range covers the whole stay ...
                Subquery<Integer> open = query.subquery(Integer.class);
                Root<PropertyAvailability> range = open.from(PropertyAvailability.class);
                open.select(cb.literal(1)).where(
                        cb.equal(range.get("property"), root),
                        cb.lessThanOrEqualTo(range.get("availableFrom"), from),
                        cb.greaterThanOrEqualTo(range.get("availableTo"), to));
                where.add(cb.exists(open));
                // ... and no booking holds any of its nights.
                Subquery<Integer> taken = query.subquery(Integer.class);
                Root<PropertyBookingBlock> block = taken.from(PropertyBookingBlock.class);
                taken.select(cb.literal(1)).where(
                        cb.equal(block.get("property"), root),
                        cb.lessThan(block.get("availableFrom"), to),
                        cb.greaterThan(block.get("availableTo"), from));
                where.add(cb.not(cb.exists(taken)));
            }
            return cb.and(where.toArray(Predicate[]::new));
        };
    }

    public Sort toSort() {
        Sort tieBreak = Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by("id"));
        return switch (sort == null ? "newest" : sort) {
            case "price_asc" -> Sort.by(Sort.Direction.ASC, "pricePerNight").and(tieBreak);
            case "price_desc" -> Sort.by(Sort.Direction.DESC, "pricePerNight").and(tieBreak);
            case "rating" -> Sort.by(Sort.Order.desc("ratingAverage").nullsLast(), Sort.Order.desc("reviewCount"))
                    .and(tieBreak);
            case "guests" -> Sort.by(Sort.Direction.DESC, "maxGuests").and(tieBreak);
            default -> tieBreak;
        };
    }
}
