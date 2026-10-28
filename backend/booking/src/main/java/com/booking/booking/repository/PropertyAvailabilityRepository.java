package com.booking.booking.repository;

import com.booking.booking.entity.PropertyAvailability;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PropertyAvailabilityRepository extends JpaRepository<PropertyAvailability, UUID> {

    List<PropertyAvailability> findByPropertyIdOrderByAvailableFromAsc(UUID propertyId);
}
