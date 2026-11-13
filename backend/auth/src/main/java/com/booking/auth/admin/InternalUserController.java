package com.booking.auth.admin;

import com.booking.auth.entity.Role;
import com.booking.auth.repository.UserRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/**
 * Service-to-service: ids of the users holding some roles, so the chat
 * service can store "for all admins/moderators" notifications per person.
 * Not routed by nginx; requires the shared X-Service-Secret.
 */
@RestController
@RequestMapping("/internal/users")
public class InternalUserController {
    private final UserRepository users;
    private final byte[] secret;

    public InternalUserController(UserRepository users, @Value("${live-events.secret}") String secret) {
        this.users = users;
        this.secret = secret.getBytes(StandardCharsets.UTF_8);
    }

    @GetMapping("/ids")
    public List<UUID> idsByRole(@RequestHeader(value = "X-Service-Secret", required = false) String provided,
                                @RequestParam List<Role> roles) {
        if (provided == null || !MessageDigest.isEqual(secret, provided.getBytes(StandardCharsets.UTF_8))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Invalid service secret");
        }
        return users.findIdsByRoleIn(roles);
    }
}
