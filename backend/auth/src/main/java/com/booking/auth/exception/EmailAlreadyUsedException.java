package com.booking.auth.exception;

import org.springframework.http.HttpStatus;

public class EmailAlreadyUsedException extends ApiException {
    public EmailAlreadyUsedException() {
        super(HttpStatus.CONFLICT, "EMAIL_IN_USE", "Email is already registered");
    }
}
