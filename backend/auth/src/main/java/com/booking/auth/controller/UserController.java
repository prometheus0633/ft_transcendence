package com.booking.auth.controller;

import com.booking.auth.dto.ChangePasswordRequest;
import com.booking.auth.dto.PublicProfile;
import com.booking.auth.dto.UpdateProfileRequest;
import com.booking.auth.dto.UserResponse;
import com.booking.auth.security.AuthenticatedUser;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import com.booking.auth.service.UserService;

/**
 * Current-user endpoints. The principal is resolved from the verified access
 * token, so there is no path/body user id to tamper with.
 */
@RestController
@RequestMapping("/api/users")
public class UserController {
    private final UserService userService;

    public UserController(UserService userService) {
        this.userService = userService;
    }

    @GetMapping("/me")
    public UserResponse me(@AuthenticationPrincipal AuthenticatedUser principal) {
        return userService.getById(principal.id());
    }

    /**
     * Look up display names for chat peers and listing hosts. Any signed-in
     * user may call it; only public fields are returned.
     */
    @GetMapping("/profiles")
    public List<PublicProfile> profiles(@RequestParam("ids") List<UUID> ids,
                                        @AuthenticationPrincipal AuthenticatedUser principal) {
        return userService.profiles(ids.subList(0, Math.min(ids.size(), 60)));
    }

    @PatchMapping("/me")
    public UserResponse updateProfile(@AuthenticationPrincipal AuthenticatedUser principal,
                                      @Valid @RequestBody UpdateProfileRequest request) {
        return userService.updateProfile(principal.id(), request);
    }

    @PutMapping("/me/password")
    public ResponseEntity<Void> changePassword(@AuthenticationPrincipal AuthenticatedUser principal,
                                               @Valid @RequestBody ChangePasswordRequest request) {
        userService.changePassword(principal.id(), request);
        return ResponseEntity.noContent().build();
    }
}
