package com.booking.auth.repository;

import com.booking.auth.entity.User;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserRepository extends JpaRepository<User, UUID> {
    @Query("SELECT CASE WHEN COUNT(u) > 0 THEN true ELSE false END "
            + "FROM User u WHERE lower(u.email) = lower(:email)")
    boolean existsByEmailIgnoreCase(@Param("email") String email);

    @Query("SELECT u FROM User u WHERE lower(u.email) = lower(:email)")
    Optional<User> findByEmailIgnoreCase(@Param("email") String email);

    @Query("SELECT CASE WHEN COUNT(u) > 0 THEN true ELSE false END "
            + "FROM User u WHERE lower(u.displayName) = lower(:displayName)")
    boolean existsByDisplayNameIgnoreCase(@Param("displayName") String displayName);

    @Query("SELECT u FROM User u WHERE lower(u.displayName) = lower(:displayName)")
    Optional<User> findByDisplayNameIgnoreCase(@Param("displayName") String displayName);

    Optional<User> findByGoogleSubject(String googleSubject);
}
