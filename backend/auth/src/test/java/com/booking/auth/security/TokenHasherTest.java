package com.booking.auth.security;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class TokenHasherTest {
    private final TokenHasher hasher = new TokenHasher();

    @Test
    void generatedTokenIsNotBlank() {
        assertThat(hasher.generateToken()).isNotBlank();
    }

    @Test
    void generatedTokenIsUrlSafe() {
        assertThat(hasher.generateToken()).matches("[A-Za-z0-9_-]+");
    }

    @Test
    void generatedTokensAreDifferent() {
        assertThat(hasher.generateToken()).isNotEqualTo(hasher.generateToken());
    }

    @Test
    void hashIsDeterministic() {
        assertThat(hasher.hash("token")).isEqualTo(hasher.hash("token"));
    }

    @Test
    void differentTokensHaveDifferentHashes() {
        assertThat(hasher.hash("token-a")).isNotEqualTo(hasher.hash("token-b"));
    }

    @Test
    void hashIsSha256HexLength() {
        assertThat(hasher.hash("token")).hasSize(64).matches("[0-9a-f]+");
    }
}
