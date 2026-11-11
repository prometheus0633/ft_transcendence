package com.booking.booking.exception;

public class BookingDependencyException extends RuntimeException {

    public BookingDependencyException(String message) {
        super(message);
    }

    public BookingDependencyException(String message, Throwable cause) {
        super(message, cause);
    }
}
