package com.booking.booking.controller;

import com.booking.booking.dto.request.CreateBookingRequest;
import com.booking.booking.dto.response.BookingResponse;
import com.booking.booking.security.AuthenticatedUser;
import com.booking.booking.service.BookingService;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/bookings")
public class BookingController {

    private final BookingService bookingService;
    private final AuthenticatedUser authenticatedUser;

    public BookingController(BookingService bookingService, AuthenticatedUser authenticatedUser) {
        this.bookingService = bookingService;
        this.authenticatedUser = authenticatedUser;
    }

    @PostMapping
    public ResponseEntity<BookingResponse> createBooking(
            Authentication authentication,
            @Valid @RequestBody CreateBookingRequest request
    ) {
        BookingResponse response = bookingService.createBooking(
                authenticatedUser.id(authentication), request
        );
        return ResponseEntity.created(URI.create("/api/bookings/" + response.id())).body(response);
    }

    @GetMapping("/me")
    public List<BookingResponse> getMyBookings(Authentication authentication) {
        return bookingService.getGuestBookings(authenticatedUser.id(authentication));
    }

    @GetMapping("/host")
    public List<BookingResponse> getHostBookings(Authentication authentication) {
        return bookingService.getHostBookings(authenticatedUser.id(authentication));
    }

    @GetMapping("/{bookingId}")
    public BookingResponse getBooking(
            Authentication authentication,
            @PathVariable UUID bookingId
    ) {
        return bookingService.getBooking(authenticatedUser.id(authentication), bookingId);
    }

    @PatchMapping("/{bookingId}/cancel")
    public BookingResponse cancelBooking(
            Authentication authentication,
            @PathVariable UUID bookingId
    ) {
        return bookingService.cancelBooking(authenticatedUser.id(authentication), bookingId);
    }

    /** Host decision on a stay request. Ownership is checked against the listing. */
    @PatchMapping("/{bookingId}/accept")
    public BookingResponse acceptBooking(
            Authentication authentication,
            @PathVariable UUID bookingId
    ) {
        return bookingService.acceptBooking(authenticatedUser.id(authentication), bookingId);
    }

    @PatchMapping("/{bookingId}/decline")
    public BookingResponse declineBooking(
            Authentication authentication,
            @PathVariable UUID bookingId
    ) {
        return bookingService.declineBooking(authenticatedUser.id(authentication), bookingId);
    }
}
