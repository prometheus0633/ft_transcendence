package com.booking.auth.repository;

import com.booking.auth.entity.Role;
import com.booking.auth.entity.User;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserRepository extends JpaRepository<User, UUID> {
    @Query("SELECT CASE WHEN COUNT(u) > 0 THEN true ELSE false END "
            + "FROM User u WHERE lower(u.email) = lower(:email)")
    boolean existsByEmailIgnoreCase(@Param("email") String email);

    @Query("SELECT u FROM User u WHERE lower(u.email) = lower(:email)")
    Optional<User> findByEmailIgnoreCase(@Param("email") String email);

    Optional<User> findByGoogleSubject(String googleSubject);

    /** Admin user search: free text over email and name, optional role filter. */
    @Query("SELECT u FROM User u WHERE (:role IS NULL OR u.role = :role) AND ("
            + ":q = '' OR lower(u.email) LIKE concat('%', :q, '%') "
            + "OR lower(u.displayName) LIKE concat('%', :q, '%'))")
    Page<User> search(@Param("q") String q, @Param("role") Role role, Pageable pageable);

    long countByRole(Role role);

    @Query("SELECT u.id FROM User u WHERE u.role IN :roles")
    List<UUID> findIdsByRoleIn(@Param("roles") Collection<Role> roles);
}
