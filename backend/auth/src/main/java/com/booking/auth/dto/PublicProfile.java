package com.booking.auth.dto;

import com.booking.auth.entity.Role;
import com.booking.auth.entity.User;
import java.util.UUID;

public record PublicProfile(UUID id, String displayName, String avatarUrl, Role role) {
    public static PublicProfile from(User user) {
        return new PublicProfile(user.getId(), user.getDisplayName(), user.getAvatarUrl(), user.getRole());
    }
}
