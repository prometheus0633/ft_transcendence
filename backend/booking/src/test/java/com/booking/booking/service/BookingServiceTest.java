package com.booking.booking.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.booking.booking.dto.request.CreateBookingRequest;
import com.booking.booking.entity.Booking;
import com.booking.booking.exception.BookingValidationException;
import com.booking.booking.repository.BookingRepository;
import com.booking.booking.repository.BookingStatusHistoryRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class BookingServiceTest {
    @Mock
    private BookingRepository bookingRepository;
    @Mock
    private BookingStatusHistoryRepository historyRepository;
    @Mock
    private PropertyAvailabilityClient propertyClient;

    private BookingService service;

    @BeforeEach
    void setUp() {
        service = new BookingService(bookingRepository, historyRepository, propertyClient);
    }

    @Test
    void rejectsGuestCountAbovePropertyLimit() {
        UUID propertyId = UUID.randomUUID();
        when(propertyClient.details(propertyId))
                .thenReturn(new PropertyAvailabilityClient.PropertyDetails(
                        BigDecimal.TEN, 2));
        CreateBookingRequest request = request(propertyId, 3, null);

        assertThrows(BookingValidationException.class,
                () -> service.createBooking(UUID.randomUUID(), request));
        verify(propertyClient, never()).reserve(propertyId, request);
    }

    @Test
    void rejectsClientTotalThatDoesNotMatchServerPrice() {
        UUID propertyId = UUID.randomUUID();
        when(propertyClient.details(propertyId))
                .thenReturn(new PropertyAvailabilityClient.PropertyDetails(
                        BigDecimal.TEN, 4));
        CreateBookingRequest request = request(propertyId, 1, BigDecimal.ONE);

        assertThrows(BookingValidationException.class,
                () -> service.createBooking(UUID.randomUUID(), request));
        verify(propertyClient, never()).reserve(propertyId, request);
    }

    @Test
    void calculatesTotalFromPropertyPrice() {
        UUID propertyId = UUID.randomUUID();
        UUID guestId = UUID.randomUUID();
        when(propertyClient.details(propertyId))
                .thenReturn(new PropertyAvailabilityClient.PropertyDetails(
                        BigDecimal.TEN, 4));
        when(bookingRepository.save(org.mockito.ArgumentMatchers.any(Booking.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        var response = service.createBooking(guestId, request(propertyId, 1, null));

        assertEquals(0, new BigDecimal("20.00").compareTo(response.totalAmount()));
        verify(propertyClient).reserve(propertyId, request(propertyId, 1, null));
    }

    private CreateBookingRequest request(UUID propertyId, int guests, BigDecimal total) {
        return new CreateBookingRequest(propertyId, LocalDate.of(2030, 1, 1),
                LocalDate.of(2030, 1, 3), guests, total, "USD");
    }
}
