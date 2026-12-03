package com.micro_service.property.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class PropertyRequests {
    private PropertyRequests() {}

    public record Create(
            @NotBlank @Size(max = 200) String title,
            @Size(max = 10000) String description,
            @NotBlank @Size(max = 200)
            @Pattern(regexp = "(?i).*benguer+r?ir.*",
                    message = "Properties must be located in Benguerir") String address,
            @NotNull @DecimalMin(value = "0.01") BigDecimal pricePerNight,
            @Min(1) int maxGuests,
            List<@NotBlank @Size(max = 10_000_000) String> images,
            List<@Valid Availability> availability) {}

    public record Update(
            @Size(max = 200)
            @Pattern(regexp = "(?s).*\\S.*", message = "must not be blank") String title,
            @Size(max = 10000) String description,
            @Size(max = 200)
            @Pattern(regexp = "(?i).*benguer+r?ir.*",
                    message = "Properties must be located in Benguerir") String address,
            @DecimalMin(value = "0.01") BigDecimal pricePerNight,
            @Min(1) Integer maxGuests) {}

    public record Image(
            @NotBlank
            @Size(max = 10_000_000)
            @Pattern(regexp = "(?s)(data:image/(png|jpe?g|webp|gif);base64,|https://).+",
                    message = "must be a PNG, JPEG, WebP or GIF image") String imageUrl,
            Integer displayOrder) {}

    public record Availability(@NotNull LocalDate availableFrom, @NotNull LocalDate availableTo) {
        @AssertTrue(message = "availableTo must be after availableFrom")
        public boolean isValidRange() {
            return availableFrom != null && availableTo != null
                    && availableFrom.isBefore(availableTo);
        }
    }

    public record Decline(
            @jakarta.validation.constraints.NotBlank
            @Size(min = 5, max = 500) String reason) {}

    public record Review(
            @NotNull UUID bookingId,
            @Min(1) @jakarta.validation.constraints.Max(5) int rating,
            @Size(max = 2000) String comment) {}

    public record Reservation(@NotNull UUID bookingId,
                              @NotNull LocalDate availableFrom,
                              @NotNull LocalDate availableTo) {
        @AssertTrue(message = "availableTo must be after availableFrom")
        public boolean isValidRange() {
            return availableFrom != null && availableTo != null
                    && availableFrom.isBefore(availableTo);
        }
    }
}
