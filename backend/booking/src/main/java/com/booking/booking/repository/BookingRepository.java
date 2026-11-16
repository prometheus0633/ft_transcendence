package com.booking.booking.repository;

import com.booking.booking.entity.Booking;
import com.booking.booking.entity.BookingStatus;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BookingRepository extends JpaRepository<Booking, UUID> {

    List<Booking> findByGuestIdOrderByCreatedAtDesc(UUID guestId);

    // Admin overview of every reservation on the platform.
    List<Booking> findAllByOrderByCreatedAtDesc();

    long countByStatus(BookingStatus status);

    List<Booking> findByPropertyIdInOrderByCheckInAsc(Collection<UUID> propertyIds);

    boolean existsByPropertyIdAndStatusInAndCheckInLessThanAndCheckOutGreaterThan(
            UUID propertyId,
            Collection<BookingStatus> statuses,
            LocalDate checkOut,
            LocalDate checkIn
    );

}
