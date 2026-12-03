package com.booking.auth.notification;

import com.booking.auth.entity.User;

public interface PasswordResetNotifier {
    void send(User user, String rawToken);
}
