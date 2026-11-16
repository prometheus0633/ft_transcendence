package com.booking.auth.repository;

import com.booking.auth.entity.AccountDeletionToken;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AccountDeletionTokenRepository extends JpaRepository<AccountDeletionToken, UUID> {
    Optional<AccountDeletionToken> findByTokenHash(String tokenHash);

    /** A new request supersedes any link sent earlier. */
    @Modifying
    @Query("UPDATE AccountDeletionToken t SET t.usedAt = :now WHERE t.userId = :userId AND t.usedAt IS NULL")
    void invalidateAllForUser(@Param("userId") UUID userId, @Param("now") Instant now);
}
