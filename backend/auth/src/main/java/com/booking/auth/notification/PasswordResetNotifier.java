package com.booking.auth.notification;

import com.booking.auth.entity.User;

/**
 * SMTP delivery port for password recovery. The raw token is never persisted
 * or logged.
 */
public interface PasswordResetNotifier {
    void send(User user, String rawToken);
}
