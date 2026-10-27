package com.booking.auth.dto;

import com.booking.auth.entity.Role;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import java.util.Arrays;

public class RoleSubsetValidator implements ConstraintValidator<RoleSubset, Role> {
    private Role[] allowed;

    @Override
    public void initialize(RoleSubset constraint) {
        this.allowed = constraint.anyOf();
    }

    @Override
    public boolean isValid(Role value, ConstraintValidatorContext context) {
        // null is handled separately by @NotNull.
        return value == null || Arrays.asList(allowed).contains(value);
    }
}
