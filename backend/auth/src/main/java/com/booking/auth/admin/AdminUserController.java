package com.booking.auth.admin;

import com.booking.auth.dto.AdminUpdateUserRequest;
import com.booking.auth.dto.UserPage;
import com.booking.auth.dto.UserResponse;
import com.booking.auth.entity.Role;
import com.booking.auth.security.AuthenticatedUser;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/** User administration. Secured to ROLE_ADMIN in SecurityConfig. */
@RestController
@RequestMapping("/api/admin/users")
public class AdminUserController {
    private final AdminUserService service;

    public AdminUserController(AdminUserService service) {
        this.service = service;
    }

    @GetMapping
    public UserPage list(@RequestParam(defaultValue = "") String q,
                         @RequestParam(required = false) Role role,
                         @RequestParam(defaultValue = "newest") String sort,
                         @RequestParam(defaultValue = "0") int page,
                         @RequestParam(defaultValue = "20") int size) {
        return service.search(q, role, sort, page, size);
    }

    @GetMapping("/{id}")
    public UserResponse get(@PathVariable UUID id) {
        return service.get(id);
    }

    @PatchMapping("/{id}")
    public UserResponse update(@AuthenticationPrincipal AuthenticatedUser admin, @PathVariable UUID id,
                               @Valid @RequestBody AdminUpdateUserRequest request) {
        return service.update(admin.id(), id, request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@AuthenticationPrincipal AuthenticatedUser admin, @PathVariable UUID id) {
        service.delete(admin.id(), id);
        return ResponseEntity.noContent().build();
    }
}
