package com.booking.auth.exception;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.mock.http.MockHttpInputMessage;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

class GlobalExceptionHandlerTest {
    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

    @Test
    void mapsMalformedBodyTo400() {
        var response = handler.handleUnreadableBody(new HttpMessageNotReadableException(
                "bad", new MockHttpInputMessage(new byte[0])));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).isEqualTo(
                new ApiError("MALFORMED_REQUEST", "Malformed request body"));
    }

    @Test
    void mapsUnknownRouteTo404() {
        var response = handler.handleNotFound(new NoResourceFoundException(HttpMethod.GET, "/missing"));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(response.getBody()).isEqualTo(new ApiError("NOT_FOUND", "Resource not found"));
    }

    @Test
    void mapsWrongMethodTo405() {
        var response = handler.handleMethodNotAllowed(
                new HttpRequestMethodNotSupportedException("POST"));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.METHOD_NOT_ALLOWED);
        assertThat(response.getBody()).isEqualTo(
                new ApiError("METHOD_NOT_ALLOWED", "HTTP method not allowed for this resource"));
    }

    @Test
    void mapsUnsupportedMediaTypeTo415() {
        var response = handler.handleUnsupportedMediaType(
                new HttpMediaTypeNotSupportedException("text/plain"));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNSUPPORTED_MEDIA_TYPE);
        assertThat(response.getBody()).isEqualTo(
                new ApiError("UNSUPPORTED_MEDIA_TYPE", "Content type is not supported"));
    }

    @Test
    void mapsDataConflictTo409() {
        var response = handler.handleDataIntegrity(new DataIntegrityViolationException("duplicate"));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(response.getBody()).isEqualTo(
                new ApiError("CONFLICT", "Request conflicts with existing data"));
    }
}
