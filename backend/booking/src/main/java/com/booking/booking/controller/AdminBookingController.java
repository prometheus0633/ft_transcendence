package com.booking.booking.controller;

import com.booking.booking.dto.response.BookingResponse;
import com.booking.booking.service.BookingService;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Platform-wide reservation list for administrators (ADMIN role, see SecurityConfig). */
@RestController
@RequestMapping("/api/admin/bookings")
public class AdminBookingController {
    private final BookingService bookingService;

    public AdminBookingController(BookingService bookingService) {
        this.bookingService = bookingService;
    }

    @GetMapping
    public List<BookingResponse> all() {
        return bookingService.getAllBookings();
    }
}
