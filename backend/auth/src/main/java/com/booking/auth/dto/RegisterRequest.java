package com.booking.auth.dto;

import com.booking.auth.entity.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Registration payload for client and owner accounts.
 */
public record RegisterRequest(
        @NotBlank @Email @Size(max = 254) String email,
        @NotBlank @Size(min = 8, max = 72) String password,
        @NotBlank @Size(min = 3, max = 80) String displayName,
        @NotBlank @jakarta.validation.constraints.Pattern(regexp = "\\+?[0-9]{9,15}")
        String phoneNumber,
        @NotNull @RoleSubset(anyOf = {Role.CLIENT, Role.OWNER}) Role role
) {
}
