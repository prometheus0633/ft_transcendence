package com.booking.chat.controller;

import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.server.ResponseStatusException;

/**
 * Gives chat errors a JSON body the SPA can show. Without it Spring answers
 * with its default error document, whose only text is "Bad Request".
 */
@RestControllerAdvice
public class ChatExceptionHandler {

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, String>> handleStatus(ResponseStatusException exception) {
        HttpStatus status = HttpStatus.resolve(exception.getStatusCode().value());
        String reason = exception.getReason();
        return response(status != null ? status : HttpStatus.BAD_REQUEST,
                reason == null || reason.isBlank() ? "Request could not be processed" : reason);
    }

    @ExceptionHandler({HttpMessageNotReadableException.class,
            MethodArgumentTypeMismatchException.class})
    public ResponseEntity<Map<String, String>> handleMalformed(Exception exception) {
        return response(HttpStatus.BAD_REQUEST, "Request is malformed or has invalid values");
    }

    private ResponseEntity<Map<String, String>> response(HttpStatus status, String message) {
        return ResponseEntity.status(status)
                .body(Map.of("error", status.name(), "message", message));
    }
}
