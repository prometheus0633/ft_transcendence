package com.booking.booking.gdpr;

import com.booking.booking.entity.Booking;
import com.booking.booking.entity.BookingStatus;
import com.booking.booking.entity.BookingStatusHistory;
import com.booking.booking.repository.BookingRepository;
import com.booking.booking.repository.BookingStatusHistoryRepository;
import com.booking.booking.service.LiveEventPublisher;
import com.booking.booking.service.PropertyAvailabilityClient;
import java.time.LocalDate;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * GDPR operations on booking data, called by the auth service.
 *
 * <p>Export: every booking the user made as a guest (with its status history)
 * and the reservations received on their listings, without the other guests'
 * identities.
 *
 * <p>Erasure: upcoming bookings are cancelled and their nights released, so
 * hosts are not left holding dates for an account that no longer exists.
 * Past bookings stay as accounting records; they only carry an opaque user id,
 * which no longer resolves to a person once the account is deleted.
 */
@Service
public class BookingGdprService {
    private static final Logger log = LoggerFactory.getLogger(BookingGdprService.class);
    private static final Set<BookingStatus> ACTIVE =
            EnumSet.of(BookingStatus.PENDING_PAYMENT, BookingStatus.PENDING_HOST, BookingStatus.CONFIRMED);

    private final BookingRepository bookings;
    private final BookingStatusHistoryRepository history;
    private final PropertyAvailabilityClient properties;
    private final LiveEventPublisher liveEvents;

    public BookingGdprService(BookingRepository bookings, BookingStatusHistoryRepository history,
                              PropertyAvailabilityClient properties, LiveEventPublisher liveEvents) {
        this.bookings = bookings;
        this.history = history;
        this.properties = properties;
        this.liveEvents = liveEvents;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> export(UUID userId) {
        List<Map<String, Object>> asGuest = bookings.findByGuestIdOrderByCreatedAtDesc(userId).stream()
                .map(booking -> {
                    Map<String, Object> row = describe(booking);
                    row.put("statusHistory", history.findByBookingIdOrderByCreatedAtAsc(booking.getId()).stream()
                            .map(this::describe).toList());
                    return row;
                })
                .toList();
        List<UUID> owned = properties.ownedPropertyIds(userId);
        List<Map<String, Object>> received = owned.isEmpty() ? List.of()
                : bookings.findByPropertyIdInOrderByCheckInAsc(owned).stream().map(this::describe).toList();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("bookingsAsGuest", asGuest);
        out.put("reservationsOnYourListings", received);
        return out;
    }

    /** Reasons the account cannot be deleted yet; empty when nothing blocks it. */
    @Transactional(readOnly = true)
    public Map<String, Object> blockers(UUID userId) {
        List<UUID> owned = properties.ownedPropertyIds(userId);
        LocalDate today = LocalDate.now();
        long upcomingGuests = owned.isEmpty() ? 0 : bookings.findByPropertyIdInOrderByCheckInAsc(owned).stream()
                .filter(b -> ACTIVE.contains(b.getStatus()) && !b.getCheckOut().isBefore(today))
                .filter(b -> !userId.equals(b.getGuestId()))
                .count();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("upcomingReservationsAsHost", upcomingGuests);
        out.put("blocked", upcomingGuests > 0);
        return out;
    }

    @Transactional
    public Map<String, Object> erase(UUID userId) {
        LocalDate today = LocalDate.now();
        int cancelled = 0;
        for (Booking booking : bookings.findByGuestIdOrderByCreatedAtDesc(userId)) {
            if (!ACTIVE.contains(booking.getStatus()) || booking.getCheckIn().isBefore(today)) continue;
            BookingStatus previous = booking.getStatus();
            booking.cancel();
            Booking saved = bookings.saveAndFlush(booking);
            // Releasing is idempotent; if the property service is down the
            // whole erasure rolls back and the user can retry.
            properties.release(saved.getPropertyId(), saved.getId());
            history.save(new BookingStatusHistory(saved, previous, BookingStatus.CANCELLED, userId));
            liveEvents.bookingChanged("cancelled", saved.getId(), saved.getPropertyId(), userId,
                    hostOf(saved), saved.getStatus().name(), saved.getCheckIn(), saved.getCheckOut());
            cancelled++;
        }
        log.info("gdpr_booking_erasure userId={} cancelled={}", userId, cancelled);
        return Map.of("cancelledUpcomingBookings", cancelled);
    }

    private UUID hostOf(Booking booking) {
        try {
            return properties.fetch(booking.getPropertyId()).ownerId();
        } catch (RuntimeException unavailable) {
            return null;
        }
    }

    private Map<String, Object> describe(Booking b) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("bookingId", b.getId());
        row.put("propertyId", b.getPropertyId());
        row.put("checkIn", b.getCheckIn().toString());
        row.put("checkOut", b.getCheckOut().toString());
        row.put("guests", b.getGuestCount());
        row.put("total", b.getTotalAmount());
        row.put("currency", b.getCurrency());
        row.put("status", b.getStatus().name());
        row.put("createdAt", String.valueOf(b.getCreatedAt()));
        return row;
    }

    private Map<String, Object> describe(BookingStatusHistory h) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("from", h.getOldStatus() == null ? null : h.getOldStatus().name());
        row.put("to", h.getNewStatus().name());
        row.put("at", String.valueOf(h.getCreatedAt()));
        return row;
    }
}
