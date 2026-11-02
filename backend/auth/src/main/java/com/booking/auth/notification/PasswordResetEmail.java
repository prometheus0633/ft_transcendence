package com.booking.auth.notification;

/**
 * Single source of truth for the recovery email body, so every delivery
 * provider sends byte-identical content.
 */
final class PasswordResetEmail {
    static final String SUBJECT = "Reset your booking password";

    private PasswordResetEmail() {
    }

    static String body(String resetUrlBase, String rawToken) {
        String separator = resetUrlBase.contains("?") ? "&" : "?";
        return """
                We received a request to reset your booking password.

                Open this link within one hour:
                %s%stoken=%s

                If you did not request this, you can ignore this email.
                """.formatted(resetUrlBase, separator, rawToken);
    }
}
