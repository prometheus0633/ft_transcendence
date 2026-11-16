package com.booking.booking.service;

import com.booking.booking.dto.request.CreateBookingRequest;
import com.booking.booking.dto.response.BookingResponse;
import com.booking.booking.entity.Booking;
import com.booking.booking.entity.BookingStatus;
import com.booking.booking.entity.BookingStatusHistory;
import com.booking.booking.exception.BookingConflictException;
import com.booking.booking.exception.BookingForbiddenException;
import com.booking.booking.exception.BookingValidationException;
import com.booking.booking.exception.ResourceNotFoundException;
import com.booking.booking.repository.BookingRepository;
import com.booking.booking.repository.BookingStatusHistoryRepository;
import com.booking.booking.service.PropertyAvailabilityClient.PropertySnapshot;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BookingService {

    private static final Logger log = LoggerFactory.getLogger(BookingService.class);

    // Statuses that hold the calendar: a request awaiting the host counts, so
    // two guests cannot both ask for the same nights.
    private static final Collection<BookingStatus> ACTIVE_STATUSES =
            List.of(BookingStatus.PENDING_PAYMENT, BookingStatus.PENDING_HOST,
                    BookingStatus.CONFIRMED);

    private final BookingRepository bookingRepository;
    private final BookingStatusHistoryRepository historyRepository;
    private final PropertyAvailabilityClient propertyAvailabilityClient;
    private final MeterRegistry meters;
    private final LiveEventPublisher liveEvents;

    public BookingService(
            BookingRepository bookingRepository,
            BookingStatusHistoryRepository historyRepository,
            PropertyAvailabilityClient propertyAvailabilityClient,
            MeterRegistry meters,
            LiveEventPublisher liveEvents
    ) {
        this.bookingRepository = bookingRepository;
        this.historyRepository = historyRepository;
        this.propertyAvailabilityClient = propertyAvailabilityClient;
        this.meters = meters;
        this.liveEvents = liveEvents;
        // Business metrics for Grafana: current bookings per status.
        for (BookingStatus status : BookingStatus.values()) {
            Gauge.builder("rentright_bookings", bookingRepository, repo -> repo.countByStatus(status))
                    .tag("status", status.name())
                    .description("Bookings by status")
                    .register(meters);
        }
    }

    private void record(String event, Booking booking, UUID actorId, UUID hostId) {
        meters.counter("rentright_booking_events", "event", event).increment();
        liveEvents.bookingChanged(event, booking.getId(), booking.getPropertyId(), booking.getGuestId(),
                hostId, booking.getStatus().name(), booking.getCheckIn(), booking.getCheckOut());
        log.info("booking_{} bookingId={} propertyId={} actorId={} nights={}", event,
                booking.getId(), booking.getPropertyId(), actorId,
                java.time.temporal.ChronoUnit.DAYS.between(booking.getCheckIn(), booking.getCheckOut()));
    }

    /** Every reservation on the platform, newest first (admin only). */
    @Transactional(readOnly = true)
    public List<BookingResponse> getAllBookings() {
        return bookingRepository.findAllByOrderByCreatedAtDesc()
                .stream()
                .map(this::toBookingResponse)
                .toList();
    }

    @Transactional
    public BookingResponse createBooking(UUID guestId, CreateBookingRequest request) {
        requireUser(guestId);
        validateDates(request.checkIn(), request.checkOut());
        if (request.checkIn().isBefore(LocalDate.now())) {
            throw new BookingValidationException("Check-in cannot be in the past");
        }
        if (request.guestCount() < 1) {
            throw new BookingValidationException("At least one guest is required");
        }

        // The listing is authoritative for price, capacity and publication.
        PropertySnapshot property = propertyAvailabilityClient.fetch(request.propertyId());
        if (!"PUBLISHED".equalsIgnoreCase(property.status())) {
            throw new BookingConflictException("This stay is no longer open for booking");
        }
        if (guestId.equals(property.ownerId())) {
            throw new BookingValidationException("You cannot book your own listing");
        }
        if (property.maxGuests() > 0 && request.guestCount() > property.maxGuests()) {
            throw new BookingValidationException("This stay sleeps up to "
                    + property.maxGuests() + " guests");
        }
        if (property.pricePerNight() == null
                || property.pricePerNight().compareTo(BigDecimal.ZERO) <= 0) {
            throw new BookingConflictException("This stay has no valid nightly price");
        }

        long nights = ChronoUnit.DAYS.between(request.checkIn(), request.checkOut());
        BigDecimal total = property.pricePerNight()
                .multiply(BigDecimal.valueOf(nights))
                .setScale(2, RoundingMode.HALF_UP);

        if (bookingRepository
                .existsByPropertyIdAndStatusInAndCheckInLessThanAndCheckOutGreaterThan(
                        request.propertyId(), ACTIVE_STATUSES, request.checkOut(),
                        request.checkIn())) {
            throw new BookingConflictException("Those dates are already booked");
        }

        Booking booking = new Booking(
                request.propertyId(), guestId, request.checkIn(), request.checkOut(),
                request.guestCount(), total, request.currency()
        );
        // Flush before touching the calendar so the overlap constraint is checked
        // while we can still back out cleanly.
        Booking saved = bookingRepository.saveAndFlush(booking);

        try {
            // The dates are held right away, but the stay is only confirmed once
            // the host accepts the request.
            propertyAvailabilityClient.reserve(saved.getPropertyId(), saved.getId(),
                    saved.getCheckIn(), saved.getCheckOut());
            historyRepository.save(new BookingStatusHistory(
                    saved, null, BookingStatus.PENDING_HOST, guestId
            ));
            record("created", saved, guestId, property.ownerId());
        } catch (RuntimeException exception) {
            releaseQuietly(saved);
            throw exception;
        }
        return toBookingResponse(saved);
    }

    @Transactional(readOnly = true)
    public BookingResponse getBooking(UUID userId, UUID bookingId) {
        Booking booking = findBooking(bookingId);
        requireGuest(booking, userId);
        return toBookingResponse(booking);
    }

    @Transactional(readOnly = true)
    public List<BookingResponse> getGuestBookings(UUID guestId) {
        requireUser(guestId);
        return bookingRepository.findByGuestIdOrderByCreatedAtDesc(guestId)
                .stream()
                .map(this::toBookingResponse)
                .toList();
    }

    /** Every booking made against a listing owned by this host. */
    @Transactional(readOnly = true)
    public List<BookingResponse> getHostBookings(UUID hostId) {
        requireUser(hostId);
        List<UUID> propertyIds = propertyAvailabilityClient.ownedPropertyIds(hostId);
        if (propertyIds.isEmpty()) {
            return List.of();
        }
        return bookingRepository.findByPropertyIdInOrderByCheckInAsc(propertyIds)
                .stream()
                .map(this::toBookingResponse)
                .toList();
    }

    @Transactional
    public BookingResponse cancelBooking(UUID guestId, UUID bookingId) {
        Booking booking = findBooking(bookingId);
        requireGuest(booking, guestId);
        if (booking.getStatus() != BookingStatus.PENDING_PAYMENT
                && booking.getStatus() != BookingStatus.PENDING_HOST
                && booking.getStatus() != BookingStatus.CONFIRMED) {
            throw new BookingValidationException("Booking cannot be cancelled in its current status");
        }
        if (booking.getCheckIn().isBefore(LocalDate.now())) {
            throw new BookingValidationException(
                    "This stay has already started and can no longer be cancelled");
        }
        BookingStatus previousStatus = booking.getStatus();
        booking.cancel();
        Booking saved = bookingRepository.saveAndFlush(booking);

        // Put the dates back on the host's calendar. If the property service is
        // unreachable the cancellation is rolled back so dates are never lost.
        propertyAvailabilityClient.release(saved.getPropertyId(), saved.getId());

        historyRepository.save(new BookingStatusHistory(
                saved, previousStatus, BookingStatus.CANCELLED, guestId
        ));
        record("cancelled", saved, guestId, hostOf(saved));
        return toBookingResponse(saved);
    }

    /** The listing's owner, so a cancellation reaches the host live. Best effort. */
    private UUID hostOf(Booking booking) {
        try {
            return propertyAvailabilityClient.fetch(booking.getPropertyId()).ownerId();
        } catch (RuntimeException unavailable) {
            return null;
        }
    }

    /** The host approves a pending request; the dates were already held. */
    @Transactional
    public BookingResponse acceptBooking(UUID hostId, UUID bookingId) {
        Booking booking = pendingBookingForHost(hostId, bookingId);
        booking.acceptByHost();
        Booking saved = bookingRepository.saveAndFlush(booking);
        historyRepository.save(new BookingStatusHistory(
                saved, BookingStatus.PENDING_HOST, BookingStatus.CONFIRMED, hostId
        ));
        record("accepted", saved, hostId, hostId);
        return toBookingResponse(saved);
    }

    /** The host turns a request down and the held dates go back on the calendar. */
    @Transactional
    public BookingResponse declineBooking(UUID hostId, UUID bookingId) {
        Booking booking = pendingBookingForHost(hostId, bookingId);
        booking.declineByHost();
        Booking saved = bookingRepository.saveAndFlush(booking);

        // Releasing twice is safe, so a retried decline cannot lose the dates.
        propertyAvailabilityClient.release(saved.getPropertyId(), saved.getId());
        historyRepository.save(new BookingStatusHistory(
                saved, BookingStatus.PENDING_HOST, BookingStatus.DECLINED, hostId
        ));
        record("declined", saved, hostId, hostId);
        return toBookingResponse(saved);
    }

    /**
     * Loads a request that belongs to one of the host's listings. Ownership is
     * checked against the property service, because the booking row only knows
     * the listing id.
     */
    private Booking pendingBookingForHost(UUID hostId, UUID bookingId) {
        requireUser(hostId);
        Booking booking = findBooking(bookingId);
        PropertySnapshot property = propertyAvailabilityClient.fetch(booking.getPropertyId());
        if (!hostId.equals(property.ownerId())) {
            throw new BookingForbiddenException("This request is not for one of your listings");
        }
        if (booking.getStatus() != BookingStatus.PENDING_HOST) {
            throw new BookingValidationException("This request has already been answered");
        }
        return booking;
    }

    private void releaseQuietly(Booking booking) {
        try {
            propertyAvailabilityClient.release(booking.getPropertyId(), booking.getId());
        } catch (RuntimeException releaseFailure) {
            log.warn("Could not release dates for failed booking {}: {}",
                    booking.getId(), releaseFailure.getMessage());
        }
    }

    private Booking findBooking(UUID bookingId) {
        return bookingRepository.findById(bookingId)
                .orElseThrow(() -> new ResourceNotFoundException("Booking not found: " + bookingId));
    }

    private void requireGuest(Booking booking, UUID guestId) {
        requireUser(guestId);
        if (!booking.getGuestId().equals(guestId)) {
            throw new BookingForbiddenException("You are not allowed to access this booking");
        }
    }

    private void requireUser(UUID userId) {
        if (userId == null) {
            throw new BookingForbiddenException("Authenticated user is required");
        }
    }

    private void validateDates(LocalDate checkIn, LocalDate checkOut) {
        if (checkIn == null || checkOut == null || !checkOut.isAfter(checkIn)) {
            throw new BookingValidationException("Check-out must be after check-in");
        }
    }

    private BookingResponse toBookingResponse(Booking booking) {
        return new BookingResponse(
                booking.getId(), booking.getPropertyId(), booking.getGuestId(),
                booking.getCheckIn(), booking.getCheckOut(), booking.getGuestCount(),
                ChronoUnit.DAYS.between(booking.getCheckIn(), booking.getCheckOut()),
                booking.getTotalAmount(), booking.getCurrency(), booking.getStatus(),
                booking.getPaymentStatus(), booking.getCreatedAt(), booking.getUpdatedAt()
        );
    }
}
