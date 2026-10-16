package com.booking.auth.exception;

import org.springframework.http.HttpStatus;

/** Thrown when a refresh/reset token is missing, expired, or already used. */
public class InvalidTokenException extends ApiException {
    public InvalidTokenException() {
        super(HttpStatus.UNAUTHORIZED, "INVALID_TOKEN", "Token is invalid or expired");
    }
}
