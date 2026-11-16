package com.booking.auth.config;

import com.booking.auth.entity.Role;
import com.booking.auth.entity.User;
import com.booking.auth.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Creates (or keeps in sync) the platform administrator described by
 * {@code ADMIN_EMAIL}, {@code ADMIN_PASSWORD} and {@code ADMIN_NAME}.
 *
 * <p>Nobody can register as ADMIN through the API, so this is the only way an
 * administrator account comes into existence. Changing the password in .env and
 * restarting the auth service rotates it. Leaving ADMIN_EMAIL empty disables
 * seeding entirely.
 */
@Component
public class AdminAccountSeeder implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(AdminAccountSeeder.class);
    private static final int MIN_PASSWORD_LENGTH = 12;

    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final String email;
    private final String password;
    private final String displayName;

    public AdminAccountSeeder(UserRepository users, PasswordEncoder passwordEncoder,
            @Value("${auth.admin.email:}") String email,
            @Value("${auth.admin.password:}") String password,
            @Value("${auth.admin.name:Platform admin}") String displayName) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.email = email == null ? "" : email.trim();
        this.password = password == null ? "" : password;
        this.displayName = displayName == null || displayName.isBlank() ? "Platform admin" : displayName.trim();
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (email.isEmpty()) {
            log.info("admin_seed_skipped reason=ADMIN_EMAIL not set");
            return;
        }
        if (password.length() < MIN_PASSWORD_LENGTH) {
            log.error("admin_seed_skipped reason=ADMIN_PASSWORD shorter than {} characters", MIN_PASSWORD_LENGTH);
            return;
        }

        User admin = users.findByEmailIgnoreCase(email).orElse(null);
        if (admin == null) {
            users.save(new User(email, displayName, passwordEncoder.encode(password), Role.ADMIN));
            log.info("admin_seed_created email={}", email);
            return;
        }

        boolean changed = false;
        if (admin.getRole() != Role.ADMIN) {
            log.warn("admin_seed_promoted email={} previousRole={}", email, admin.getRole());
            admin.promoteTo(Role.ADMIN);
            changed = true;
        }
        if (!passwordEncoder.matches(password, admin.getPasswordHash())) {
            admin.setPasswordHash(passwordEncoder.encode(password));
            changed = true;
            log.info("admin_seed_password_rotated email={}", email);
        }
        if (changed) {
            users.save(admin);
        } else {
            log.info("admin_seed_unchanged email={}", email);
        }
    }
}
