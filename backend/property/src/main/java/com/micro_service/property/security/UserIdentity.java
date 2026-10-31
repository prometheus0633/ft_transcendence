package com.micro_service.property.security;

import java.security.Principal;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

public final class UserIdentity {
    private UserIdentity() {}

    public static UUID resolve(Principal principal, String headerUserId) {
        String value = headerUserId;
        if (value == null && principal != null) {
            value = principal.getName();
        }
        if (value == null || value.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        try {
            return UUID.fromString(value);
        } catch (IllegalArgumentException exception) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,
                    "Authenticated user id must be a UUID");
        }
    }
}
