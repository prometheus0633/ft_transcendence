package com.booking.auth.dto;

import com.booking.auth.entity.Role;
import com.booking.auth.entity.User;
import java.util.UUID;

/**
 * Minimal identity shared between signed-in users (for example the other side
 * of a chat, or a listing host). Deliberately excludes email and any contact
 * details: the app never hands out private account data.
 */
public record PublicProfile(UUID id, String displayName, String avatarUrl, Role role) {
    public static PublicProfile from(User user) {
        return new PublicProfile(user.getId(), user.getDisplayName(), user.getAvatarUrl(), user.getRole());
    }
}
