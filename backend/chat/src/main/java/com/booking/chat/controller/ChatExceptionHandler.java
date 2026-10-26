package com.booking.chat.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

/** Keeps application errors (bad request, not found) as JSON instead of a generic error page. */
@RestControllerAdvice
public class ChatExceptionHandler {
    public record ApiError(String code, String message) {}

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ApiError> handleResponseStatus(ResponseStatusException ex) {
        HttpStatus status = HttpStatus.resolve(ex.getStatusCode().value());
        String code = status != null ? status.name() : "ERROR";
        String message = ex.getReason() != null
                ? ex.getReason()
                : status != null ? status.getReasonPhrase() : "Request failed";
        return ResponseEntity.status(ex.getStatusCode()).body(new ApiError(code, message));
    }
}
