package com.micro_service.property.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.when;

import com.micro_service.property.entity.Property;
import com.micro_service.property.entity.PropertyStatus;
import com.micro_service.property.repository.PropertyRepository;
import java.math.BigDecimal;
import java.util.UUID;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class PropertyServiceTest {
    @Mock
    private PropertyRepository repository;

    @Test
    void readsPropertyDetailsForBookingValidation() {
        UUID id = UUID.randomUUID();
        Property property = new Property(UUID.randomUUID(), "Home", "Description",
                "Address", BigDecimal.TEN, 3);
        property.setStatus(PropertyStatus.PUBLISHED);
        when(repository.findWithImagesById(id)).thenReturn(Optional.of(property));

        Property found = new PropertyService(repository).getPublic(id);

        assertEquals(BigDecimal.TEN, found.getPricePerNight());
        assertEquals(3, found.getMaxGuests());
    }
}
