package com.micro_service.property.repository;

import com.micro_service.property.entity.PropertyReview;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface PropertyReviewRepository extends JpaRepository<PropertyReview, UUID> {
    List<PropertyReview> findByPropertyIdOrderByCreatedAtDesc(UUID propertyId);

    boolean existsByBookingId(UUID bookingId);

    List<PropertyReview> findByGuestIdOrderByCreatedAtDesc(UUID guestId);

    long countByPropertyId(UUID propertyId);

    @Query("select avg(r.rating) from PropertyReview r where r.propertyId = :propertyId")
    Double averageRating(UUID propertyId);
}
