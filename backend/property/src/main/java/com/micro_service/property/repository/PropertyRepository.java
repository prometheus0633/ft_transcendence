package com.micro_service.property.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import com.micro_service.property.entity.Property;
import com.micro_service.property.entity.PropertyStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import jakarta.persistence.LockModeType;

public interface PropertyRepository extends JpaRepository<Property, UUID> {
    @EntityGraph(attributePaths = {"images", "availability", "bookingBlocks"})
    List<Property> findByStatusOrderByCreatedAtDesc(PropertyStatus status);

    // Removed (SUSPENDED) listings disappear from the host dashboard.
    @EntityGraph(attributePaths = {"images", "availability", "bookingBlocks"})
    List<Property> findByOwnerIdAndStatusNotOrderByCreatedAtDesc(UUID ownerId,
                                                                PropertyStatus status);

    @EntityGraph(attributePaths = {"images", "availability", "bookingBlocks"})
    Optional<Property> findWithImagesById(UUID id);

    // Used by the booking service to answer "which listings does this host own?".
    @Query("select p.id from Property p where p.ownerId = :ownerId and p.status <> :status")
    List<UUID> findIdsByOwnerId(UUID ownerId, PropertyStatus status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @EntityGraph(attributePaths = {"images", "availability", "bookingBlocks"})
    @Query("select distinct p from Property p where p.id = :id")
    Optional<Property> findForUpdate(UUID id);
}
