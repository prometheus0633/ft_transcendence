package com.booking.booking.service;

import com.booking.booking.dto.request.AddPropertyImageRequest;
import com.booking.booking.dto.request.CreateBookingRequest;
import com.booking.booking.dto.request.CreatePropertyRequest;
import com.booking.booking.dto.request.PropertyAvailabilityRequest;
import com.booking.booking.dto.response.BookingResponse;
import com.booking.booking.dto.response.PropertyAvailabilityResponse;
import com.booking.booking.dto.response.PropertyImageResponse;
import com.booking.booking.dto.response.PropertyResponse;
import com.booking.booking.entity.Booking;
import com.booking.booking.entity.BookingStatus;
import com.booking.booking.entity.BookingStatusHistory;
import com.booking.booking.entity.Property;
import com.booking.booking.entity.PropertyAvailability;
import com.booking.booking.entity.PropertyImage;
import com.booking.booking.entity.PropertyStatus;
import com.booking.booking.exception.BookingConflictException;
import com.booking.booking.exception.BookingForbiddenException;
import com.booking.booking.exception.BookingValidationException;
import com.booking.booking.exception.ResourceNotFoundException;
import com.booking.booking.repository.BookingRepository;
import com.booking.booking.repository.BookingStatusHistoryRepository;
import com.booking.booking.repository.PropertyAvailabilityRepository;
import com.booking.booking.repository.PropertyRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Collection;
import java.util.Comparator;
import java.util.Iterator;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BookingService {

    private static final String DEFAULT_CURRENCY = "USD";
    private static final Collection<BookingStatus> ACTIVE_STATUSES =
            List.of(BookingStatus.PENDING_PAYMENT, BookingStatus.CONFIRMED);

    private final PropertyRepository propertyRepository;
    private final BookingRepository bookingRepository;
    private final BookingStatusHistoryRepository historyRepository;
    private final PropertyAvailabilityRepository availabilityRepository;

    public BookingService(
            PropertyRepository propertyRepository,
            BookingRepository bookingRepository,
            BookingStatusHistoryRepository historyRepository,
            PropertyAvailabilityRepository availabilityRepository
    ) {
        this.propertyRepository = propertyRepository;
        this.bookingRepository = bookingRepository;
        this.historyRepository = historyRepository;
        this.availabilityRepository = availabilityRepository;
    }

    @Transactional
    public PropertyResponse createProperty(UUID hostId, CreatePropertyRequest request) {
        requireUser(hostId);
        Property property = new Property(
                hostId,
                request.title().trim(),
                request.address().trim(),
                money(request.pricePerNight()),
                request.maxGuests()
        );
        property.setDescription(normalizeOptional(request.description()));
        for (PropertyAvailabilityRequest range : request.availability()) {
            validateAvailabilityRange(range.availableFrom(), range.availableTo());
            property.addAvailability(new PropertyAvailability(
                    property, range.availableFrom(), range.availableTo()
            ));
        }
        mergeAvailability(property);
        return toPropertyResponse(propertyRepository.save(property));
    }

    @Transactional(readOnly = true)
    public PropertyResponse getProperty(UUID propertyId) {
        return toPropertyResponse(findProperty(propertyId));
    }

    @Transactional(readOnly = true)
    public List<PropertyResponse> listPublishedProperties() {
        return propertyRepository.findByStatusOrderByCreatedAtDesc(PropertyStatus.PUBLISHED)
                .stream()
                .map(this::toPropertyResponse)
                .toList();
    }

    @Transactional
    public PropertyResponse addPropertyImage(
            UUID hostId,
            UUID propertyId,
            AddPropertyImageRequest request
    ) {
        Property property = findProperty(propertyId);
        requireHost(property, hostId);
        property.addImage(new PropertyImage(property, request.imageUrl().trim(), request.displayOrder()));
        return toPropertyResponse(propertyRepository.save(property));
    }

    @Transactional
    public PropertyResponse addPropertyAvailability(
            UUID hostId,
            UUID propertyId,
            PropertyAvailabilityRequest request
    ) {
        Property property = findProperty(propertyId);
        requireHost(property, hostId);
        validateAvailabilityRange(request.availableFrom(), request.availableTo());
        property.addAvailability(new PropertyAvailability(
                property, request.availableFrom(), request.availableTo()
        ));
        mergeAvailability(property);
        return toPropertyResponse(propertyRepository.save(property));
    }

    @Transactional
    public PropertyResponse updatePropertyAvailability(
            UUID hostId,
            UUID propertyId,
            UUID availabilityId,
            PropertyAvailabilityRequest request
    ) {
        Property property = findProperty(propertyId);
        requireHost(property, hostId);
        PropertyAvailability range = findAvailability(property, availabilityId);
        rejectAvailabilityChangeIfBooked(property, range);
        validateAvailabilityRange(request.availableFrom(), request.availableTo());
        range.setAvailableFrom(request.availableFrom());
        range.setAvailableTo(request.availableTo());
        mergeAvailability(property);
        return toPropertyResponse(propertyRepository.save(property));
    }

    @Transactional
    public void deletePropertyAvailability(UUID hostId, UUID propertyId, UUID availabilityId) {
        Property property = findProperty(propertyId);
        requireHost(property, hostId);
        PropertyAvailability range = findAvailability(property, availabilityId);
        rejectAvailabilityChangeIfBooked(property, range);
        property.getAvailability().remove(range);
        availabilityRepository.delete(range);
    }

    @Transactional
    public BookingResponse createBooking(UUID guestId, CreateBookingRequest request) {
        requireUser(guestId);
        validateDates(request.checkIn(), request.checkOut());

        Property property = findProperty(request.propertyId());
        if (property.getStatus() != PropertyStatus.PUBLISHED) {
            throw new BookingValidationException("Property is not available for booking");
        }
        if (request.guestCount() > property.getMaxGuests()) {
            throw new BookingValidationException("Guest count exceeds the property's maximum capacity");
        }
        validateBookingAvailability(property, request.checkIn(), request.checkOut());
        if (bookingRepository.existsByPropertyIdAndStatusInAndCheckInLessThanAndCheckOutGreaterThan(
                property.getId(), ACTIVE_STATUSES, request.checkOut(), request.checkIn())) {
            throw new BookingConflictException("Property is already booked for the requested dates");
        }

        long nights = ChronoUnit.DAYS.between(request.checkIn(), request.checkOut());
        BigDecimal total = property.getPricePerNight()
                .multiply(BigDecimal.valueOf(nights))
                .setScale(2, RoundingMode.HALF_UP);
        Booking booking = new Booking(
                property, guestId, request.checkIn(), request.checkOut(),
                request.guestCount(), total, DEFAULT_CURRENCY
        );
        Booking saved = bookingRepository.save(booking);
        historyRepository.save(new BookingStatusHistory(
                saved, null, BookingStatus.PENDING_PAYMENT, guestId
        ));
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
        historyRepository.save(new BookingStatusHistory(
                saved, previousStatus, BookingStatus.CANCELLED, guestId
        ));
        return toBookingResponse(saved);
    }

    private Property findProperty(UUID propertyId) {
        return propertyRepository.findById(propertyId)
                .orElseThrow(() -> new ResourceNotFoundException("Property not found: " + propertyId));
    }

    private PropertyAvailability findAvailability(Property property, UUID availabilityId) {
        return property.getAvailability().stream()
                .filter(range -> range.getId().equals(availabilityId))
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Availability range not found: " + availabilityId
                ));
    }

    private void validateAvailabilityRange(LocalDate availableFrom, LocalDate availableTo) {
        if (availableFrom == null || availableTo == null || availableTo.isBefore(availableFrom)) {
            throw new BookingValidationException("Availability end must be on or after its start");
        }
    }

    private void validateBookingAvailability(
            Property property,
            LocalDate checkIn,
            LocalDate checkOut
    ) {
        List<PropertyAvailability> ranges = property.getAvailability();
        LocalDate night = checkIn;
        while (night.isBefore(checkOut)) {
            LocalDate currentNight = night;
            boolean covered = ranges.stream().anyMatch(range ->
                    !currentNight.isBefore(range.getAvailableFrom())
                            && !currentNight.isAfter(range.getAvailableTo())
            );
            if (!covered) {
                throw new BookingValidationException(
                        "Requested dates are outside the property's availability"
                );
            }
            night = night.plusDays(1);
        }
    }

    private void rejectAvailabilityChangeIfBooked(
            Property property,
            PropertyAvailability range
    ) {
        if (bookingRepository.existsByPropertyIdAndStatusInAndCheckInLessThanAndCheckOutGreaterThan(
                property.getId(),
                ACTIVE_STATUSES,
                range.getAvailableTo().plusDays(1),
                range.getAvailableFrom()
        )) {
            throw new BookingConflictException(
                    "Availability cannot be changed because it contains an active booking"
            );
        }
    }

    private void mergeAvailability(Property property) {
        property.getAvailability().sort(Comparator.comparing(PropertyAvailability::getAvailableFrom));
        Iterator<PropertyAvailability> iterator = property.getAvailability().iterator();
        if (!iterator.hasNext()) {
            return;
        }
        PropertyAvailability current = iterator.next();
        while (iterator.hasNext()) {
            PropertyAvailability next = iterator.next();
            if (!next.getAvailableFrom().isAfter(current.getAvailableTo().plusDays(1))) {
                if (next.getAvailableTo().isAfter(current.getAvailableTo())) {
                    current.setAvailableTo(next.getAvailableTo());
                }
                iterator.remove();
            } else {
                current = next;
            }
        }
    }

    private Booking findBooking(UUID bookingId) {
        return bookingRepository.findById(bookingId)
                .orElseThrow(() -> new ResourceNotFoundException("Booking not found: " + bookingId));
    }

    private void requireHost(Property property, UUID hostId) {
        requireUser(hostId);
        if (!property.getHostId().equals(hostId)) {
            throw new BookingForbiddenException("You are not allowed to modify this property");
        }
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

    private BigDecimal money(BigDecimal amount) {
        return amount.setScale(2, RoundingMode.HALF_UP);
    }

    private String normalizeOptional(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private PropertyResponse toPropertyResponse(Property property) {
        return new PropertyResponse(
                property.getId(), property.getHostId(), property.getTitle(),
                property.getDescription(), property.getAddress(), property.getPricePerNight(),
                property.getMaxGuests(),
                property.getStatus(),
                property.getImages().stream()
                        .map(image -> new PropertyImageResponse(
                                image.getId(), image.getImageUrl(), image.getDisplayOrder()))
                        .toList(),
                property.getAvailability().stream()
                        .map(range -> new PropertyAvailabilityResponse(
                                range.getId(), range.getAvailableFrom(), range.getAvailableTo()))
                        .toList(),
                property.getCreatedAt(), property.getUpdatedAt()
        );
    }

    private BookingResponse toBookingResponse(Booking booking) {
        return new BookingResponse(
                booking.getId(), booking.getProperty().getId(), booking.getGuestId(),
                booking.getCheckIn(), booking.getCheckOut(), booking.getGuestCount(),
                ChronoUnit.DAYS.between(booking.getCheckIn(), booking.getCheckOut()),
                booking.getTotalAmount(), booking.getCurrency(), booking.getStatus(),
                booking.getPaymentStatus(), booking.getCreatedAt(), booking.getUpdatedAt()
        );
    }
}
