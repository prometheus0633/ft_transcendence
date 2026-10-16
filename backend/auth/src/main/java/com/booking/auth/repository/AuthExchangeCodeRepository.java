package com.booking.auth.repository;

import com.booking.auth.entity.AuthExchangeCode;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import jakarta.persistence.LockModeType;

public interface AuthExchangeCodeRepository extends JpaRepository<AuthExchangeCode, UUID> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<AuthExchangeCode> findByCodeHash(String codeHash);
}
