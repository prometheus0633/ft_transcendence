package com.booking.auth.exception;

import org.springframework.http.HttpStatus;

public class DisplayNameAlreadyUsedException extends ApiException {
    public DisplayNameAlreadyUsedException() {
        super(HttpStatus.CONFLICT, "DISPLAY_NAME_IN_USE", "Display name is already taken");
    }
}

