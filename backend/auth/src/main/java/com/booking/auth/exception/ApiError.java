package com.booking.auth.exception;

import java.util.Map;

/**
 * JSON error body returned to clients. Matches the frontend's
 * {@code ApiErrorBody} shape: { code, message, fieldErrors }.
 */
public record ApiError(String code, String message, Map<String, String> fieldErrors) {
    public ApiError(String code, String message) {
        this(code, message, null);
    }
}
