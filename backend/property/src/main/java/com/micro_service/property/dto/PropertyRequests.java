package com.micro_service.property.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.time.LocalTime;

public final class PropertyRequests {
    private PropertyRequests() {}

    public record Create(
            @NotBlank @Size(max = 200) String title,
            @Size(max = 10000) String description,
            @NotBlank @Size(max = 200) String address,
            @NotNull @DecimalMin(value = "0.01") BigDecimal pricePerNight,
            @Min(1) int maxGuests,
            List<@NotBlank @Size(max = 5_000_000) String> images,
            List<@Valid Availability> availability,
            @Size(max = 30) String propertyType,
            @Min(1) Integer bedrooms,
            @DecimalMin(value = "0.1") BigDecimal bathrooms,
            @DecimalMin(value = "0.0") BigDecimal cleaningFee,
            @Size(min = 3, max = 3) String currency,
            LocalTime checkInTime,
            LocalTime checkOutTime,
            Boolean instantBooking,
            @Size(max = 20) String cancellationPolicy,
            Set<@NotBlank @Size(max = 80) String> amenities) {}

    public record Update(
            @Size(max = 200) String title,
            @Size(max = 10000) String description,
            @Size(max = 200) String address,
            @DecimalMin(value = "0.01") BigDecimal pricePerNight,
            @Min(1) Integer maxGuests,
            @Size(max = 30) String propertyType,
            @Min(1) Integer bedrooms,
            @DecimalMin(value = "0.1") BigDecimal bathrooms,
            @DecimalMin(value = "0.0") BigDecimal cleaningFee,
            @Size(min = 3, max = 3) String currency,
            LocalTime checkInTime,
            LocalTime checkOutTime,
            Boolean instantBooking,
            @Size(max = 20) String cancellationPolicy,
            Set<@NotBlank @Size(max = 80) String> amenities) {}

    public record Image(@NotBlank @Size(max = 5_000_000) String imageUrl, Integer displayOrder) {}

    public record Availability(@NotNull LocalDate availableFrom, @NotNull LocalDate availableTo) {
        @AssertTrue(message = "availableTo must be after availableFrom")
        public boolean isValidRange() {
            return availableFrom != null && availableTo != null
                    && availableFrom.isBefore(availableTo);
        }
    }
}
