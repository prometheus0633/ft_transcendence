package com.booking.chat.security;

import com.booking.chat.config.ChatProperties;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {
    private final IdentityGrpcClient identity;
    private final SecretKey key;
    private final String issuer;

    public JwtAuthenticationFilter(IdentityGrpcClient identity) {
        this(identity, null);
    }

    @Autowired
    public JwtAuthenticationFilter(IdentityGrpcClient identity, ChatProperties properties) {
        this.identity = identity;
        if (properties != null) {
            this.issuer = properties.jwtIssuer();
            if (properties.jwtSecret() != null && properties.jwtSecret().length() >= 32) {
                this.key = Keys.hmacShaKeyFor(properties.jwtSecret().getBytes(StandardCharsets.UTF_8));
            } else {
                this.key = null;
            }
        } else {
            this.issuer = null;
            this.key = null;
        }
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        String header = request.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")
                && SecurityContextHolder.getContext().getAuthentication() == null) {
            AuthenticatedUser user = resolve(header.substring(7));
            if (user != null) {
                var authority = new SimpleGrantedAuthority("ROLE_" + user.role());
                var authentication = new UsernamePasswordAuthenticationToken(user, null, List.of(authority));
                SecurityContextHolder.getContext().setAuthentication(authentication);
            } else {
                SecurityContextHolder.clearContext();
            }
        }
        chain.doFilter(request, response);
    }

    /**
     * gRPC first: auth knows whether the account still exists and what its role is now.
     * The local signature check is only a fallback for when auth cannot answer; if auth
     * answers "no", the request stays unauthenticated.
     */
    private AuthenticatedUser resolve(String token) {
        if (identity == null) {
            return parseLocal(token);
        }
        IdentityGrpcClient.Result result = identity.validate(token);
        if (result instanceof IdentityGrpcClient.Valid valid) {
            return valid.user();
        }
        if (result instanceof IdentityGrpcClient.Unavailable) {
            return parseLocal(token);
        }
        return null; // Rejected by auth
    }

    private AuthenticatedUser parseLocal(String token) {
        if (key == null) return null;
        try {
            var parserBuilder = Jwts.parser().verifyWith(key);
            if (issuer != null && !issuer.isBlank()) {
                parserBuilder.requireIssuer(issuer);
            }
            Claims claims = parserBuilder.build().parseSignedClaims(token).getPayload();
            return new AuthenticatedUser(
                    UUID.fromString(claims.getSubject()),
                    claims.get("email", String.class),
                    claims.get("role", String.class)
            );
        } catch (JwtException | IllegalArgumentException ignored) {
            return null;
        }
    }
}
