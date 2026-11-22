package com.booking.auth.grpc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.booking.auth.config.AuthProperties;
import com.booking.auth.entity.Role;
import com.booking.auth.entity.User;
import com.booking.auth.repository.UserRepository;
import com.booking.auth.security.JwtService;
import com.booking.identity.v1.IdentityServiceGrpc;
import com.booking.identity.v1.ValidateAccessTokenRequest;
import com.booking.identity.v1.ValidateAccessTokenResponse;
import io.grpc.ManagedChannel;
import io.grpc.netty.shaded.io.grpc.netty.NettyChannelBuilder;
import java.lang.reflect.Field;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * Starts the real gRPC server on a random port and calls it over the network the same way
 * chat's IdentityGrpcClient does, so the proto, generated code, server and wire format are
 * all exercised together.
 */
class IdentityGrpcServerTest {

    private static final String SECRET = "test-secret-that-is-at-least-32-bytes-long-xx";

    private final UserRepository users = mock(UserRepository.class);
    private final JwtService jwtService = new JwtService(properties(SECRET));
    private IdentityGrpcServer server;
    private ManagedChannel channel;
    private IdentityServiceGrpc.IdentityServiceBlockingStub stub;

    @BeforeEach
    void startServer() throws Exception {
        server = new IdentityGrpcServer(new IdentityGrpcService(jwtService, users), 0);
        server.start();
        int port = boundPort(server);
        channel = NettyChannelBuilder.forAddress("localhost", port).usePlaintext().build();
        stub = IdentityServiceGrpc.newBlockingStub(channel);
    }

    @AfterEach
    void stopServer() throws Exception {
        channel.shutdownNow().awaitTermination(5, TimeUnit.SECONDS);
        server.stop();
    }

    @Test
    void validTokenForExistingUserReturnsUserWithCurrentRole() {
        User user = user("guest@example.com", Role.CLIENT);
        String token = jwtService.generateAccessToken(user);
        user.promoteTo(Role.OWNER); // role changed after the token was issued
        when(users.findById(user.getId())).thenReturn(Optional.of(user));

        ValidateAccessTokenResponse response = call(token);

        assertThat(response.getValid()).isTrue();
        assertThat(response.getUserId()).isEqualTo(user.getId().toString());
        assertThat(response.getEmail()).isEqualTo("guest@example.com");
        assertThat(response.getRole()).isEqualTo("OWNER");
    }

    @Test
    void validTokenForDeletedUserIsRejected() {
        User user = user("gone@example.com", Role.CLIENT);
        String token = jwtService.generateAccessToken(user);
        when(users.findById(user.getId())).thenReturn(Optional.empty());

        assertThat(call(token).getValid()).isFalse();
    }

    @Test
    void tokenSignedWithAnotherSecretIsRejected() {
        JwtService otherIssuer = new JwtService(properties("another-secret-that-is-also-32-bytes-long!!"));
        String forged = otherIssuer.generateAccessToken(user("evil@example.com", Role.ADMIN));

        ValidateAccessTokenResponse response = call(forged);

        assertThat(response.getValid()).isFalse();
        assertThat(response.getRole()).isEmpty();
    }

    @Test
    void garbageTokenIsRejected() {
        assertThat(call("not-a-jwt").getValid()).isFalse();
    }

    private ValidateAccessTokenResponse call(String token) {
        return stub.withDeadlineAfter(2, TimeUnit.SECONDS)
                .validateAccessToken(ValidateAccessTokenRequest.newBuilder()
                        .setAccessToken(token)
                        .build());
    }

    private static AuthProperties properties(String secret) {
        return new AuthProperties("booking-auth", secret, 900, 1209600,
                "refresh_token", false, "/api/v1/auth");
    }

    private static User user(String email, Role role) {
        User user = new User(email, "User", "hash", role);
        setField(user, "id", UUID.randomUUID());
        return user;
    }

    private static int boundPort(IdentityGrpcServer server) throws ReflectiveOperationException {
        Field field = IdentityGrpcServer.class.getDeclaredField("server");
        field.setAccessible(true);
        return ((io.grpc.Server) field.get(server)).getPort();
    }

    private static void setField(Object target, String name, Object value) {
        try {
            Field field = target.getClass().getDeclaredField(name);
            field.setAccessible(true);
            field.set(target, value);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
    }
}
