package com.booking.auth.admin;

import com.booking.auth.dto.AdminUpdateUserRequest;
import com.booking.auth.dto.UserPage;
import com.booking.auth.dto.UserResponse;
import com.booking.auth.entity.Role;
import com.booking.auth.entity.User;
import com.booking.auth.repository.RefreshTokenRepository;
import com.booking.auth.repository.UserRepository;
import com.booking.auth.service.LiveEventPublisher;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * User administration (ADMIN only): list/search, view, edit, change role,
 * delete. Guard rails: an admin cannot demote or delete their own account,
 * and the platform always keeps at least one ADMIN. A role change or a
 * deletion revokes the user's sessions, so it applies at the next sign-in or
 * token refresh at the latest (access tokens live 15 minutes).
 */
@Service
public class AdminUserService {
    private static final Logger log = LoggerFactory.getLogger(AdminUserService.class);
    private static final int MAX_PAGE_SIZE = 100;
    private static final Map<String, Sort> SORTS = Map.of(
            "newest", Sort.by(Sort.Direction.DESC, "createdAt"),
            "oldest", Sort.by(Sort.Direction.ASC, "createdAt"),
            "name", Sort.by(Sort.Direction.ASC, "displayName"),
            "email", Sort.by(Sort.Direction.ASC, "email"),
            "role", Sort.by(Sort.Direction.ASC, "role").and(Sort.by("displayName")));

    private final UserRepository users;
    private final RefreshTokenRepository refreshTokens;
    private final LiveEventPublisher liveEvents;

    public AdminUserService(UserRepository users, RefreshTokenRepository refreshTokens,
                            LiveEventPublisher liveEvents) {
        this.users = users;
        this.refreshTokens = refreshTokens;
        this.liveEvents = liveEvents;
    }

    @Transactional(readOnly = true)
    public UserPage search(String q, Role role, String sort, int page, int size) {
        if (role == Role.VISITOR) role = null;
        int safeSize = Math.max(1, Math.min(size, MAX_PAGE_SIZE));
        int safePage = Math.max(0, page);
        String needle = q == null ? "" : q.trim().toLowerCase();
        Page<User> result = users.search(needle, role,
                PageRequest.of(safePage, safeSize, SORTS.getOrDefault(sort, SORTS.get("newest"))));
        Map<String, Long> counts = new LinkedHashMap<>();
        for (Role r : List.of(Role.CLIENT, Role.OWNER, Role.MODERATOR, Role.ADMIN)) {
            counts.put(r.name(), users.countByRole(r));
        }
        return new UserPage(result.getContent().stream().map(UserResponse::from).toList(),
                result.getTotalElements(), result.getNumber(), result.getSize(), result.getTotalPages(), counts);
    }

    @Transactional(readOnly = true)
    public UserResponse get(UUID id) {
        return UserResponse.from(require(id));
    }

    @Transactional
    public UserResponse update(UUID adminId, UUID id, AdminUpdateUserRequest request) {
        User user = require(id);
        Map<String, Object> changes = new LinkedHashMap<>();
        if (request.displayName() != null && !request.displayName().trim().equals(user.getDisplayName())) {
            user.setDisplayName(request.displayName().trim());
            changes.put("displayName", user.getDisplayName());
        }
        if (request.role() != null && request.role() != user.getRole()) {
            if (request.role() == Role.VISITOR) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "VISITOR is not an assignable role");
            }
            if (adminId.equals(id)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "You cannot change your own role");
            }
            if (user.getRole() == Role.ADMIN && users.countByRole(Role.ADMIN) <= 1) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "The platform must keep at least one administrator");
            }
            Role previous = user.getRole();
            user.promoteTo(request.role());
            // Old tokens still carry the old role: force a fresh sign-in.
            refreshTokens.revokeAllForUser(id, Instant.now());
            changes.put("role", request.role().name());
            changes.put("previousRole", previous.name());
            log.info("user_role_changed userId={} from={} to={} adminId={}", id, previous, request.role(), adminId);
        }
        if (!changes.isEmpty()) {
            Map<String, Object> data = new LinkedHashMap<>(changes);
            data.put("userId", id);
            data.put("name", user.getDisplayName());
            data.put("actorId", adminId);
            liveEvents.publish(changes.containsKey("role") ? "user.role_changed" : "user.updated_by_admin",
                    data, List.of(id, adminId), List.of("ADMIN"));
        }
        return UserResponse.from(user);
    }

    @Transactional
    public void delete(UUID adminId, UUID id) {
        if (adminId.equals(id)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "You cannot delete your own account");
        }
        User user = require(id);
        if (user.getRole() == Role.ADMIN && users.countByRole(Role.ADMIN) <= 1) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The platform must keep at least one administrator");
        }
        // Refresh tokens, reset tokens and Google exchange codes cascade in the database.
        users.delete(user);
        log.info("user_deleted userId={} role={} adminId={}", id, user.getRole(), adminId);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("userId", id);
        data.put("name", user.getDisplayName());
        data.put("actorId", adminId);
        liveEvents.publish("user.deleted", data, List.of(adminId), List.of("ADMIN"));
    }

    private User require(UUID id) {
        return users.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
    }
}
