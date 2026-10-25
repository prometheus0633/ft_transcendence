package com.booking.chat.security;

import com.booking.chat.config.ChatProperties;
import com.booking.identity.v1.IdentityServiceGrpc;
import com.booking.identity.v1.ValidateAccessTokenRequest;
import io.grpc.ManagedChannel;
import io.grpc.StatusRuntimeException;
import io.grpc.netty.shaded.io.grpc.netty.NettyChannelBuilder;
import jakarta.annotation.PreDestroy;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

@Component
public class IdentityGrpcClient {
    private static final Logger log = LoggerFactory.getLogger(IdentityGrpcClient.class);
    private final ManagedChannel channel;
    private final IdentityServiceGrpc.IdentityServiceBlockingStub stub;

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

    @PreDestroy
    void close() {
        channel.shutdown();
    }
}
