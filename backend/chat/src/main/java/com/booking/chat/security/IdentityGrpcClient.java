package com.booking.chat.security;

import com.booking.chat.config.ChatProperties;
import com.booking.identity.v1.GetUserByDisplayNameRequest;
import com.booking.identity.v1.GetUserByIdRequest;
import com.booking.identity.v1.IdentityServiceGrpc;
import com.booking.identity.v1.ValidateAccessTokenRequest;
import io.grpc.ManagedChannel;
import io.grpc.StatusRuntimeException;
import io.grpc.netty.shaded.io.grpc.netty.NettyChannelBuilder;
import jakarta.annotation.PreDestroy;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

@Component
public class IdentityGrpcClient {
    private static final Logger log = LoggerFactory.getLogger(IdentityGrpcClient.class);
    private final ManagedChannel channel;
    private final IdentityServiceGrpc.IdentityServiceBlockingStub stub;

    public record UserProfile(UUID id, String email, String displayName, String avatarUrl, String role) {}

    public IdentityGrpcClient(ChatProperties properties) {
        String[] target = properties.authGrpcTarget().split(":", 2);
        if (target.length != 2) {
            throw new IllegalArgumentException("AUTH_GRPC_TARGET must be host:port");
        }
        channel = NettyChannelBuilder.forAddress(target[0], Integer.parseInt(target[1]))
                .usePlaintext()
                .build();
        stub = IdentityServiceGrpc.newBlockingStub(channel);
    }

    public AuthenticatedUser validate(String accessToken) {
        try {
            var response = stub.withDeadlineAfter(2, java.util.concurrent.TimeUnit.SECONDS)
                    .validateAccessToken(ValidateAccessTokenRequest.newBuilder()
                            .setAccessToken(accessToken)
                            .build());
            if (!response.getValid()) {
                return null;
            }
            return new AuthenticatedUser(
                    UUID.fromString(response.getUserId()), response.getEmail(), response.getRole());
        } catch (StatusRuntimeException | IllegalArgumentException ex) {
            log.warn("Auth identity validation failed: {}", ex.getMessage());
            return null;
        }
    }

    public Optional<UserProfile> getUserByDisplayName(String displayName) {
        if (displayName == null || displayName.isBlank()) {
            return Optional.empty();
        }
        try {
            var response = stub.withDeadlineAfter(2, java.util.concurrent.TimeUnit.SECONDS)
                    .getUserByDisplayName(GetUserByDisplayNameRequest.newBuilder()
                            .setDisplayName(displayName.trim())
                            .build());
            if (!response.getFound()) {
                return Optional.empty();
            }
            return Optional.of(new UserProfile(
                    UUID.fromString(response.getUserId()),
                    response.getEmail(),
                    response.getDisplayName(),
                    response.getAvatarUrl().isEmpty() ? null : response.getAvatarUrl(),
                    response.getRole()));
        } catch (StatusRuntimeException | IllegalArgumentException ex) {
            log.warn("Lookup user by displayName '{}' failed via gRPC: {}", displayName, ex.getMessage());
            return Optional.empty();
        }
    }

    public Optional<UserProfile> getUserById(UUID userId) {
        if (userId == null) {
            return Optional.empty();
        }
        try {
            var response = stub.withDeadlineAfter(2, java.util.concurrent.TimeUnit.SECONDS)
                    .getUserById(GetUserByIdRequest.newBuilder()
                            .setUserId(userId.toString())
                            .build());
            if (!response.getFound()) {
                return Optional.empty();
            }
            return Optional.of(new UserProfile(
                    UUID.fromString(response.getUserId()),
                    response.getEmail(),
                    response.getDisplayName(),
                    response.getAvatarUrl().isEmpty() ? null : response.getAvatarUrl(),
                    response.getRole()));
        } catch (StatusRuntimeException | IllegalArgumentException ex) {
            log.warn("Lookup user by ID '{}' failed via gRPC: {}", userId, ex.getMessage());
            return Optional.empty();
        }
    }

    @PreDestroy
    void close() {
        if (channel != null) {
            channel.shutdown();
        }
    }
}
