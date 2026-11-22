package com.booking.chat.security;

import com.booking.chat.config.ChatProperties;
import com.booking.identity.v1.IdentityServiceGrpc;
import com.booking.identity.v1.ValidateAccessTokenRequest;
import io.grpc.ManagedChannel;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import io.grpc.netty.shaded.io.grpc.netty.NettyChannelBuilder;
import jakarta.annotation.PreDestroy;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.springframework.stereotype.Component;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * gRPC client for auth's {@code IdentityService} (see identity.proto). Auth is the source of
 * truth for accounts, so chat asks it about every token; the result says whether auth accepted
 * the token, rejected it, or could not be reached at all.
 */
@Component
public class IdentityGrpcClient {
    private static final Logger log = LoggerFactory.getLogger(IdentityGrpcClient.class);
    private final ManagedChannel channel;
    private final IdentityServiceGrpc.IdentityServiceBlockingStub stub;

    /** What auth said about a token. */
    public sealed interface Result permits Valid, Rejected, Unavailable {}

    /** Auth accepted the token; {@code user} carries the account's current details. */
    public record Valid(AuthenticatedUser user) implements Result {}

    /** Auth answered and said no (bad token, deleted account, ...). Never fall back on this. */
    public record Rejected() implements Result {}

    /** Auth could not give an answer (down, timed out, broken). Callers may fall back. */
    public record Unavailable(String reason) implements Result {}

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

    public Result validate(String accessToken) {
        try {
            var response = stub.withDeadlineAfter(2, TimeUnit.SECONDS)
                    .validateAccessToken(ValidateAccessTokenRequest.newBuilder()
                            .setAccessToken(accessToken)
                            .build());
            if (!response.getValid()) {
                return new Rejected();
            }
            return new Valid(new AuthenticatedUser(
                    UUID.fromString(response.getUserId()), response.getEmail(), response.getRole()));
        } catch (StatusRuntimeException ex) {
            log.warn("auth_grpc_unavailable status={} reason={}",
                    ex.getStatus().getCode(), ex.getStatus().getDescription());
            if (ex.getStatus().getCode() == Status.Code.UNAVAILABLE) {
                // While auth is down the channel waits longer and longer (up to ~2 min) between
                // reconnect attempts and fails calls instantly in between. Reset that wait so the
                // next request reconnects right away once auth is back.
                channel.resetConnectBackoff();
            }
            return new Unavailable(ex.getStatus().getCode().name());
        } catch (IllegalArgumentException ex) {
            // Auth said "valid" but sent an unusable user id: fail closed.
            log.warn("auth_grpc_bad_response reason={}", ex.getMessage());
            return new Rejected();
        }
    }

    @PreDestroy
    void close() {
        channel.shutdown();
    }
}
