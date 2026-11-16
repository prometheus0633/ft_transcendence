package com.booking.auth.gdpr;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class AccountMailerTest {
    @Test
    void reservedDomainsAreNeverMailed() {
        assertThat(AccountMailer.deliverable("someone@gmail.com")).isTrue();
        assertThat(AccountMailer.deliverable("a@school.42.fr")).isTrue();
        assertThat(AccountMailer.deliverable("bot@example.test")).isFalse();
        assertThat(AccountMailer.deliverable("x@foo.invalid")).isFalse();
        assertThat(AccountMailer.deliverable("x@localhost")).isFalse();
    }
}
