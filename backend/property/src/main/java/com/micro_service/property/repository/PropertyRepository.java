package com.micro_service.property.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import com.micro_service.property.entity.Property;
import com.micro_service.property.entity.PropertyStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.EntityGraph;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;

public interface PropertyRepository extends JpaRepository<Property, UUID> {
    @EntityGraph(attributePaths = {"images", "availability"})
    List<Property> findByStatusOrderByCreatedAtDesc(PropertyStatus status);

    @EntityGraph(attributePaths = {"images", "availability"})
    List<Property> findByOwnerIdOrderByCreatedAtDesc(UUID ownerId);

    @EntityGraph(attributePaths = {"images", "availability"})
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Property> findWithImagesById(UUID id);
}
