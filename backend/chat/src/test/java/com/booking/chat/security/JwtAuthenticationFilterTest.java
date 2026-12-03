package com.booking.chat.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import com.booking.chat.config.ChatProperties;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mock;
import org.mockito.MockitoAnnotations;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

class JwtAuthenticationFilterTest {
    private static final String SECRET = "test-secret-that-is-at-least-32-bytes-long-xx";
    private static final String ISSUER = "booking-auth";

    private JwtAuthenticationFilter filter;
    @Mock private IdentityGrpcClient identity;

    private final UUID userId = UUID.randomUUID();
    private String locallyValidToken;

    @BeforeEach
    void setUp() {
        MockitoAnnotations.openMocks(this);
        filter = new JwtAuthenticationFilter(identity,
                new ChatProperties(SECRET, ISSUER, 60, "auth:9091"));
        SecurityContextHolder.clearContext();
        locallyValidToken = Jwts.builder()
                .subject(userId.toString()).issuer(ISSUER)
                .claim("email", "user@example.com").claim("role", "CLIENT")
                .expiration(new Date(System.currentTimeMillis() + 60_000))
                .signWith(Keys.hmacShaKeyFor(SECRET.getBytes(StandardCharsets.UTF_8)))
                .compact();
    }

    @Test
    void usesAuthsAnswerWhenAuthAcceptsTheToken() throws Exception {
        // The token says CLIENT, but auth knows the user is an OWNER now: auth wins.
        when(identity.validate(locallyValidToken)).thenReturn(new IdentityGrpcClient.Valid(
                new AuthenticatedUser(userId, "user@example.com", "OWNER")));

        Authentication authentication = authenticate(locallyValidToken);

        assertThat(authentication.getPrincipal())
                .isEqualTo(new AuthenticatedUser(userId, "user@example.com", "OWNER"));
        assertThat(authentication.getAuthorities()).extracting("authority")
                .containsExactly("ROLE_OWNER");
    }

    @Test
    void rejectsWhenAuthSaysNoEvenIfSignatureIsValid() throws Exception {
        // e.g. the account was deleted after the token was issued.
        when(identity.validate(locallyValidToken)).thenReturn(new IdentityGrpcClient.Rejected());

        assertThat(authenticate(locallyValidToken)).isNull();
    }

    @Test
    void fallsBackToLocalCheckWhenAuthIsUnreachable() throws Exception {
        when(identity.validate(locallyValidToken))
                .thenReturn(new IdentityGrpcClient.Unavailable("UNAVAILABLE"));

        Authentication authentication = authenticate(locallyValidToken);

        assertThat(authentication.getPrincipal())
                .isEqualTo(new AuthenticatedUser(userId, "user@example.com", "CLIENT"));
    }

    @Test
    void fallbackStillRejectsBadTokensWhenAuthIsUnreachable() throws Exception {
        when(identity.validate("not-a-jwt"))
                .thenReturn(new IdentityGrpcClient.Unavailable("DEADLINE_EXCEEDED"));

        assertThat(authenticate("not-a-jwt")).isNull();
    }

    private Authentication authenticate(String token) throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer " + token);
        filter.doFilter(request, new MockHttpServletResponse(), new MockFilterChain());
        return SecurityContextHolder.getContext().getAuthentication();
    }
}
