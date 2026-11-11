package com.micro_service.property.service;

import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Service;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

/**
 * Resolves a reviewer's display name through the auth service. The name is
 * stored with the review so reviews still render for signed-out visitors.
 * Failing to resolve one is not fatal: the review posts under a neutral name.
 */
@Service
public class UserDirectoryClient {

    private static final Logger log = LoggerFactory.getLogger(UserDirectoryClient.class);

    private final RestClient client;

    public UserDirectoryClient(@Value("${auth.service.base-url}") String baseUrl) {
        this.client = RestClient.create(baseUrl);
    }

    public String displayName(UUID userId, String authorization) {
        try {
            List<Profile> profiles = client.get()
                    .uri("/api/users/profiles?ids={id}", userId)
                    .header(HttpHeaders.AUTHORIZATION, authorization)
                    .retrieve()
                    .body(new ParameterizedTypeReference<List<Profile>>() { });
            if (profiles == null) {
                return null;
            }
            return profiles.stream()
                    .filter(profile -> userId.equals(profile.id()))
                    .map(Profile::displayName)
                    .filter(name -> name != null && !name.isBlank())
                    .findFirst()
                    .orElse(null);
        } catch (RestClientResponseException | ResourceAccessException exception) {
            log.debug("Could not resolve the display name for {}: {}", userId,
                    exception.getMessage());
            return null;
        }
    }

    public record Profile(UUID id, String displayName, String avatarUrl, String role) {
    }
}
