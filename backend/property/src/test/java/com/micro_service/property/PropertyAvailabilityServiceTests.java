package com.micro_service.property;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.micro_service.property.dto.PropertyRequests;
import com.micro_service.property.entity.Property;
import com.micro_service.property.repository.PropertyRepository;
import com.micro_service.property.service.PropertyService;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.junit.jupiter.api.extension.ExtendWith;

@ExtendWith(MockitoExtension.class)
class PropertyAvailabilityServiceTests {
    private static final UUID OWNER_ID = UUID.randomUUID();

    @Mock
    private PropertyRepository repository;

    private PropertyService service;

    @BeforeEach
    void setUp() {
        service = new PropertyService(repository);
        when(repository.save(any(Property.class))).thenAnswer(invocation -> invocation.getArgument(0));
    }

    @Test
    void joinsAdjacentRangesDuringPropertyCreation() {
        Property property = service.create(OWNER_ID, createRequest(
                range("2026-11-01", "2026-11-03"),
                range("2026-11-03", "2026-11-05")));

        assertThat(property.getAvailability()).hasSize(1);
        assertThat(property.getAvailability().iterator().next().getAvailableFrom())
                .isEqualTo(LocalDate.parse("2026-11-01"));
        assertThat(property.getAvailability().iterator().next().getAvailableTo())
                .isEqualTo(LocalDate.parse("2026-11-05"));
    }

    @Test
    void joinsAdjacentRangesRepeatedlyWhenAddedSeparately() {
        Property property = service.create(OWNER_ID, createRequest());
        when(repository.findWithImagesById(property.getId())).thenReturn(Optional.of(property));
        service.addAvailability(OWNER_ID, property.getId(),
                range("2026-11-01", "2026-11-03"));
        service.addAvailability(OWNER_ID, property.getId(),
                range("2026-11-03", "2026-11-05"));
        service.addAvailability(OWNER_ID, property.getId(),
                range("2026-11-05", "2026-11-07"));

        assertThat(property.getAvailability()).hasSize(1);
        assertThat(property.getAvailability().iterator().next().getAvailableFrom())
                .isEqualTo(LocalDate.parse("2026-11-01"));
        assertThat(property.getAvailability().iterator().next().getAvailableTo())
                .isEqualTo(LocalDate.parse("2026-11-07"));
    }

    @Test
    void keepsSeparateRangesWhenThereIsAGap() {
        Property property = service.create(OWNER_ID, createRequest(
                range("2026-11-01", "2026-11-03"),
                range("2026-11-04", "2026-11-05")));

        assertThat(property.getAvailability()).hasSize(2);
    }

    @Test
    void reservationRemovesBookedDatesAndKeepsRemainingDates() {
        Property property = service.create(OWNER_ID, createRequest(
                range("2026-11-01", "2026-11-10")));
        when(repository.findWithImagesById(property.getId())).thenReturn(Optional.of(property));

        service.reserveAvailability(property.getId(), range("2026-11-03", "2026-11-06"));

        assertThat(property.getAvailability())
                .extracting("availableFrom", "availableTo")
                .containsExactlyInAnyOrder(
                        org.assertj.core.groups.Tuple.tuple(
                                LocalDate.parse("2026-11-01"), LocalDate.parse("2026-11-03")),
                        org.assertj.core.groups.Tuple.tuple(
                                LocalDate.parse("2026-11-06"), LocalDate.parse("2026-11-10")));
    }

    private PropertyRequests.Create createRequest(PropertyRequests.Availability... availability) {
        return new PropertyRequests.Create("Apartment", null, "Address",
                BigDecimal.TEN, 2, java.util.List.of(availability));
    }

    private PropertyRequests.Availability range(String from, String to) {
        return new PropertyRequests.Availability(LocalDate.parse(from), LocalDate.parse(to));
    }
}
