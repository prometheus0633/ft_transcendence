package com.booking.chat.notification;

import java.time.Duration;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * Resolves "every ADMIN / MODERATOR" to user ids through the auth service, so
 * role-wide notifications are stored per person. Cached for 30 seconds.
 */
@Component
public class AuthDirectoryClient {
    private static final Logger log = LoggerFactory.getLogger(AuthDirectoryClient.class);
    private static final Duration CACHE_TTL = Duration.ofSeconds(30);

    private final RestClient client;
    private final String secret;
    private final Map<String, Cached> cache = new ConcurrentHashMap<>();

    private record Cached(List<UUID> ids, Instant expiresAt) {}

    public AuthDirectoryClient(RestClient.Builder builder,
                               @Value("${chat.auth-service-base-url}") String baseUrl,
                               @Value("${chat.internal-events-secret}") String secret) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(1));
        factory.setReadTimeout(Duration.ofSeconds(2));
        this.client = builder.baseUrl(baseUrl).requestFactory(factory).build();
        this.secret = secret;
    }

    /** Account changes (registrations, role changes, deletions) make the cache stale. */
    public void invalidate() {
        cache.clear();
    }

    public List<UUID> idsWithRoles(Collection<String> roles) {
        if (roles == null || roles.isEmpty()) return List.of();
        String key = String.join(",", roles.stream().map(String::toUpperCase).sorted().toList());
        Cached hit = cache.get(key);
        if (hit != null && hit.expiresAt().isAfter(Instant.now())) return hit.ids();
        try {
            List<UUID> ids = client.get()
                    .uri(uri -> uri.path("/internal/users/ids").queryParam("roles", key).build())
                    .header("X-Service-Secret", secret)
                    .retrieve()
                    .body(new ParameterizedTypeReference<List<UUID>>() {});
            List<UUID> safe = ids == null ? List.of() : ids;
            cache.put(key, new Cached(safe, Instant.now().plus(CACHE_TTL)));
            return safe;
        } catch (Exception ex) {
            log.warn("role_lookup_failed roles={} reason={}", key, ex.getMessage());
            return hit != null ? hit.ids() : List.of();
        }
    }
}
