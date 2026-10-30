package com.booking.booking.repository;

import com.booking.booking.entity.Property;
import com.booking.booking.entity.PropertyStatus;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PropertyRepository extends JpaRepository<Property, UUID> {

    List<Property> findByStatusOrderByCreatedAtDesc(PropertyStatus status);

    List<Property> findByHostIdOrderByCreatedAtDesc(UUID hostId);
}
