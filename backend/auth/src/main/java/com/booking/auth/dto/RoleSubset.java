package com.booking.auth.dto;

import com.booking.auth.entity.Role;
import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.Documented;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import static java.lang.annotation.ElementType.ANNOTATION_TYPE;
import static java.lang.annotation.ElementType.FIELD;
import static java.lang.annotation.ElementType.PARAMETER;
import static java.lang.annotation.ElementType.RECORD_COMPONENT;

/** Validates that a {@link Role} is one of an allowed subset. */
@Documented
@Constraint(validatedBy = RoleSubsetValidator.class)
@Target({FIELD, PARAMETER, RECORD_COMPONENT, ANNOTATION_TYPE})
@Retention(RetentionPolicy.RUNTIME)
public @interface RoleSubset {
    Role[] anyOf();

    String message() default "must be one of the allowed roles";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
