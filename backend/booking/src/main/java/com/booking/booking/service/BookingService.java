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
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.dao.DataIntegrityViolationException;

@Service
public class BookingService {

    private static final Collection<BookingStatus> ACTIVE_STATUSES =
            List.of(BookingStatus.PENDING_PAYMENT, BookingStatus.CONFIRMED);

    private final BookingRepository bookingRepository;
    private final BookingStatusHistoryRepository historyRepository;
    private final PropertyAvailabilityClient propertyAvailabilityClient;

    public BookingService(
            BookingRepository bookingRepository,
            BookingStatusHistoryRepository historyRepository,
            PropertyAvailabilityClient propertyAvailabilityClient
    ) {
        this.bookingRepository = bookingRepository;
        this.historyRepository = historyRepository;
        this.propertyAvailabilityClient = propertyAvailabilityClient;
    }

    @Transactional
    public BookingResponse createBooking(UUID guestId, CreateBookingRequest request) {
        requireUser(guestId);
        validateDates(request.checkIn(), request.checkOut());
        PropertyAvailabilityClient.PropertyDetails property =
                propertyAvailabilityClient.details(request.propertyId());
        if (request.guestCount() > property.maxGuests()) {
            throw new BookingValidationException("Guest count exceeds the property's maximum");
        }
        long nights = ChronoUnit.DAYS.between(request.checkIn(), request.checkOut());
        java.math.BigDecimal calculatedAmount = property.pricePerNight()
                .multiply(java.math.BigDecimal.valueOf(nights));
        if (request.totalAmount() != null
                && request.totalAmount().compareTo(calculatedAmount) != 0) {
            throw new BookingValidationException("Total amount does not match the property price");
        }

        if (bookingRepository.existsByPropertyIdAndStatusInAndCheckInLessThanAndCheckOutGreaterThan(
                request.propertyId(), ACTIVE_STATUSES, request.checkOut(), request.checkIn())) {
            throw new BookingConflictException("Property is already booked for the requested dates");
        }

        propertyAvailabilityClient.reserve(request.propertyId(), request);
        try {
            Booking booking = new Booking(
                    request.propertyId(), guestId, request.checkIn(), request.checkOut(),
                    request.guestCount(), calculatedAmount, request.currency()
            );
            Booking saved = bookingRepository.save(booking);
            historyRepository.save(new BookingStatusHistory(
                    saved, null, BookingStatus.PENDING_PAYMENT, guestId
            ));
            return toBookingResponse(saved);
        } catch (DataIntegrityViolationException exception) {
            propertyAvailabilityClient.release(request.propertyId(), request.checkIn(),
                    request.checkOut());
            throw new BookingConflictException("Property is already booked for the requested dates");
        } catch (RuntimeException exception) {
            propertyAvailabilityClient.release(request.propertyId(), request.checkIn(),
                    request.checkOut());
            throw exception;
        }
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

    @Transactional(readOnly = true)
    public List<BookingResponse> getHostBookings(UUID ownerId) {
        requireUser(ownerId);
        List<UUID> propertyIds = propertyAvailabilityClient.ownedPropertyIds(ownerId);
        if (propertyIds.isEmpty()) {
            return List.of();
        }
        return bookingRepository.findByPropertyIdInOrderByCreatedAtDesc(propertyIds)
                .stream().map(this::toBookingResponse).toList();
    }

    @Transactional
    public BookingResponse cancelBooking(UUID guestId, UUID bookingId) {
        Booking booking = findBooking(bookingId);
        requireGuest(booking, guestId);
        if (booking.getStatus() != BookingStatus.PENDING_PAYMENT
                && booking.getStatus() != BookingStatus.CONFIRMED) {
            throw new BookingValidationException("Booking cannot be cancelled in its current status");
        }
        BookingStatus previousStatus = booking.getStatus();
        booking.cancel();
        Booking saved = bookingRepository.save(booking);
        propertyAvailabilityClient.release(booking.getPropertyId(), booking.getCheckIn(),
                booking.getCheckOut());
        historyRepository.save(new BookingStatusHistory(
                saved, previousStatus, BookingStatus.CANCELLED, guestId
        ));
        return toBookingResponse(saved);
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
