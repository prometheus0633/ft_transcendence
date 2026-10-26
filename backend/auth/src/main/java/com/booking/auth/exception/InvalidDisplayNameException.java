package com.booking.auth.exception;

import org.springframework.http.HttpStatus;

/** A display name that becomes blank or too short after trimming. */
public class InvalidDisplayNameException extends ApiException {
    public InvalidDisplayNameException() {
        super(HttpStatus.BAD_REQUEST, "INVALID_DISPLAY_NAME", "Display name must be 3-80 characters");
    }
}
